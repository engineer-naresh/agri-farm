import { QueryTypes } from "sequelize";
import { sequelize } from "../config/index.js";
import {
  STORAGE_BUCKETS,
  isObjectStorageConfigured,
  uploadPrivateObject,
} from "../shared/object-storage.js";

interface LegacyColumnSpec {
  label: string;
  table: string;
  idCol: string;
  bucketCol: string;
  keyCol: string;
  mimeCol: string;
  dataCol: string;
  defaultBucket: string;
  defaultMime: string;
}

const SPECS: LegacyColumnSpec[] = [
  {
    label: "ai_request_images.file_data",
    table: "ai_request_images",
    idCol: "id",
    bucketCol: "storage_bucket",
    keyCol: "storage_key",
    mimeCol: "mime_type",
    dataCol: "file_data",
    defaultBucket: STORAGE_BUCKETS.AI_REQUEST_IMAGES,
    defaultMime: "image/jpeg",
  },
  {
    label: "messages.image_data",
    table: "messages",
    idCol: "id",
    bucketCol: "image_bucket",
    keyCol: "image_storage_key",
    mimeCol: "image_mime_type",
    dataCol: "image_data",
    defaultBucket: STORAGE_BUCKETS.CHAT_IMAGES,
    defaultMime: "image/jpeg",
  },
  {
    label: "technician_documents.file_data",
    table: "technician_documents",
    idCol: "id",
    bucketCol: "storage_bucket",
    keyCol: "storage_key",
    mimeCol: "mime_type",
    dataCol: "file_data",
    defaultBucket: STORAGE_BUCKETS.TECHNICIAN_KYC,
    defaultMime: "image/jpeg",
  },
  {
    label: "platform_payment_settings.qr_file_data",
    table: "platform_payment_settings",
    idCol: "id",
    bucketCol: "qr_storage_bucket",
    keyCol: "qr_storage_key",
    mimeCol: "qr_mime_type",
    dataCol: "qr_file_data",
    defaultBucket: STORAGE_BUCKETS.PLATFORM_PAYMENT,
    defaultMime: "image/png",
  },
  {
    label: "technician_profiles.payout_qr_file_data",
    table: "technician_profiles",
    idCol: "user_id",
    bucketCol: "payout_qr_storage_bucket",
    keyCol: "payout_qr_storage_key",
    mimeCol: "payout_qr_mime_type",
    dataCol: "payout_qr_file_data",
    defaultBucket: STORAGE_BUCKETS.TECHNICIAN_PAYOUT_QR,
    defaultMime: "image/png",
  },
  {
    label: "payments.screenshot_file_data",
    table: "payments",
    idCol: "id",
    bucketCol: "screenshot_bucket",
    keyCol: "screenshot_key",
    mimeCol: "screenshot_mime_type",
    dataCol: "screenshot_file_data",
    defaultBucket: STORAGE_BUCKETS.PAYMENT_SCREENSHOTS,
    defaultMime: "image/png",
  },
  {
    label: "payment_payouts.screenshot_file_data",
    table: "payment_payouts",
    idCol: "id",
    bucketCol: "screenshot_bucket",
    keyCol: "screenshot_key",
    mimeCol: "screenshot_mime_type",
    dataCol: "screenshot_file_data",
    defaultBucket: STORAGE_BUCKETS.PAYOUT_SCREENSHOTS,
    defaultMime: "image/png",
  },
];

const BATCH_SIZE = 10;
const dryRun = process.argv.includes("--dry-run");
const keepBytes = process.argv.includes("--keep-bytes");

function formatMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function buildFallbackKey(spec: LegacyColumnSpec, id: string, rawKey: string | null): string {
  const trimmed = rawKey?.trim();
  if (trimmed) return trimmed;
  const ext = spec.defaultMime === "image/png" ? "png" : "jpg";
  return `${spec.table}/${id}.${ext}`;
}

async function migrateSpec(spec: LegacyColumnSpec): Promise<{
  migrated: number;
  failed: number;
  bytes: number;
}> {
  let migrated = 0;
  let failed = 0;
  let totalBytes = 0;
  const seenIds = new Set<string>();

  if (dryRun) {
    const [stats] = await sequelize.query<{ count: string; bytes: string }>(
      `
      SELECT COUNT(*)::text AS count,
             COALESCE(SUM(octet_length("${spec.dataCol}")), 0)::text AS bytes
      FROM "${spec.table}"
      WHERE "${spec.dataCol}" IS NOT NULL
      `,
      { type: QueryTypes.SELECT }
    );
    const count = Number(stats?.count ?? 0);
    const bytes = Number(stats?.bytes ?? 0);
    console.log(
      `[dry-run] ${spec.label}: ${count} row(s), ${formatMb(bytes)}`
    );
    return { migrated: count, failed: 0, bytes };
  }

  // Keep fetching until no unmigrated rows remain (or only failed/seen rows remain).
  while (true) {
    const rows = await sequelize.query<{
      id: string | number;
      bucket: string | null;
      storage_key: string | null;
      mime_type: string | null;
      file_data: Buffer;
    }>(
      `
      SELECT "${spec.idCol}" AS id,
             "${spec.bucketCol}" AS bucket,
             "${spec.keyCol}" AS storage_key,
             "${spec.mimeCol}" AS mime_type,
             "${spec.dataCol}" AS file_data
      FROM "${spec.table}"
      WHERE "${spec.dataCol}" IS NOT NULL
      ${
        seenIds.size > 0
          ? `AND "${spec.idCol}"::text NOT IN (:seenIds)`
          : ""
      }
      LIMIT ${BATCH_SIZE}
      `,
      seenIds.size > 0
        ? { replacements: { seenIds: [...seenIds] }, type: QueryTypes.SELECT }
        : { type: QueryTypes.SELECT }
    );

    if (rows.length === 0) break;

    for (const row of rows) {
      const idStr = String(row.id);
      const bucket = row.bucket?.trim() || spec.defaultBucket;
      const key = buildFallbackKey(spec, idStr, row.storage_key);
      const contentType = row.mime_type?.trim() || spec.defaultMime;
      const buffer = Buffer.isBuffer(row.file_data)
        ? row.file_data
        : Buffer.from(row.file_data);

      try {
        await uploadPrivateObject({
          bucket,
          key,
          buffer,
          contentType,
          upsert: true,
        });

        if (keepBytes) {
          await sequelize.query(
            `
            UPDATE "${spec.table}"
            SET "${spec.bucketCol}" = :bucket,
                "${spec.keyCol}" = :key
            WHERE "${spec.idCol}" = :id
            `,
            { replacements: { bucket, key, id: row.id } }
          );
          seenIds.add(idStr);
        } else {
          await sequelize.query(
            `
            UPDATE "${spec.table}"
            SET "${spec.bucketCol}" = :bucket,
                "${spec.keyCol}" = :key,
                "${spec.dataCol}" = NULL
            WHERE "${spec.idCol}" = :id
            `,
            { replacements: { bucket, key, id: row.id } }
          );
        }

        migrated += 1;
        totalBytes += buffer.length;
      } catch (err) {
        failed += 1;
        seenIds.add(idStr);
        console.error(
          `[error] ${spec.label} id=${idStr} (${bucket}/${key}):`,
          err instanceof Error ? err.message : err
        );
      }
    }
  }

  console.log(
    `[done] ${spec.label}: migrated=${migrated}, failed=${failed}, size=${formatMb(totalBytes)}${keepBytes ? " (bytes kept)" : " (bytes cleared)"}`
  );
  return { migrated, failed, bytes: totalBytes };
}

async function main(): Promise<void> {
  if (!dryRun && !isObjectStorageConfigured()) {
    console.error(
      "Supabase Storage is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in backend/.env before running this migration."
    );
    process.exitCode = 1;
    return;
  }

  let totalMigrated = 0;
  let totalFailed = 0;
  let totalBytes = 0;

  try {
    for (const spec of SPECS) {
      const result = await migrateSpec(spec);
      totalMigrated += result.migrated;
      totalFailed += result.failed;
      totalBytes += result.bytes;
    }

    console.log(
      `\nSummary (${dryRun ? "dry-run" : keepBytes ? "uploaded, bytes kept" : "uploaded & BYTEA cleared"}): ` +
        `rows=${totalMigrated}, failed=${totalFailed}, total=${formatMb(totalBytes)}`
    );

    if (!dryRun && !keepBytes && totalMigrated > 0) {
      console.log(
        "\nTip: To physically shrink PostgreSQL disk usage after clearing BYTEA columns, run `VACUUM FULL` on those tables during a quiet maintenance window."
      );
    }

    if (totalFailed > 0) {
      process.exitCode = 1;
    }
  } finally {
    await sequelize.close();
  }
}

main().catch((err: unknown) => {
  console.error("Image migration script failed:", err);
  process.exit(1);
});
