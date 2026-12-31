import crypto from "node:crypto";
import type { Response } from "express";
import { QueryTypes } from "sequelize";
import { sequelize } from "../../../config/index.js";
import type { AuthenticatedRequest } from "../../../shared/auth.middleware.js";
import {
  VALID_PAYMENT_PROVIDERS,
  parseValidatedImageDataUrl,
  sanitizeImageFilename,
  streamPrivateImage,
} from "../../../shared/image-validation.js";
import {
  STORAGE_BUCKETS,
  type StorageObjectRef,
  deleteStoredObjectsQuietly,
  handleStorageError,
  resolveStoredObjectBytes,
  uploadPrivateObject,
} from "../../../shared/object-storage.js";

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

function dayNameToNumber(day: unknown): number | null {
  if (typeof day === "number" && Number.isInteger(day) && day >= 0 && day <= 6) {
    return day;
  }
  if (typeof day === "string") {
    const idx = DAY_NAMES.findIndex(
      (name) => name.toLowerCase() === day.trim().toLowerCase()
    );
    return idx >= 0 ? idx : null;
  }
  return null;
}

const ALLOWED_DOC_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "application/pdf",
]);
const MAX_DOC_BYTES = 10 * 1024 * 1024; // 10 MB
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseDocumentDataUrl(
  dataUrl: string
): { mimeType: string; buffer: Buffer } | null {
  const match = /^data:(image\/(?:jpeg|png)|application\/pdf);base64,(.+)$/.exec(
    dataUrl
  );
  if (!match || !match[1] || !match[2]) return null;
  const mimeType = match[1];
  if (!ALLOWED_DOC_MIME_TYPES.has(mimeType)) return null;
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length === 0 || buffer.length > MAX_DOC_BYTES) return null;
  return { mimeType, buffer };
}

function getSafeFilename(storageKey: string, fallback: string): string {
  const base = storageKey.split("/").pop() ?? fallback;
  return base.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "document";
}

function normalizeTime(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (!match) return null;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return `${match[1]}:${match[2]}`;
}

export async function getTechnicianProfile(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const userId = req.auth?.sub;
  if (!userId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  try {
    const [row] = await sequelize.query<{
      id: string;
      name: string;
      email: string;
      specialization: string | null;
      experience_years: number | null;
      consultation_fee: string | null;
      province: string | null;
      district: string | null;
      verification_status: string | null;
      availability_status: string | null;
      rejection_reason: string | null;
      reviewed_at: Date | null;
      submitted_at: Date | null;
      payout_method: string | null;
      payout_account_name: string | null;
      payout_account_number: string | null;
      payout_bank_name: string | null;
      payout_qr_mime_type: string | null;
      has_payout_qr: boolean;
    }>(
      `
      SELECT
        u.id,
        u.name,
        u.email,
        tp.specialization,
        tp.experience_years,
        tp.consultation_fee::text AS consultation_fee,
        tp.province,
        tp.district,
        tp.verification_status::text AS verification_status,
        tp.availability_status::text AS availability_status,
        tp.rejection_reason,
        tp.reviewed_at,
        tp.created_at AS submitted_at,
        tp.payout_method::text AS payout_method,
        tp.payout_account_name,
        tp.payout_account_number,
        tp.payout_bank_name,
        tp.payout_qr_mime_type,
        (tp.payout_qr_file_data IS NOT NULL OR (tp.payout_qr_storage_bucket IS NOT NULL AND tp.payout_qr_storage_key IS NOT NULL)) AS has_payout_qr
      FROM users u
      LEFT JOIN technician_profiles tp ON tp.user_id = u.id
      WHERE u.id = :userId
      `,
      { replacements: { userId }, type: QueryTypes.SELECT }
    );

    if (!row) {
      res.status(404).json({ message: "User not found." });
      return;
    }

    const docs = await sequelize.query<{
      id: string;
      document_type: string;
      storage_bucket: string;
      storage_key: string;
      mime_type: string | null;
      size_bytes: string | null;
      has_file: boolean;
      created_at: Date;
    }>(
      `
      SELECT id, document_type, storage_bucket, storage_key, mime_type,
             size_bytes::text AS size_bytes,
             (file_data IS NOT NULL OR (storage_bucket IS NOT NULL AND storage_key IS NOT NULL)) AS has_file,
             created_at
      FROM technician_documents
      WHERE technician_id = :userId
      ORDER BY created_at DESC
      `,
      { replacements: { userId }, type: QueryTypes.SELECT }
    );

    res.status(200).json({
      profile: {
        id: row.id,
        fullName: row.name,
        email: row.email,
        specialization: row.specialization ?? "",
        experienceYears: row.experience_years ?? 0,
        consultationFee: row.consultation_fee ? Number(row.consultation_fee) : 0,
        province: row.province ?? "",
        district: row.district ?? "",
        verificationStatus: row.verification_status ?? "NOT_SUBMITTED",
        availabilityStatus: row.availability_status ?? "AVAILABLE",
        reviewNote: row.rejection_reason,
        reviewedAt: row.reviewed_at,
        submittedAt: row.submitted_at,
        payoutMethod: row.payout_method ?? "",
        payoutAccountName: row.payout_account_name ?? "",
        payoutAccountNumber: row.payout_account_number ?? "",
        payoutBankName: row.payout_bank_name ?? "",
        payoutQrMimeType: row.payout_qr_mime_type,
        hasPayoutQr: Boolean(row.has_payout_qr),
      },
      documents: docs.map((d) => ({
        id: d.id,
        name: d.storage_key.split("/").pop() ?? d.document_type,
        docType: d.document_type,
        mimeType: d.mime_type ?? "application/octet-stream",
        sizeBytes: d.size_bytes ? Number(d.size_bytes) : 0,
        hasFile: Boolean(d.has_file),
        uploadedAt: d.created_at,
      })),
    });
  } catch (error) {
    console.error("Get technician profile error:", error);
    res.status(500).json({ message: "Failed to load technician profile." });
  }
}

export async function updateTechnicianProfile(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const userId = req.auth?.sub;
  if (!userId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  const body = req.body as
    | {
        fullName?: unknown;
        specialization?: unknown;
        experienceYears?: unknown;
        consultationFee?: unknown;
        province?: unknown;
        district?: unknown;
        availabilityStatus?: unknown;
        payoutMethod?: unknown;
        payoutAccountName?: unknown;
        payoutAccountNumber?: unknown;
        payoutBankName?: unknown;
        payoutQr?: unknown;
        removePayoutQr?: unknown;
      }
    | undefined;

  const fullName = typeof body?.fullName === "string" ? body.fullName.trim() : "";
  const specialization =
    typeof body?.specialization === "string" ? body.specialization.trim() : "";
  const experienceYears = Number(body?.experienceYears ?? 0);
  const consultationFee = Number(body?.consultationFee ?? 0);
  const province = typeof body?.province === "string" ? body.province.trim() : "";
  const district = typeof body?.district === "string" ? body.district.trim() : "";
  const availabilityStatus =
    body?.availabilityStatus === "UNAVAILABLE" ? "UNAVAILABLE" : "AVAILABLE";
  const payoutMethod =
    typeof body?.payoutMethod === "string"
      ? body.payoutMethod.trim().toUpperCase()
      : "";
  const payoutAccountName =
    typeof body?.payoutAccountName === "string"
      ? body.payoutAccountName.trim()
      : "";
  const payoutAccountNumber =
    typeof body?.payoutAccountNumber === "string"
      ? body.payoutAccountNumber.trim()
      : "";
  const payoutBankName =
    typeof body?.payoutBankName === "string" ? body.payoutBankName.trim() : "";
  const removePayoutQr = body?.removePayoutQr === true;

  if (!fullName) {
    res.status(400).json({ message: "Full name is required." });
    return;
  }
  if (!specialization) {
    res.status(400).json({ message: "Specialization is required." });
    return;
  }
  if (!Number.isInteger(experienceYears) || experienceYears < 0) {
    res.status(400).json({ message: "Experience years must be 0 or greater." });
    return;
  }
  if (!Number.isFinite(consultationFee) || consultationFee <= 0) {
    res.status(400).json({ message: "Consultation fee must be greater than 0." });
    return;
  }
  if (
    !VALID_PAYMENT_PROVIDERS.has(payoutMethod) ||
    !payoutAccountName ||
    !payoutAccountNumber
  ) {
    res.status(400).json({
      message:
        "Payout method (ESEWA, KHALTI, QR, or BANK_TRANSFER), account name, and account number/ID are required.",
    });
    return;
  }
  if (payoutMethod === "BANK_TRANSFER" && !payoutBankName) {
    res.status(400).json({
      message: "Bank name is required when payout method is BANK_TRANSFER.",
    });
    return;
  }

  let payoutQrParsed: {
    name: string;
    mimeType: "image/jpeg" | "image/png";
    buffer: Buffer;
  } | null = null;
  if (body?.payoutQr !== undefined && body.payoutQr !== null) {
    const imgObj = body.payoutQr as { name?: unknown; dataUrl?: unknown };
    const dataUrl = typeof imgObj.dataUrl === "string" ? imgObj.dataUrl : "";
    const parsed = parseValidatedImageDataUrl(dataUrl);
    if (!parsed) {
      res.status(400).json({
        message: "Payout QR image must be a valid PNG or JPEG up to 10 MB.",
      });
      return;
    }
    payoutQrParsed = {
      name: sanitizeImageFilename(
        typeof imgObj.name === "string" ? imgObj.name : "payout-qr.png",
        "payout-qr.png"
      ),
      mimeType: parsed.mimeType,
      buffer: parsed.buffer,
    };
  }

  let uploadedQr: StorageObjectRef | null = null;
  let oldQrToDelete: StorageObjectRef | null = null;
  const transaction = await sequelize.transaction();
  try {
    const [existingProfile] = await sequelize.query<{
      payout_qr_storage_bucket: string | null;
      payout_qr_storage_key: string | null;
    }>(
      `SELECT payout_qr_storage_bucket, payout_qr_storage_key FROM technician_profiles WHERE user_id = :userId LIMIT 1`,
      { replacements: { userId }, type: QueryTypes.SELECT, transaction }
    );

    await sequelize.query(
      `UPDATE users SET name = :fullName, updated_at = NOW() WHERE id = :userId`,
      { replacements: { fullName, userId }, transaction }
    );

    if (payoutQrParsed) {
      uploadedQr = await uploadPrivateObject({
        bucket: STORAGE_BUCKETS.TECHNICIAN_PAYOUT_QR,
        key: `${userId}/${crypto.randomUUID()}_${payoutQrParsed.name}`,
        buffer: payoutQrParsed.buffer,
        contentType: payoutQrParsed.mimeType,
      });
      if (
        existingProfile?.payout_qr_storage_bucket &&
        existingProfile.payout_qr_storage_key
      ) {
        oldQrToDelete = {
          bucket: existingProfile.payout_qr_storage_bucket,
          key: existingProfile.payout_qr_storage_key,
        };
      }

      await sequelize.query(
        `
        INSERT INTO technician_profiles (
          user_id, specialization, experience_years, consultation_fee,
          province, district, availability_status, verification_status,
          payout_method, payout_account_name, payout_account_number, payout_bank_name,
          payout_qr_storage_bucket, payout_qr_storage_key, payout_qr_mime_type, payout_qr_size_bytes, payout_qr_file_data,
          created_at, updated_at
        )
        VALUES (
          :userId, :specialization, :experienceYears, :consultationFee,
          :province, :district, :availabilityStatus, 'PENDING',
          :payoutMethod, :payoutAccountName, :payoutAccountNumber, :payoutBankName,
          :qrBucket, :qrKey, :qrMime, :qrSize, NULL,
          NOW(), NOW()
        )
        ON CONFLICT (user_id) DO UPDATE
        SET specialization = EXCLUDED.specialization,
            experience_years = EXCLUDED.experience_years,
            consultation_fee = EXCLUDED.consultation_fee,
            province = EXCLUDED.province,
            district = EXCLUDED.district,
            availability_status = EXCLUDED.availability_status,
            payout_method = EXCLUDED.payout_method,
            payout_account_name = EXCLUDED.payout_account_name,
            payout_account_number = EXCLUDED.payout_account_number,
            payout_bank_name = EXCLUDED.payout_bank_name,
            payout_qr_storage_bucket = EXCLUDED.payout_qr_storage_bucket,
            payout_qr_storage_key = EXCLUDED.payout_qr_storage_key,
            payout_qr_mime_type = EXCLUDED.payout_qr_mime_type,
            payout_qr_size_bytes = EXCLUDED.payout_qr_size_bytes,
            payout_qr_file_data = NULL,
            updated_at = NOW()
        `,
        {
          replacements: {
            userId,
            specialization,
            experienceYears,
            consultationFee: Math.round(consultationFee),
            province: province || null,
            district: district || null,
            availabilityStatus,
            payoutMethod,
            payoutAccountName,
            payoutAccountNumber,
            payoutBankName: payoutBankName || null,
            qrBucket: uploadedQr.bucket,
            qrKey: uploadedQr.key,
            qrMime: payoutQrParsed.mimeType,
            qrSize: payoutQrParsed.buffer.length,
          },
          transaction,
        }
      );
    } else {
      if (
        removePayoutQr &&
        existingProfile?.payout_qr_storage_bucket &&
        existingProfile.payout_qr_storage_key
      ) {
        oldQrToDelete = {
          bucket: existingProfile.payout_qr_storage_bucket,
          key: existingProfile.payout_qr_storage_key,
        };
      }
      await sequelize.query(
        `
        INSERT INTO technician_profiles (
          user_id, specialization, experience_years, consultation_fee,
          province, district, availability_status, verification_status,
          payout_method, payout_account_name, payout_account_number, payout_bank_name,
          created_at, updated_at
        )
        VALUES (
          :userId, :specialization, :experienceYears, :consultationFee,
          :province, :district, :availabilityStatus, 'PENDING',
          :payoutMethod, :payoutAccountName, :payoutAccountNumber, :payoutBankName,
          NOW(), NOW()
        )
        ON CONFLICT (user_id) DO UPDATE
        SET specialization = EXCLUDED.specialization,
            experience_years = EXCLUDED.experience_years,
            consultation_fee = EXCLUDED.consultation_fee,
            province = EXCLUDED.province,
            district = EXCLUDED.district,
            availability_status = EXCLUDED.availability_status,
            payout_method = EXCLUDED.payout_method,
            payout_account_name = EXCLUDED.payout_account_name,
            payout_account_number = EXCLUDED.payout_account_number,
            payout_bank_name = EXCLUDED.payout_bank_name,
            payout_qr_storage_bucket = CASE WHEN :removePayoutQr THEN NULL ELSE technician_profiles.payout_qr_storage_bucket END,
            payout_qr_storage_key = CASE WHEN :removePayoutQr THEN NULL ELSE technician_profiles.payout_qr_storage_key END,
            payout_qr_mime_type = CASE WHEN :removePayoutQr THEN NULL ELSE technician_profiles.payout_qr_mime_type END,
            payout_qr_size_bytes = CASE WHEN :removePayoutQr THEN NULL ELSE technician_profiles.payout_qr_size_bytes END,
            payout_qr_file_data = CASE WHEN :removePayoutQr THEN NULL ELSE technician_profiles.payout_qr_file_data END,
            updated_at = NOW()
        `,
        {
          replacements: {
            userId,
            specialization,
            experienceYears,
            consultationFee: Math.round(consultationFee),
            province: province || null,
            district: district || null,
            availabilityStatus,
            payoutMethod,
            payoutAccountName,
            payoutAccountNumber,
            payoutBankName: payoutBankName || null,
            removePayoutQr,
          },
          transaction,
        }
      );
    }

    await transaction.commit();
    if (oldQrToDelete) {
      await deleteStoredObjectsQuietly([oldQrToDelete]);
    }
    res.status(200).json({ message: "Technician profile saved." });
  } catch (error) {
    await transaction.rollback();
    if (uploadedQr) {
      await deleteStoredObjectsQuietly([uploadedQr]);
    }
    handleStorageError(res, error, "Failed to save technician profile.");
  }
}

export async function submitTechnicianVerification(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const userId = req.auth?.sub;
  if (!userId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  const body = req.body as
    | {
        fullName?: unknown;
        specialization?: unknown;
        experienceYears?: unknown;
        consultationFee?: unknown;
        province?: unknown;
        district?: unknown;
        documents?: unknown;
        payoutMethod?: unknown;
        payoutAccountName?: unknown;
        payoutAccountNumber?: unknown;
        payoutBankName?: unknown;
        payoutQr?: unknown;
      }
    | undefined;

  const fullName = typeof body?.fullName === "string" ? body.fullName.trim() : "";
  const specialization =
    typeof body?.specialization === "string" ? body.specialization.trim() : "";
  const experienceYears = Number(body?.experienceYears ?? -1);
  const consultationFee = Number(body?.consultationFee ?? 0);
  const province = typeof body?.province === "string" ? body.province.trim() : "";
  const district = typeof body?.district === "string" ? body.district.trim() : "";
  const payoutMethod =
    typeof body?.payoutMethod === "string"
      ? body.payoutMethod.trim().toUpperCase()
      : "";
  const payoutAccountName =
    typeof body?.payoutAccountName === "string"
      ? body.payoutAccountName.trim()
      : "";
  const payoutAccountNumber =
    typeof body?.payoutAccountNumber === "string"
      ? body.payoutAccountNumber.trim()
      : "";
  const payoutBankName =
    typeof body?.payoutBankName === "string" ? body.payoutBankName.trim() : "";
  const rawDocs = Array.isArray(body?.documents)
    ? body.documents.filter(
        (d): d is Record<string, unknown> => typeof d === "object" && d !== null
      )
    : [];

  if (!fullName || !specialization || !province || !district) {
    res.status(400).json({ message: "Full name, specialization, province, and district are required." });
    return;
  }
  if (!Number.isInteger(experienceYears) || experienceYears < 0) {
    res.status(400).json({ message: "Experience years must be 0 or greater." });
    return;
  }
  if (!Number.isFinite(consultationFee) || consultationFee <= 0) {
    res.status(400).json({ message: "Consultation fee must be greater than 0." });
    return;
  }
  if (
    !VALID_PAYMENT_PROVIDERS.has(payoutMethod) ||
    !payoutAccountName ||
    !payoutAccountNumber
  ) {
    res.status(400).json({
      message:
        "Receiving payout account details (method, account holder name, and account number/ID) are required for KYC verification.",
    });
    return;
  }
  if (payoutMethod === "BANK_TRANSFER" && !payoutBankName) {
    res.status(400).json({
      message: "Bank name is required when payout method is BANK_TRANSFER.",
    });
    return;
  }
  if (rawDocs.length === 0) {
    res.status(400).json({ message: "Please attach at least one KYC verification document." });
    return;
  }

  let payoutQrParsed: {
    name: string;
    mimeType: "image/jpeg" | "image/png";
    buffer: Buffer;
  } | null = null;
  if (body?.payoutQr !== undefined && body.payoutQr !== null) {
    const imgObj = body.payoutQr as { name?: unknown; dataUrl?: unknown };
    const dataUrl = typeof imgObj.dataUrl === "string" ? imgObj.dataUrl : "";
    const parsed = parseValidatedImageDataUrl(dataUrl);
    if (!parsed) {
      res.status(400).json({
        message: "Payout QR image must be a valid PNG or JPEG up to 10 MB.",
      });
      return;
    }
    payoutQrParsed = {
      name: sanitizeImageFilename(
        typeof imgObj.name === "string" ? imgObj.name : "payout-qr.png",
        "payout-qr.png"
      ),
      mimeType: parsed.mimeType,
      buffer: parsed.buffer,
    };
  }

  const keepDocIds: string[] = [];
  const newDocs: Array<{
    name: string;
    mimeType: string;
    sizeBytes: number;
    docType: string;
    fileData: Buffer;
  }> = [];

  for (const d of rawDocs) {
    const name = typeof d.name === "string" ? d.name.trim() : "document";
    const docType =
      typeof d.docType === "string" && d.docType.trim()
        ? d.docType.trim()
        : "KYC_DOCUMENT";
    const dataUrl = typeof d.dataUrl === "string" ? d.dataUrl : "";
    const existingId = typeof d.id === "string" ? d.id.trim() : "";

    if (dataUrl) {
      const parsed = parseDocumentDataUrl(dataUrl);
      if (!parsed) {
        res.status(400).json({
          message: `${name}: only valid PNG, JPEG, or PDF files up to 10 MB are allowed.`,
        });
        return;
      }
      newDocs.push({
        name,
        mimeType: parsed.mimeType,
        sizeBytes: parsed.buffer.length,
        docType,
        fileData: parsed.buffer,
      });
    } else if (existingId && UUID_REGEX.test(existingId)) {
      keepDocIds.push(existingId);
    } else {
      res.status(400).json({
        message: `${name}: file content is missing. Please re-select the document to upload it.`,
      });
      return;
    }
  }

  const uploadedObjects: StorageObjectRef[] = [];
  const objectsToDeleteAfterCommit: StorageObjectRef[] = [];
  const transaction = await sequelize.transaction();
  try {
    const [existingProfile] = await sequelize.query<{
      payout_qr_storage_bucket: string | null;
      payout_qr_storage_key: string | null;
    }>(
      `SELECT payout_qr_storage_bucket, payout_qr_storage_key FROM technician_profiles WHERE user_id = :userId LIMIT 1`,
      { replacements: { userId }, type: QueryTypes.SELECT, transaction }
    );

    await sequelize.query(
      `UPDATE users SET name = :fullName, updated_at = NOW() WHERE id = :userId`,
      { replacements: { fullName, userId }, transaction }
    );

    if (payoutQrParsed) {
      const storedQr = await uploadPrivateObject({
        bucket: STORAGE_BUCKETS.TECHNICIAN_PAYOUT_QR,
        key: `${userId}/${crypto.randomUUID()}_${payoutQrParsed.name}`,
        buffer: payoutQrParsed.buffer,
        contentType: payoutQrParsed.mimeType,
      });
      uploadedObjects.push(storedQr);
      if (
        existingProfile?.payout_qr_storage_bucket &&
        existingProfile.payout_qr_storage_key
      ) {
        objectsToDeleteAfterCommit.push({
          bucket: existingProfile.payout_qr_storage_bucket,
          key: existingProfile.payout_qr_storage_key,
        });
      }

      await sequelize.query(
        `
        INSERT INTO technician_profiles (
          user_id, specialization, experience_years, consultation_fee,
          province, district, verification_status, availability_status,
          payout_method, payout_account_name, payout_account_number, payout_bank_name,
          payout_qr_storage_bucket, payout_qr_storage_key, payout_qr_mime_type, payout_qr_size_bytes, payout_qr_file_data,
          rejection_reason, created_at, updated_at
        )
        VALUES (
          :userId, :specialization, :experienceYears, :consultationFee,
          :province, :district, 'PENDING', 'AVAILABLE',
          :payoutMethod, :payoutAccountName, :payoutAccountNumber, :payoutBankName,
          :qrBucket, :qrKey, :qrMime, :qrSize, NULL,
          NULL, NOW(), NOW()
        )
        ON CONFLICT (user_id) DO UPDATE
        SET specialization = EXCLUDED.specialization,
            experience_years = EXCLUDED.experience_years,
            consultation_fee = EXCLUDED.consultation_fee,
            province = EXCLUDED.province,
            district = EXCLUDED.district,
            verification_status = 'PENDING',
            payout_method = EXCLUDED.payout_method,
            payout_account_name = EXCLUDED.payout_account_name,
            payout_account_number = EXCLUDED.payout_account_number,
            payout_bank_name = EXCLUDED.payout_bank_name,
            payout_qr_storage_bucket = EXCLUDED.payout_qr_storage_bucket,
            payout_qr_storage_key = EXCLUDED.payout_qr_storage_key,
            payout_qr_mime_type = EXCLUDED.payout_qr_mime_type,
            payout_qr_size_bytes = EXCLUDED.payout_qr_size_bytes,
            payout_qr_file_data = NULL,
            rejection_reason = NULL,
            updated_at = NOW()
        `,
        {
          replacements: {
            userId,
            specialization,
            experienceYears,
            consultationFee: Math.round(consultationFee),
            province,
            district,
            payoutMethod,
            payoutAccountName,
            payoutAccountNumber,
            payoutBankName: payoutBankName || null,
            qrBucket: storedQr.bucket,
            qrKey: storedQr.key,
            qrMime: payoutQrParsed.mimeType,
            qrSize: payoutQrParsed.buffer.length,
          },
          transaction,
        }
      );
    } else {
      await sequelize.query(
        `
        INSERT INTO technician_profiles (
          user_id, specialization, experience_years, consultation_fee,
          province, district, verification_status, availability_status,
          payout_method, payout_account_name, payout_account_number, payout_bank_name,
          rejection_reason, created_at, updated_at
        )
        VALUES (
          :userId, :specialization, :experienceYears, :consultationFee,
          :province, :district, 'PENDING', 'AVAILABLE',
          :payoutMethod, :payoutAccountName, :payoutAccountNumber, :payoutBankName,
          NULL, NOW(), NOW()
        )
        ON CONFLICT (user_id) DO UPDATE
        SET specialization = EXCLUDED.specialization,
            experience_years = EXCLUDED.experience_years,
            consultation_fee = EXCLUDED.consultation_fee,
            province = EXCLUDED.province,
            district = EXCLUDED.district,
            verification_status = 'PENDING',
            payout_method = EXCLUDED.payout_method,
            payout_account_name = EXCLUDED.payout_account_name,
            payout_account_number = EXCLUDED.payout_account_number,
            payout_bank_name = EXCLUDED.payout_bank_name,
            rejection_reason = NULL,
            updated_at = NOW()
        `,
        {
          replacements: {
            userId,
            specialization,
            experienceYears,
            consultationFee: Math.round(consultationFee),
            province,
            district,
            payoutMethod,
            payoutAccountName,
            payoutAccountNumber,
            payoutBankName: payoutBankName || null,
          },
          transaction,
        }
      );
    }

    if (keepDocIds.length > 0) {
      const removedDocs = await sequelize.query<{
        storage_bucket: string | null;
        storage_key: string | null;
      }>(
        `
        SELECT storage_bucket, storage_key
        FROM technician_documents
        WHERE technician_id = :userId
          AND id NOT IN (:keepDocIds)
        `,
        { replacements: { userId, keepDocIds }, type: QueryTypes.SELECT, transaction }
      );
      for (const d of removedDocs) {
        if (d.storage_bucket && d.storage_key) {
          objectsToDeleteAfterCommit.push({
            bucket: d.storage_bucket,
            key: d.storage_key,
          });
        }
      }
      await sequelize.query(
        `
        DELETE FROM technician_documents
        WHERE technician_id = :userId
          AND id NOT IN (:keepDocIds)
        `,
        { replacements: { userId, keepDocIds }, transaction }
      );
    } else {
      const removedDocs = await sequelize.query<{
        storage_bucket: string | null;
        storage_key: string | null;
      }>(
        `
        SELECT storage_bucket, storage_key
        FROM technician_documents
        WHERE technician_id = :userId
        `,
        { replacements: { userId }, type: QueryTypes.SELECT, transaction }
      );
      for (const d of removedDocs) {
        if (d.storage_bucket && d.storage_key) {
          objectsToDeleteAfterCommit.push({
            bucket: d.storage_bucket,
            key: d.storage_key,
          });
        }
      }
      await sequelize.query(
        `DELETE FROM technician_documents WHERE technician_id = :userId`,
        { replacements: { userId }, transaction }
      );
    }

    for (const doc of newDocs) {
      const safeName = doc.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
      const storageKey = `${userId}/${crypto.randomUUID()}_${safeName}`;
      const storedDoc = await uploadPrivateObject({
        bucket: STORAGE_BUCKETS.TECHNICIAN_KYC,
        key: storageKey,
        buffer: doc.fileData,
        contentType: doc.mimeType,
      });
      uploadedObjects.push(storedDoc);

      await sequelize.query(
        `
        INSERT INTO technician_documents (
          id, technician_id, document_type, storage_bucket, storage_key, mime_type, size_bytes, file_data, created_at
        )
        VALUES (
          gen_random_uuid(), :userId, :docType, :storageBucket, :storageKey, :mimeType, :sizeBytes, NULL, NOW()
        )
        `,
        {
          replacements: {
            userId,
            docType: doc.docType,
            storageBucket: storedDoc.bucket,
            storageKey: storedDoc.key,
            mimeType: doc.mimeType,
            sizeBytes: doc.sizeBytes,
          },
          transaction,
        }
      );
    }

    const admins = await sequelize.query<{ id: string }>(
      `SELECT id FROM users WHERE role = 'ADMIN' AND is_active = true`,
      { type: QueryTypes.SELECT, transaction }
    );
    for (const admin of admins) {
      await sequelize.query(
        `
        INSERT INTO notifications (
          id, user_id, type, title, body, channel, status, related_entity_type, related_entity_id, created_at
        )
        VALUES (
          gen_random_uuid(), :adminId, 'TECHNICIAN_KYC_SUBMITTED',
          'Technician verification submitted', :body,
          'IN_APP', 'PENDING', 'TECHNICIAN', :userId, NOW()
        )
        `,
        {
          replacements: {
            adminId: admin.id,
            body: `${fullName} submitted KYC details for review.`,
            userId,
          },
          transaction,
        }
      );
    }

    await transaction.commit();
    await deleteStoredObjectsQuietly(objectsToDeleteAfterCommit);
    res.status(200).json({
      message: "Verification submitted for admin review.",
      verificationStatus: "PENDING",
    });
  } catch (error) {
    await transaction.rollback();
    await deleteStoredObjectsQuietly(uploadedObjects);
    handleStorageError(res, error, "Failed to submit verification.");
  }
}

export async function getTechnicianDocumentFile(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const userId = req.auth?.sub;
  const docId = typeof req.params.docId === "string" ? req.params.docId : "";
  if (!userId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }
  if (!UUID_REGEX.test(docId)) {
    res.status(400).json({ message: "Invalid document ID." });
    return;
  }

  try {
    const [doc] = await sequelize.query<{
      storage_bucket: string | null;
      storage_key: string;
      document_type: string;
      mime_type: string | null;
      file_data: Buffer | null;
    }>(
      `
      SELECT storage_bucket, storage_key, document_type, mime_type, file_data
      FROM technician_documents
      WHERE id = :docId AND technician_id = :userId
      LIMIT 1
      `,
      { replacements: { docId, userId }, type: QueryTypes.SELECT }
    );

    if (!doc) {
      res.status(404).json({ message: "Document not found." });
      return;
    }
    const bytes = await resolveStoredObjectBytes({
      legacyBytes: doc.file_data,
      bucket: doc.storage_bucket,
      key: doc.storage_key,
    });
    if (!bytes) {
      res.status(404).json({
        message: "Document file preview is unavailable. Please re-upload this file.",
      });
      return;
    }

    const mimeType =
      doc.mime_type && ALLOWED_DOC_MIME_TYPES.has(doc.mime_type)
        ? doc.mime_type
        : "application/octet-stream";
    const safeName = getSafeFilename(doc.storage_key, doc.document_type);

    res.setHeader("Content-Type", mimeType);
    res.setHeader("Content-Disposition", `inline; filename="${safeName}"`);
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.status(200).send(bytes);
  } catch (error) {
    console.error("Get technician document file error:", error);
    res.status(500).json({ message: "Failed to load document." });
  }
}

export async function getTechnicianPayoutQrFile(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const userId = req.auth?.sub;
  if (!userId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  try {
    const [row] = await sequelize.query<{
      payout_qr_storage_bucket: string | null;
      payout_qr_storage_key: string | null;
      payout_qr_mime_type: string | null;
      payout_qr_file_data: Buffer | null;
    }>(
      `
      SELECT payout_qr_storage_bucket, payout_qr_storage_key, payout_qr_mime_type, payout_qr_file_data
      FROM technician_profiles
      WHERE user_id = :userId
      LIMIT 1
      `,
      { replacements: { userId }, type: QueryTypes.SELECT }
    );

    const bytes = row
      ? await resolveStoredObjectBytes({
          legacyBytes: row.payout_qr_file_data,
          bucket: row.payout_qr_storage_bucket,
          key: row.payout_qr_storage_key,
        })
      : null;

    if (!bytes) {
      res.status(404).json({ message: "No payout QR image uploaded." });
      return;
    }

    streamPrivateImage(
      res,
      bytes,
      row?.payout_qr_mime_type,
      row?.payout_qr_storage_key,
      "payout-qr.png"
    );
  } catch (error) {
    console.error("Get technician payout QR error:", error);
    res.status(500).json({ message: "Failed to load payout QR image." });
  }
}

export async function getTechnicianAvailability(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const userId = req.auth?.sub;
  if (!userId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  try {
    const rows = await sequelize.query<{
      id: string;
      day_of_week: number;
      start_time: string;
      end_time: string;
    }>(
      `
      SELECT id, day_of_week, start_time::text AS start_time, end_time::text AS end_time
      FROM technician_availability
      WHERE technician_id = :userId
      ORDER BY day_of_week ASC, start_time ASC
      `,
      { replacements: { userId }, type: QueryTypes.SELECT }
    );

    res.status(200).json({
      slots: rows.map((r) => ({
        id: r.id,
        dayOfWeek: DAY_NAMES[r.day_of_week] ?? "Monday",
        dayNumber: r.day_of_week,
        startTime: r.start_time.slice(0, 5),
        endTime: r.end_time.slice(0, 5),
      })),
    });
  } catch (error) {
    console.error("Get technician availability error:", error);
    res.status(500).json({ message: "Failed to load availability." });
  }
}

export async function saveTechnicianAvailability(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const userId = req.auth?.sub;
  if (!userId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  const body = req.body as { slots?: unknown } | undefined;
  if (!Array.isArray(body?.slots)) {
    res.status(400).json({ message: "slots array is required." });
    return;
  }

  const parsedSlots: Array<{
    dayOfWeek: number;
    startTime: string;
    endTime: string;
  }> = [];

  for (const item of body.slots) {
    if (typeof item !== "object" || item === null) {
      res.status(400).json({ message: "Invalid slot format." });
      return;
    }
    const slot = item as Record<string, unknown>;
    const dayOfWeek = dayNameToNumber(slot.dayOfWeek);
    const startTime = normalizeTime(slot.startTime);
    const endTime = normalizeTime(slot.endTime);

    if (dayOfWeek === null || !startTime || !endTime || startTime >= endTime) {
      res.status(400).json({ message: "Each slot must have a valid day and end time after start time." });
      return;
    }
    parsedSlots.push({ dayOfWeek, startTime, endTime });
  }

  const transaction = await sequelize.transaction();
  try {
    const [profile] = await sequelize.query<{ user_id: string }>(
      `SELECT user_id FROM technician_profiles WHERE user_id = :userId LIMIT 1`,
      { replacements: { userId }, type: QueryTypes.SELECT, transaction }
    );
    if (!profile) {
      await transaction.rollback();
      res.status(400).json({ message: "Save your technician profile before setting availability." });
      return;
    }

    await sequelize.query(
      `DELETE FROM technician_availability WHERE technician_id = :userId`,
      { replacements: { userId }, transaction }
    );

    for (const s of parsedSlots) {
      await sequelize.query(
        `
        INSERT INTO technician_availability (id, technician_id, day_of_week, start_time, end_time, created_at)
        VALUES (gen_random_uuid(), :userId, :dayOfWeek, :startTime, :endTime, NOW())
        `,
        {
          replacements: {
            userId,
            dayOfWeek: s.dayOfWeek,
            startTime: s.startTime,
            endTime: s.endTime,
          },
          transaction,
        }
      );
    }

    await transaction.commit();
    res.status(200).json({ message: "Availability saved.", count: parsedSlots.length });
  } catch (error) {
    await transaction.rollback();
    console.error("Save technician availability error:", error);
    res.status(500).json({ message: "Failed to save availability." });
  }
}
