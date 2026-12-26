import type { Response } from "express";

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const ALLOWED_IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png"]);
export const VALID_PAYMENT_PROVIDERS = new Set([
  "ESEWA",
  "KHALTI",
  "QR",
  "BANK_TRANSFER",
]);

export function detectImageMimeFromBuffer(
  buffer: Buffer
): "image/png" | "image/jpeg" | null {
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return "image/jpeg";
  }
  return null;
}

export function hasValidImageSignature(mimeType: string, buffer: Buffer): boolean {
  const detected = detectImageMimeFromBuffer(buffer);
  return detected !== null && detected === mimeType;
}

export type ImageValidationResult =
  | { ok: true; mimeType: "image/jpeg" | "image/png"; buffer: Buffer }
  | { ok: false; message: string };

export function validateImageDataUrl(dataUrl: string): ImageValidationResult {
  const trimmed = dataUrl.trim();
  if (!trimmed) {
    return { ok: false, message: "Please attach a screenshot image." };
  }

  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/i.exec(trimmed);
  if (!match || !match[1] || !match[2]) {
    return {
      ok: false,
      message: "Invalid image data. Please select a PNG or JPEG screenshot.",
    };
  }

  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length === 0) {
    return { ok: false, message: "The selected screenshot file is empty." };
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    const sizeMb = (buffer.length / (1024 * 1024)).toFixed(1);
    return {
      ok: false,
      message: `Screenshot is ${sizeMb} MB, which exceeds the 10 MB maximum limit.`,
    };
  }

  // Trust magic bytes rather than file extension/MIME label (handles .jpg-renamed-as-.png etc.)
  const detectedMime = detectImageMimeFromBuffer(buffer);
  if (!detectedMime) {
    return {
      ok: false,
      message:
        "Unsupported screenshot format. Please upload a valid PNG or JPEG image (not WebP/HEIC/PDF).",
    };
  }

  return { ok: true, mimeType: detectedMime, buffer };
}

export function parseValidatedImageDataUrl(
  dataUrl: string
): { mimeType: "image/jpeg" | "image/png"; buffer: Buffer } | null {
  const result = validateImageDataUrl(dataUrl);
  return result.ok ? { mimeType: result.mimeType, buffer: result.buffer } : null;
}

export function sanitizeImageFilename(raw: string, fallback = "image.png"): string {
  const base = (raw.split("/").pop() ?? fallback).trim() || fallback;
  return base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || fallback;
}

export function streamPrivateImage(
  res: Response,
  data: Buffer,
  mimeType: string | null | undefined,
  storageKey: string | null | undefined,
  fallbackName = "image"
): void {
  const safeMime =
    mimeType && ALLOWED_IMAGE_MIME_TYPES.has(mimeType)
      ? mimeType
      : "application/octet-stream";
  const safeName = sanitizeImageFilename(storageKey ?? fallbackName, fallbackName);
  res.setHeader("Content-Type", safeMime);
  res.setHeader("Content-Disposition", `inline; filename="${safeName}"`);
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.status(200).send(data);
}
