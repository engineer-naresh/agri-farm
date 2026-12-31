import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Response } from "express";
import { env } from "./env.js";

export const STORAGE_BUCKETS = {
  AI_REQUEST_IMAGES: "ai-request-images",
  CHAT_IMAGES: "chat-images",
  TECHNICIAN_KYC: "technician-kyc",
  PLATFORM_PAYMENT: "platform-payment",
  TECHNICIAN_PAYOUT_QR: "technician-payout-qr",
  PAYMENT_SCREENSHOTS: "payment-screenshots",
  PAYOUT_SCREENSHOTS: "payout-screenshots",
} as const;

export type StorageBucketName =
  (typeof STORAGE_BUCKETS)[keyof typeof STORAGE_BUCKETS];

export interface StorageObjectRef {
  bucket: string;
  key: string;
}

const BUCKET_ALLOWED_MIME_TYPES: Record<string, string[]> = {
  [STORAGE_BUCKETS.TECHNICIAN_KYC]: [
    "image/jpeg",
    "image/png",
    "application/pdf",
  ],
  [STORAGE_BUCKETS.AI_REQUEST_IMAGES]: ["image/jpeg", "image/png"],
  [STORAGE_BUCKETS.CHAT_IMAGES]: ["image/jpeg", "image/png"],
  [STORAGE_BUCKETS.PLATFORM_PAYMENT]: ["image/jpeg", "image/png"],
  [STORAGE_BUCKETS.TECHNICIAN_PAYOUT_QR]: ["image/jpeg", "image/png"],
  [STORAGE_BUCKETS.PAYMENT_SCREENSHOTS]: ["image/jpeg", "image/png"],
  [STORAGE_BUCKETS.PAYOUT_SCREENSHOTS]: ["image/jpeg", "image/png"],
};

const MAX_OBJECT_BYTES = 10 * 1024 * 1024; // 10 MB

export class StorageNotConfiguredError extends Error {
  readonly statusCode = 503;
  constructor(
    message = "Supabase Storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in backend/.env so uploaded images are stored outside PostgreSQL."
  ) {
    super(message);
    this.name = "StorageNotConfiguredError";
  }
}

export function isStorageNotConfiguredError(
  error: unknown
): error is StorageNotConfiguredError {
  return error instanceof StorageNotConfiguredError;
}

export function handleStorageError(
  res: Response,
  error: unknown,
  fallbackMessage: string
): void {
  if (isStorageNotConfiguredError(error)) {
    res.status(503).json({ message: error.message });
    return;
  }
  console.error(fallbackMessage, error);
  res.status(500).json({ message: fallbackMessage });
}

let cachedClient: SupabaseClient | null = null;
const ensuredBuckets = new Set<string>();

function resolveSupabaseUrl(): string | undefined {
  const candidate =
    env.SUPABASE_URL && /^https?:\/\//i.test(env.SUPABASE_URL)
      ? env.SUPABASE_URL
      : env.SUPABASE_BUCKET_URL && /^https?:\/\//i.test(env.SUPABASE_BUCKET_URL)
        ? env.SUPABASE_BUCKET_URL
        : undefined;
  if (!candidate) return undefined;
  try {
    return new URL(candidate).origin;
  } catch {
    return undefined;
  }
}

export function isObjectStorageConfigured(): boolean {
  return Boolean(resolveSupabaseUrl() && env.SUPABASE_SERVICE_ROLE_KEY);
}

function getSupabaseClient(): SupabaseClient {
  const url = resolveSupabaseUrl();
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new StorageNotConfiguredError();
  }
  if (!cachedClient) {
    cachedClient = createClient(url, serviceKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return cachedClient;
}

export async function ensurePrivateBucket(bucket: string): Promise<void> {
  if (ensuredBuckets.has(bucket)) return;

  const client = getSupabaseClient();
  const { error: getError } = await client.storage.getBucket(bucket);
  if (!getError) {
    ensuredBuckets.add(bucket);
    return;
  }

  const allowedMimeTypes = BUCKET_ALLOWED_MIME_TYPES[bucket] ?? [
    "image/jpeg",
    "image/png",
  ];
  const { error: createError } = await client.storage.createBucket(bucket, {
    public: false,
    fileSizeLimit: MAX_OBJECT_BYTES,
    allowedMimeTypes,
  });

  if (createError) {
    const msg = createError.message.toLowerCase();
    const alreadyExists =
      msg.includes("already exists") || msg.includes("duplicate");
    if (!alreadyExists) {
      throw new Error(
        `Failed to ensure Supabase Storage bucket "${bucket}": ${createError.message}`
      );
    }
  }

  ensuredBuckets.add(bucket);
}

export async function uploadPrivateObject(params: {
  bucket: string;
  key: string;
  buffer: Buffer;
  contentType: string;
  upsert?: boolean;
}): Promise<StorageObjectRef> {
  const client = getSupabaseClient();
  await ensurePrivateBucket(params.bucket);

  const { error } = await client.storage
    .from(params.bucket)
    .upload(params.key, params.buffer, {
      contentType: params.contentType,
      upsert: params.upsert ?? true,
      cacheControl: "3600",
    });

  if (error) {
    throw new Error(
      `Failed to upload object "${params.bucket}/${params.key}": ${error.message}`
    );
  }

  return { bucket: params.bucket, key: params.key };
}

export async function downloadPrivateObject(
  bucket: string,
  key: string
): Promise<Buffer | null> {
  if (!bucket || !key || !isObjectStorageConfigured()) {
    return null;
  }

  const client = getSupabaseClient();
  const { data, error } = await client.storage.from(bucket).download(key);
  if (error || !data) {
    const message = error?.message?.toLowerCase() ?? "";
    if (
      message.includes("not found") ||
      message.includes("object not found") ||
      message.includes("404")
    ) {
      return null;
    }
    if (error) {
      throw new Error(
        `Failed to download object "${bucket}/${key}": ${error.message}`
      );
    }
    return null;
  }

  const arrayBuffer = await data.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

/**
 * Resolves stored bytes from legacy PostgreSQL BYTEA fallback first (if still present),
 * otherwise downloads from private Supabase Storage.
 */
export async function resolveStoredObjectBytes(params: {
  legacyBytes: Buffer | null | undefined;
  bucket: string | null | undefined;
  key: string | null | undefined;
}): Promise<Buffer | null> {
  if (params.legacyBytes && params.legacyBytes.length > 0) {
    return params.legacyBytes;
  }
  if (!params.bucket || !params.key) {
    return null;
  }
  if (!isObjectStorageConfigured()) {
    return null;
  }
  return downloadPrivateObject(params.bucket, params.key);
}

export async function deleteStoredObjectsQuietly(
  objects: Array<{ bucket?: string | null; key?: string | null }>
): Promise<void> {
  if (!isObjectStorageConfigured()) return;

  const byBucket = new Map<string, string[]>();
  for (const obj of objects) {
    if (!obj.bucket || !obj.key) continue;
    const list = byBucket.get(obj.bucket) ?? [];
    list.push(obj.key);
    byBucket.set(obj.bucket, list);
  }

  if (byBucket.size === 0) return;

  const client = getSupabaseClient();
  for (const [bucket, keys] of byBucket.entries()) {
    const uniqueKeys = [...new Set(keys)];
    // Supabase remove supports batching; chunk to stay safe with large cascades
    for (let i = 0; i < uniqueKeys.length; i += 100) {
      const chunk = uniqueKeys.slice(i, i + 100);
      try {
        const { error } = await client.storage.from(bucket).remove(chunk);
        if (error) {
          console.warn(
            `Failed to remove ${chunk.length} object(s) from bucket "${bucket}":`,
            error.message
          );
        }
      } catch (err) {
        console.warn(
          `Unexpected error removing object(s) from bucket "${bucket}":`,
          err
        );
      }
    }
  }
}
