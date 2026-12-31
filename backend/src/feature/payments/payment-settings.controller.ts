import crypto from "node:crypto";
import type { Response } from "express";
import { QueryTypes } from "sequelize";
import { sequelize } from "../../config/index.js";
import type { AuthenticatedRequest } from "../../shared/auth.middleware.js";
import {
  VALID_PAYMENT_PROVIDERS,
  sanitizeImageFilename,
  streamPrivateImage,
  validateImageDataUrl,
} from "../../shared/image-validation.js";
import {
  STORAGE_BUCKETS,
  type StorageObjectRef,
  deleteStoredObjectsQuietly,
  handleStorageError,
  resolveStoredObjectBytes,
  uploadPrivateObject,
} from "../../shared/object-storage.js";

export async function getPlatformPaymentSettings(
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  try {
    const [row] = await sequelize.query<{
      receiving_method: string;
      account_name: string;
      account_number: string;
      bank_name: string | null;
      qr_mime_type: string | null;
      qr_size_bytes: string | null;
      has_qr: boolean;
      final_commission_percent: number;
      updated_at: Date;
    }>(
      `
      SELECT
        receiving_method::text AS receiving_method,
        account_name,
        account_number,
        bank_name,
        qr_mime_type,
        qr_size_bytes::text AS qr_size_bytes,
        (qr_file_data IS NOT NULL OR (qr_storage_bucket IS NOT NULL AND qr_storage_key IS NOT NULL)) AS has_qr,
        final_commission_percent,
        updated_at
      FROM platform_payment_settings
      WHERE id = 1
      LIMIT 1
      `,
      { type: QueryTypes.SELECT }
    );

    res.status(200).json({
      settings: row
        ? {
            receivingMethod: row.receiving_method,
            accountName: row.account_name,
            accountNumber: row.account_number,
            bankName: row.bank_name ?? "",
            hasQrImage: Boolean(row.has_qr),
            qrMimeType: row.qr_mime_type,
            qrSizeBytes: row.qr_size_bytes ? Number(row.qr_size_bytes) : null,
            finalCommissionPercent: Number(row.final_commission_percent),
            updatedAt: row.updated_at,
          }
        : {
            receivingMethod: "QR",
            accountName: "AgriFarm Admin Account",
            accountNumber: "Configure in Admin Portal",
            bankName: "",
            hasQrImage: false,
            qrMimeType: null,
            qrSizeBytes: null,
            finalCommissionPercent: 20,
            updatedAt: new Date().toISOString(),
          },
    });
  } catch (error) {
    console.error("Get platform payment settings error:", error);
    res.status(500).json({ message: "Failed to load payment settings." });
  }
}

export async function getPlatformPaymentQrFile(
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  try {
    const [row] = await sequelize.query<{
      qr_storage_bucket: string | null;
      qr_storage_key: string | null;
      qr_mime_type: string | null;
      qr_file_data: Buffer | null;
    }>(
      `
      SELECT qr_storage_bucket, qr_storage_key, qr_mime_type, qr_file_data
      FROM platform_payment_settings
      WHERE id = 1
      LIMIT 1
      `,
      { type: QueryTypes.SELECT }
    );

    const bytes = row
      ? await resolveStoredObjectBytes({
          legacyBytes: row.qr_file_data,
          bucket: row.qr_storage_bucket,
          key: row.qr_storage_key,
        })
      : null;

    if (!bytes) {
      res.status(404).json({ message: "No admin QR image has been uploaded yet." });
      return;
    }

    streamPrivateImage(
      res,
      bytes,
      row?.qr_mime_type,
      row?.qr_storage_key,
      "admin-payment-qr.png"
    );
  } catch (error) {
    console.error("Get platform payment QR error:", error);
    res.status(500).json({ message: "Failed to load payment QR image." });
  }
}

export async function updatePlatformPaymentSettings(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const adminId = req.auth?.sub;
  if (!adminId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  const body = req.body as
    | {
        receivingMethod?: unknown;
        accountName?: unknown;
        accountNumber?: unknown;
        bankName?: unknown;
        finalCommissionPercent?: unknown;
        removeQr?: unknown;
        qrImage?: unknown;
      }
    | undefined;

  const receivingMethod =
    typeof body?.receivingMethod === "string"
      ? body.receivingMethod.trim().toUpperCase()
      : "";
  const accountName =
    typeof body?.accountName === "string" ? body.accountName.trim() : "";
  const accountNumber =
    typeof body?.accountNumber === "string" ? body.accountNumber.trim() : "";
  const bankName =
    typeof body?.bankName === "string" ? body.bankName.trim() : "";
  const finalCommissionPercent =
    body?.finalCommissionPercent === undefined
      ? 20
      : Number(body.finalCommissionPercent);
  const removeQr = body?.removeQr === true;

  if (!VALID_PAYMENT_PROVIDERS.has(receivingMethod)) {
    res.status(400).json({
      message: "receivingMethod must be ESEWA, KHALTI, QR, or BANK_TRANSFER.",
    });
    return;
  }
  if (!accountName || !accountNumber) {
    res.status(400).json({
      message: "Account holder name and account number/ID are required.",
    });
    return;
  }
  if (receivingMethod === "BANK_TRANSFER" && !bankName) {
    res.status(400).json({
      message: "Bank name is required when receiving method is BANK_TRANSFER.",
    });
    return;
  }
  if (
    !Number.isInteger(finalCommissionPercent) ||
    finalCommissionPercent < 0 ||
    finalCommissionPercent > 100
  ) {
    res.status(400).json({
      message: "Final commission percent must be a whole number between 0 and 100.",
    });
    return;
  }

  let qrParsed: {
    name: string;
    mimeType: "image/jpeg" | "image/png";
    buffer: Buffer;
  } | null = null;

  if (body?.qrImage !== undefined && body.qrImage !== null) {
    const imgObj = body.qrImage as { name?: unknown; dataUrl?: unknown };
    const dataUrl = typeof imgObj.dataUrl === "string" ? imgObj.dataUrl : "";
    const validation = validateImageDataUrl(dataUrl);
    if (!validation.ok) {
      res.status(400).json({ message: validation.message });
      return;
    }
    const name = sanitizeImageFilename(
      typeof imgObj.name === "string" ? imgObj.name : "admin-qr.png",
      "admin-qr.png"
    );
    qrParsed = { name, mimeType: validation.mimeType, buffer: validation.buffer };
  }

  let uploadedQr: StorageObjectRef | null = null;
  let oldQrToDelete: StorageObjectRef | null = null;
  const transaction = await sequelize.transaction();
  try {
    const [existing] = await sequelize.query<{
      qr_storage_bucket: string | null;
      qr_storage_key: string | null;
    }>(
      `SELECT qr_storage_bucket, qr_storage_key FROM platform_payment_settings WHERE id = 1 LIMIT 1`,
      { type: QueryTypes.SELECT, transaction }
    );

    if (qrParsed) {
      uploadedQr = await uploadPrivateObject({
        bucket: STORAGE_BUCKETS.PLATFORM_PAYMENT,
        key: `admin/${crypto.randomUUID()}_${qrParsed.name}`,
        buffer: qrParsed.buffer,
        contentType: qrParsed.mimeType,
      });
      if (existing?.qr_storage_bucket && existing.qr_storage_key) {
        oldQrToDelete = {
          bucket: existing.qr_storage_bucket,
          key: existing.qr_storage_key,
        };
      }

      await sequelize.query(
        `
        INSERT INTO platform_payment_settings (
          id, receiving_method, account_name, account_number, bank_name,
          qr_storage_bucket, qr_storage_key, qr_mime_type, qr_size_bytes, qr_file_data,
          final_commission_percent, updated_by, updated_at
        )
        VALUES (
          1, :receivingMethod, :accountName, :accountNumber, :bankName,
          :qrBucket, :qrKey, :qrMime, :qrSize, NULL,
          :commissionPct, :adminId, NOW()
        )
        ON CONFLICT (id) DO UPDATE
        SET receiving_method = EXCLUDED.receiving_method,
            account_name = EXCLUDED.account_name,
            account_number = EXCLUDED.account_number,
            bank_name = EXCLUDED.bank_name,
            qr_storage_bucket = EXCLUDED.qr_storage_bucket,
            qr_storage_key = EXCLUDED.qr_storage_key,
            qr_mime_type = EXCLUDED.qr_mime_type,
            qr_size_bytes = EXCLUDED.qr_size_bytes,
            qr_file_data = NULL,
            final_commission_percent = EXCLUDED.final_commission_percent,
            updated_by = EXCLUDED.updated_by,
            updated_at = NOW()
        `,
        {
          replacements: {
            receivingMethod,
            accountName,
            accountNumber,
            bankName: bankName || null,
            qrBucket: uploadedQr.bucket,
            qrKey: uploadedQr.key,
            qrMime: qrParsed.mimeType,
            qrSize: qrParsed.buffer.length,
            commissionPct: finalCommissionPercent,
            adminId,
          },
          transaction,
        }
      );
    } else {
      if (removeQr && existing?.qr_storage_bucket && existing.qr_storage_key) {
        oldQrToDelete = {
          bucket: existing.qr_storage_bucket,
          key: existing.qr_storage_key,
        };
      }
      await sequelize.query(
        `
        INSERT INTO platform_payment_settings (
          id, receiving_method, account_name, account_number, bank_name,
          final_commission_percent, updated_by, updated_at
        )
        VALUES (
          1, :receivingMethod, :accountName, :accountNumber, :bankName,
          :commissionPct, :adminId, NOW()
        )
        ON CONFLICT (id) DO UPDATE
        SET receiving_method = EXCLUDED.receiving_method,
            account_name = EXCLUDED.account_name,
            account_number = EXCLUDED.account_number,
            bank_name = EXCLUDED.bank_name,
            qr_storage_bucket = CASE WHEN :removeQr THEN NULL ELSE platform_payment_settings.qr_storage_bucket END,
            qr_storage_key = CASE WHEN :removeQr THEN NULL ELSE platform_payment_settings.qr_storage_key END,
            qr_mime_type = CASE WHEN :removeQr THEN NULL ELSE platform_payment_settings.qr_mime_type END,
            qr_size_bytes = CASE WHEN :removeQr THEN NULL ELSE platform_payment_settings.qr_size_bytes END,
            qr_file_data = CASE WHEN :removeQr THEN NULL ELSE platform_payment_settings.qr_file_data END,
            final_commission_percent = EXCLUDED.final_commission_percent,
            updated_by = EXCLUDED.updated_by,
            updated_at = NOW()
        `,
        {
          replacements: {
            receivingMethod,
            accountName,
            accountNumber,
            bankName: bankName || null,
            commissionPct: finalCommissionPercent,
            adminId,
            removeQr,
          },
          transaction,
        }
      );
    }

    await sequelize.query(
      `
      INSERT INTO admin_action_logs (id, admin_id, action, entity_type, entity_id, reason, metadata, created_at)
      VALUES (gen_random_uuid(), :adminId, 'UPDATE_PAYMENT_SETTINGS', 'PLATFORM_SETTINGS', NULL, 'Updated single admin receiving account settings.', CAST(:metadata AS jsonb), NOW())
      `,
      {
        replacements: {
          adminId,
          metadata: JSON.stringify({
            targetName: `Admin Payment Settings (${receivingMethod})`,
            receivingMethod,
            accountName,
            finalCommissionPercent,
            qrUpdated: Boolean(qrParsed),
            qrRemoved: removeQr && !qrParsed,
          }),
        },
        transaction,
      }
    );

    await transaction.commit();
    if (oldQrToDelete) {
      await deleteStoredObjectsQuietly([oldQrToDelete]);
    }
    res.status(200).json({ message: "Platform payment settings updated." });
  } catch (error) {
    await transaction.rollback();
    if (uploadedQr) {
      await deleteStoredObjectsQuietly([uploadedQr]);
    }
    handleStorageError(res, error, "Failed to update payment settings.");
  }
}
