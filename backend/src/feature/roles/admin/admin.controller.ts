import crypto from "node:crypto";
import type { Response } from "express";
import { QueryTypes } from "sequelize";
import { sequelize } from "../../../config/index.js";
import type { AuthenticatedRequest } from "../../../shared/auth.middleware.js";
import {
  VALID_PAYMENT_PROVIDERS,
  sanitizeImageFilename,
  streamPrivateImage,
  validateImageDataUrl,
} from "../../../shared/image-validation.js";
import {
  STORAGE_BUCKETS,
  type StorageObjectRef,
  deleteStoredObjectsQuietly,
  handleStorageError,
  resolveStoredObjectBytes,
  uploadPrivateObject,
} from "../../../shared/object-storage.js";

const VALID_TECH_STATUSES = new Set([
  "PENDING",
  "APPROVED",
  "REJECTED",
  "SUSPENDED",
]);

const ALLOWED_DOC_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "application/pdf",
]);

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getSingleParam(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function getQueryString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export async function getAdminAnalytics(
  _req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  try {
    const [countsRow] = await sequelize.query<{
      farmers: string;
      technicians: string;
      bookings: string;
      pending_verification: string;
      pending_qr: string;
      pending_payment_reviews: string;
      pending_payout_transfers: string;
      disputed_payouts: string;
      amount_collected: string;
      admin_commission_retained: string;
      technician_payouts_confirmed: string;
    }>(
      `
      SELECT
        (SELECT COUNT(*) FROM users WHERE role = 'FARMER') AS farmers,
        (SELECT COUNT(*) FROM users WHERE role = 'TECHNICIAN') AS technicians,
        (SELECT COUNT(*) FROM bookings) AS bookings,
        (SELECT COUNT(*) FROM technician_profiles WHERE verification_status = 'PENDING') AS pending_verification,
        (SELECT COUNT(*) FROM payments WHERE status IN ('PENDING', 'AWAITING_ADMIN_REVIEW')) AS pending_qr,
        (SELECT COUNT(*) FROM payments WHERE status IN ('PENDING', 'AWAITING_ADMIN_REVIEW')) AS pending_payment_reviews,
        (SELECT COUNT(*) FROM payments p
          WHERE p.status = 'ADMIN_CONFIRMED'
            AND NOT EXISTS (
              SELECT 1 FROM payment_payouts pp
              WHERE pp.payment_id = p.id
                AND pp.status IN ('SENT_AWAITING_TECH_CONFIRM', 'TECH_CONFIRMED')
            )
        ) AS pending_payout_transfers,
        (SELECT COUNT(*) FROM payment_payouts WHERE status = 'TECH_DISPUTED') AS disputed_payouts,
        (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE status IN ('ADMIN_CONFIRMED', 'SUCCESS')) AS amount_collected,
        (SELECT COALESCE(SUM(admin_commission_amount), 0) FROM payments WHERE status IN ('ADMIN_CONFIRMED', 'SUCCESS')) AS admin_commission_retained,
        (SELECT COALESCE(SUM(amount), 0) FROM payment_payouts WHERE status = 'TECH_CONFIRMED') AS technician_payouts_confirmed
      `,
      { type: QueryTypes.SELECT }
    );

    const bookingsByStatus = await sequelize.query<{
      status: string;
      count: string;
    }>(
      `SELECT status::text AS status, COUNT(*)::text AS count FROM bookings GROUP BY status`,
      { type: QueryTypes.SELECT }
    );

    const paymentsByStatus = await sequelize.query<{
      status: string;
      count: string;
    }>(
      `SELECT status::text AS status, COUNT(*)::text AS count FROM payments GROUP BY status`,
      { type: QueryTypes.SELECT }
    );

    const auditLogs = await sequelize.query<{
      id: string;
      admin_email: string | null;
      action: string;
      entity_type: string;
      entity_id: string | null;
      reason: string | null;
      metadata: Record<string, unknown> | null;
      created_at: Date;
    }>(
      `
      SELECT
        l.id,
        u.email AS admin_email,
        l.action,
        l.entity_type,
        l.entity_id,
        l.reason,
        l.metadata,
        l.created_at
      FROM admin_action_logs l
      LEFT JOIN users u ON u.id = l.admin_id
      ORDER BY l.created_at DESC
      LIMIT 15
      `,
      { type: QueryTypes.SELECT }
    );

    res.status(200).json({
      summary: {
        farmers: Number(countsRow?.farmers ?? 0),
        technicians: Number(countsRow?.technicians ?? 0),
        bookings: Number(countsRow?.bookings ?? 0),
        pendingVerification: Number(countsRow?.pending_verification ?? 0),
        pendingQr: Number(countsRow?.pending_qr ?? 0),
        pendingPaymentReviews: Number(countsRow?.pending_payment_reviews ?? 0),
        pendingPayoutTransfers: Number(countsRow?.pending_payout_transfers ?? 0),
        disputedPayouts: Number(countsRow?.disputed_payouts ?? 0),
        amountCollected: Number(countsRow?.amount_collected ?? 0),
        grossCollected: Number(countsRow?.amount_collected ?? 0),
        adminCommissionRetained: Number(countsRow?.admin_commission_retained ?? 0),
        technicianPayoutsConfirmed: Number(countsRow?.technician_payouts_confirmed ?? 0),
      },
      bookingsByStatus: bookingsByStatus.map((r) => ({
        status: r.status,
        count: Number(r.count),
      })),
      paymentsByStatus: paymentsByStatus.map((r) => ({
        status: r.status,
        count: Number(r.count),
      })),
      auditLogs: auditLogs.map((l) => ({
        id: l.id,
        adminEmail: l.admin_email ?? "admin",
        action: l.action,
        target:
          (typeof l.metadata?.targetName === "string"
            ? l.metadata.targetName
            : null) ?? `${l.entity_type} ${l.entity_id ?? ""}`.trim(),
        reason: l.reason,
        createdAt: l.created_at,
      })),
    });
  } catch (error) {
    console.error("Admin analytics error:", error);
    res.status(500).json({ message: "Failed to load admin analytics." });
  }
}

export async function listAdminTechnicians(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  try {
    const statusParam = getQueryString(req.query.status).toUpperCase();
    const filterByStatus = VALID_TECH_STATUSES.has(statusParam);

    const rows = await sequelize.query<{
      user_id: string;
      name: string;
      email: string | null;
      specialization: string;
      experience_years: number;
      consultation_fee: string;
      province: string | null;
      district: string | null;
      verification_status: string;
      rejection_reason: string | null;
      created_at: Date;
    }>(
      `
      SELECT
        tp.user_id,
        u.name,
        u.email,
        tp.specialization,
        tp.experience_years,
        tp.consultation_fee::text AS consultation_fee,
        tp.province,
        tp.district,
        tp.verification_status::text AS verification_status,
        tp.rejection_reason,
        tp.created_at
      FROM technician_profiles tp
      JOIN users u ON u.id = tp.user_id
      ${filterByStatus ? "WHERE tp.verification_status = :status" : ""}
      ORDER BY tp.created_at DESC
      `,
      {
        replacements: filterByStatus ? { status: statusParam } : {},
        type: QueryTypes.SELECT,
      }
    );

    const docs = await sequelize.query<{
      id: string;
      technician_id: string;
      document_type: string;
      storage_bucket: string;
      storage_key: string;
      mime_type: string | null;
      size_bytes: string | null;
      has_file: boolean;
    }>(
      `
      SELECT id, technician_id, document_type, storage_bucket, storage_key,
             mime_type, size_bytes::text AS size_bytes,
             (file_data IS NOT NULL OR (storage_bucket IS NOT NULL AND storage_key IS NOT NULL)) AS has_file
      FROM technician_documents
      ORDER BY created_at DESC
      `,
      { type: QueryTypes.SELECT }
    );

    const statusCounts = await sequelize.query<{
      status: string;
      count: string;
    }>(
      `SELECT verification_status::text AS status, COUNT(*)::text AS count FROM technician_profiles GROUP BY verification_status`,
      { type: QueryTypes.SELECT }
    );

    const docsByTech = new Map<string, typeof docs>();
    for (const d of docs) {
      const list = docsByTech.get(d.technician_id) ?? [];
      list.push(d);
      docsByTech.set(d.technician_id, list);
    }

    const counts: Record<string, number> = {
      PENDING: 0,
      APPROVED: 0,
      REJECTED: 0,
      SUSPENDED: 0,
    };
    for (const c of statusCounts) {
      counts[c.status] = Number(c.count);
    }

    res.status(200).json({
      counts,
      technicians: rows.map((r) => ({
        id: r.user_id,
        name: r.name,
        email: r.email ?? "",
        specialization: r.specialization,
        experienceYears: r.experience_years,
        consultationFee: Number(r.consultation_fee),
        province: r.province ?? "",
        district: r.district ?? "",
        status: r.verification_status,
        lastReason: r.rejection_reason,
        submittedAt: r.created_at,
        documents: (docsByTech.get(r.user_id) ?? []).map((doc) => ({
          id: doc.id,
          name: doc.storage_key.split("/").pop() ?? doc.document_type,
          docType: doc.document_type,
          mimeType: doc.mime_type ?? "application/octet-stream",
          sizeBytes: doc.size_bytes ? Number(doc.size_bytes) : null,
          bucket: doc.storage_bucket,
          hasFile: Boolean(doc.has_file),
        })),
      })),
    });
  } catch (error) {
    console.error("Admin list technicians error:", error);
    res.status(500).json({ message: "Failed to load technicians." });
  }
}

export async function getAdminTechnicianDocumentFile(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const techId = getSingleParam(req.params.id);
  const docId = getSingleParam(req.params.docId);

  if (!UUID_REGEX.test(techId) || !UUID_REGEX.test(docId)) {
    res.status(400).json({ message: "Invalid technician or document ID." });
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
      WHERE id = :docId AND technician_id = :techId
      LIMIT 1
      `,
      { replacements: { docId, techId }, type: QueryTypes.SELECT }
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
        message:
          "Document file bytes were not saved when this technician submitted (submitted before document storage was enabled). Ask the technician to re-upload.",
      });
      return;
    }

    const mimeType =
      doc.mime_type && ALLOWED_DOC_MIME_TYPES.has(doc.mime_type)
        ? doc.mime_type
        : "application/octet-stream";
    const safeName =
      (doc.storage_key.split("/").pop() ?? doc.document_type)
        .replace(/[^a-zA-Z0-9._-]/g, "_")
        .slice(0, 120) || "document";

    res.setHeader("Content-Type", mimeType);
    res.setHeader("Content-Disposition", `inline; filename="${safeName}"`);
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.status(200).send(bytes);
  } catch (error) {
    console.error("Admin get technician document error:", error);
    res.status(500).json({ message: "Failed to load verification document." });
  }
}

export async function getAdminTechnicianPayoutQrFile(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const techId = getSingleParam(req.params.id);
  if (!UUID_REGEX.test(techId)) {
    res.status(400).json({ message: "Invalid technician ID." });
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
      WHERE user_id = :techId
      LIMIT 1
      `,
      { replacements: { techId }, type: QueryTypes.SELECT }
    );

    const bytes = row
      ? await resolveStoredObjectBytes({
          legacyBytes: row.payout_qr_file_data,
          bucket: row.payout_qr_storage_bucket,
          key: row.payout_qr_storage_key,
        })
      : null;

    if (!bytes) {
      res.status(404).json({ message: "No payout QR uploaded for this technician." });
      return;
    }

    streamPrivateImage(
      res,
      bytes,
      row?.payout_qr_mime_type,
      row?.payout_qr_storage_key,
      "technician-payout-qr.png"
    );
  } catch (error) {
    console.error("Admin get technician payout QR error:", error);
    res.status(500).json({ message: "Failed to load technician payout QR." });
  }
}

export async function updateTechnicianStatus(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const adminId = req.auth?.sub;
  const techId = getSingleParam(req.params.id);
  const body = req.body as { status?: unknown; reason?: unknown } | undefined;
  const nextStatus = typeof body?.status === "string" ? body.status.toUpperCase() : "";
  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";

  if (!adminId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }
  if (!VALID_TECH_STATUSES.has(nextStatus) || nextStatus === "PENDING") {
    res.status(400).json({ message: "Status must be APPROVED, REJECTED, or SUSPENDED." });
    return;
  }
  if ((nextStatus === "REJECTED" || nextStatus === "SUSPENDED") && !reason) {
    res.status(400).json({ message: "A reason is required to reject or suspend a technician." });
    return;
  }

  const transaction = await sequelize.transaction();
  try {
    const [existing] = await sequelize.query<{ user_id: string; name: string }>(
      `
      SELECT tp.user_id, u.name
      FROM technician_profiles tp
      JOIN users u ON u.id = tp.user_id
      WHERE tp.user_id = :techId
      FOR UPDATE
      `,
      { replacements: { techId }, type: QueryTypes.SELECT, transaction }
    );

    if (!existing) {
      await transaction.rollback();
      res.status(404).json({ message: "Technician profile not found." });
      return;
    }

    await sequelize.query(
      `
      UPDATE technician_profiles
      SET verification_status = :nextStatus,
          reviewed_by = :adminId,
          reviewed_at = NOW(),
          rejection_reason = :reason,
          updated_at = NOW()
      WHERE user_id = :techId
      `,
      {
        replacements: {
          nextStatus,
          adminId,
          reason: reason || null,
          techId,
        },
        transaction,
      }
    );

    const action =
      nextStatus === "APPROVED"
        ? "APPROVE_TECHNICIAN"
        : nextStatus === "REJECTED"
          ? "REJECT_TECHNICIAN"
          : "SUSPEND_TECHNICIAN";

    await sequelize.query(
      `
      INSERT INTO admin_action_logs (id, admin_id, action, entity_type, entity_id, reason, metadata, created_at)
      VALUES (gen_random_uuid(), :adminId, :action, 'TECHNICIAN', :techId, :reason, CAST(:metadata AS jsonb), NOW())
      `,
      {
        replacements: {
          adminId,
          action,
          techId,
          reason: reason || null,
          metadata: JSON.stringify({ targetName: existing.name, nextStatus }),
        },
        transaction,
      }
    );

    await sequelize.query(
      `
      INSERT INTO notifications (id, user_id, type, title, body, channel, status, related_entity_type, related_entity_id, created_at)
      VALUES (gen_random_uuid(), :techId, :action, :title, :body, 'IN_APP', 'PENDING', 'TECHNICIAN', :techId, NOW())
      `,
      {
        replacements: {
          techId,
          action,
          title: `Technician application ${nextStatus.toLowerCase()}`,
          body: reason || `Your technician profile status is now ${nextStatus}.`,
        },
        transaction,
      }
    );

    await transaction.commit();
    res.status(200).json({ message: `Technician updated to ${nextStatus}.`, status: nextStatus });
  } catch (error) {
    await transaction.rollback();
    console.error("Update technician status error:", error);
    res.status(500).json({ message: "Failed to update technician status." });
  }
}

export async function listAdminUsers(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  try {
    const search = getQueryString(req.query.search).toLowerCase();
    const status = getQueryString(req.query.status).toUpperCase();
    const page = Math.max(1, Number.parseInt(getQueryString(req.query.page) || "1", 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(getQueryString(req.query.limit) || "5", 10) || 5));
    const offset = (page - 1) * limit;

    const whereClauses: string[] = [];
    const replacements: Record<string, unknown> = { limit, offset };

    if (status === "ACTIVE") whereClauses.push("u.is_active = true");
    if (status === "INACTIVE") whereClauses.push("u.is_active = false");
    if (search) {
      whereClauses.push(
        "(LOWER(u.name) LIKE :q OR LOWER(COALESCE(u.email, '')) LIKE :q OR LOWER(u.role::text) LIKE :q)"
      );
      replacements.q = `%${search}%`;
    }

    const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(" AND ")}` : "";

    const [totalRow] = await sequelize.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count FROM users u ${whereSql}`,
      { replacements, type: QueryTypes.SELECT }
    );

    const rows = await sequelize.query<{
      id: string;
      name: string;
      email: string | null;
      phone: string | null;
      role: string;
      is_active: boolean;
      created_at: Date;
      district: string | null;
    }>(
      `
      SELECT
        u.id,
        u.name,
        u.email,
        u.phone,
        u.role::text AS role,
        u.is_active,
        u.created_at,
        COALESCE(fp.district, tp.district, '') AS district
      FROM users u
      LEFT JOIN farmer_profiles fp ON fp.user_id = u.id
      LEFT JOIN technician_profiles tp ON tp.user_id = u.id
      ${whereSql}
      ORDER BY u.created_at DESC
      LIMIT :limit OFFSET :offset
      `,
      { replacements, type: QueryTypes.SELECT }
    );

    res.status(200).json({
      total: Number(totalRow?.count ?? 0),
      page,
      limit,
      users: rows.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email ?? "",
        phone: u.phone ?? "—",
        role: u.role,
        district: u.district || "—",
        isActive: u.is_active,
        joinedAt: u.created_at,
      })),
    });
  } catch (error) {
    console.error("Admin list users error:", error);
    res.status(500).json({ message: "Failed to load users." });
  }
}

export async function toggleAdminUserActive(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const adminId = req.auth?.sub;
  const userId = getSingleParam(req.params.id);
  const body = req.body as { isActive?: unknown } | undefined;
  const isActive = typeof body?.isActive === "boolean" ? body.isActive : null;

  if (!adminId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }
  if (isActive === null) {
    res.status(400).json({ message: "isActive boolean is required." });
    return;
  }

  const transaction = await sequelize.transaction();
  try {
    const [target] = await sequelize.query<{ id: string; name: string; role: string }>(
      `SELECT id, name, role::text AS role FROM users WHERE id = :userId FOR UPDATE`,
      { replacements: { userId }, type: QueryTypes.SELECT, transaction }
    );

    if (!target) {
      await transaction.rollback();
      res.status(404).json({ message: "User not found." });
      return;
    }
    if (target.role === "ADMIN") {
      await transaction.rollback();
      res.status(403).json({ message: "Cannot deactivate an ADMIN account." });
      return;
    }

    await sequelize.query(
      `UPDATE users SET is_active = :isActive, updated_at = NOW() WHERE id = :userId`,
      { replacements: { isActive, userId }, transaction }
    );

    await sequelize.query(
      `
      INSERT INTO admin_action_logs (id, admin_id, action, entity_type, entity_id, metadata, created_at)
      VALUES (gen_random_uuid(), :adminId, :action, 'USER', :userId, CAST(:metadata AS jsonb), NOW())
      `,
      {
        replacements: {
          adminId,
          action: isActive ? "REACTIVATE_USER" : "DEACTIVATE_USER",
          userId,
          metadata: JSON.stringify({ targetName: target.name }),
        },
        transaction,
      }
    );

    await transaction.commit();
    res.status(200).json({ id: userId, isActive });
  } catch (error) {
    await transaction.rollback();
    console.error("Toggle user active error:", error);
    res.status(500).json({ message: "Failed to update user status." });
  }
}

export async function listAdminBookings(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  try {
    const search = getQueryString(req.query.search).toLowerCase();
    const status = getQueryString(req.query.status).toUpperCase();
    const page = Math.max(1, Number.parseInt(getQueryString(req.query.page) || "1", 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(getQueryString(req.query.limit) || "5", 10) || 5));
    const offset = (page - 1) * limit;

    const whereClauses: string[] = [];
    const replacements: Record<string, unknown> = { limit, offset };

    if (status && status !== "ALL") {
      whereClauses.push("b.status = :status");
      replacements.status = status;
    }
    if (search) {
      whereClauses.push(
        "(LOWER(f.name) LIKE :q OR LOWER(t.name) LIKE :q OR LOWER(COALESCE(c.name, '')) LIKE :q OR b.id::text LIKE :q)"
      );
      replacements.q = `%${search}%`;
    }

    const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(" AND ")}` : "";

    const [totalRow] = await sequelize.query<{ count: string }>(
      `
      SELECT COUNT(*)::text AS count
      FROM bookings b
      JOIN users f ON f.id = b.farmer_id
      JOIN users t ON t.id = b.technician_id
      LEFT JOIN ai_requests ar ON ar.id = b.ai_request_id
      LEFT JOIN crops c ON c.id = ar.crop_id
      ${whereSql}
      `,
      { replacements, type: QueryTypes.SELECT }
    );

    const rows = await sequelize.query<{
      id: string;
      farmer_name: string;
      technician_name: string;
      crop_code: string | null;
      crop_name: string | null;
      scheduled_start_at: Date;
      consultation_fee_snapshot: string;
      status: string;
      farmer_note: string | null;
    }>(
      `
      SELECT
        b.id,
        f.name AS farmer_name,
        t.name AS technician_name,
        c.code AS crop_code,
        c.name AS crop_name,
        b.scheduled_start_at,
        b.consultation_fee_snapshot::text AS consultation_fee_snapshot,
        b.status::text AS status,
        b.farmer_note
      FROM bookings b
      JOIN users f ON f.id = b.farmer_id
      JOIN users t ON t.id = b.technician_id
      LEFT JOIN ai_requests ar ON ar.id = b.ai_request_id
      LEFT JOIN crops c ON c.id = ar.crop_id
      ${whereSql}
      ORDER BY b.created_at DESC
      LIMIT :limit OFFSET :offset
      `,
      { replacements, type: QueryTypes.SELECT }
    );

    res.status(200).json({
      total: Number(totalRow?.count ?? 0),
      page,
      limit,
      bookings: rows.map((b) => ({
        id: b.id,
        farmerName: b.farmer_name,
        technicianName: b.technician_name,
        cropCode: b.crop_code,
        crop: b.crop_name ?? "General",
        scheduledDate: b.scheduled_start_at,
        totalFee: Number(b.consultation_fee_snapshot),
        status: b.status,
        disputeNote: b.status === "DISPUTED" ? b.farmer_note : null,
      })),
    });
  } catch (error) {
    console.error("Admin list bookings error:", error);
    res.status(500).json({ message: "Failed to load bookings." });
  }
}

export async function resolveBookingDispute(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const adminId = req.auth?.sub;
  const bookingId = getSingleParam(req.params.id);
  const body = req.body as { reason?: unknown } | undefined;
  const reason = typeof body?.reason === "string" && body.reason.trim()
    ? body.reason.trim()
    : "Dispute reviewed and resolved by admin.";

  if (!adminId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  const transaction = await sequelize.transaction();
  try {
    const [booking] = await sequelize.query<{ id: string; status: string }>(
      `SELECT id, status::text AS status FROM bookings WHERE id = :bookingId FOR UPDATE`,
      { replacements: { bookingId }, type: QueryTypes.SELECT, transaction }
    );

    if (!booking) {
      await transaction.rollback();
      res.status(404).json({ message: "Booking not found." });
      return;
    }
    if (booking.status !== "DISPUTED") {
      await transaction.rollback();
      res.status(400).json({ message: "Only DISPUTED bookings can be resolved." });
      return;
    }

    await sequelize.query(
      `UPDATE bookings SET status = 'COMPLETED', completed_at = COALESCE(completed_at, NOW()), updated_at = NOW() WHERE id = :bookingId`,
      { replacements: { bookingId }, transaction }
    );

    await sequelize.query(
      `
      INSERT INTO admin_action_logs (id, admin_id, action, entity_type, entity_id, reason, metadata, created_at)
      VALUES (gen_random_uuid(), :adminId, 'RESOLVE_DISPUTE', 'BOOKING', :bookingId, :reason, CAST(:metadata AS jsonb), NOW())
      `,
      {
        replacements: {
          adminId,
          bookingId,
          reason,
          metadata: JSON.stringify({ targetName: `Booking ${bookingId.slice(0, 8)}` }),
        },
        transaction,
      }
    );

    await transaction.commit();
    res.status(200).json({ id: bookingId, status: "COMPLETED" });
  } catch (error) {
    await transaction.rollback();
    console.error("Resolve dispute error:", error);
    res.status(500).json({ message: "Failed to resolve dispute." });
  }
}

export async function listAdminPayments(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  try {
    const search = getQueryString(req.query.search).toLowerCase();
    const status = getQueryString(req.query.status).toUpperCase();
    const page = Math.max(1, Number.parseInt(getQueryString(req.query.page) || "1", 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(getQueryString(req.query.limit) || "5", 10) || 5));
    const offset = (page - 1) * limit;

    const whereClauses: string[] = [];
    const replacements: Record<string, unknown> = { limit, offset };

    if (status && status !== "ALL") {
      if (status === "PENDING") {
        whereClauses.push("p.status IN ('PENDING', 'AWAITING_ADMIN_REVIEW')");
      } else if (status === "CONFIRMED") {
        whereClauses.push("p.status IN ('ADMIN_CONFIRMED', 'SUCCESS')");
      } else if (status === "REJECTED") {
        whereClauses.push("p.status IN ('ADMIN_REJECTED', 'FAILED')");
      } else {
        whereClauses.push("p.status = :status");
        replacements.status = status;
      }
    }
    if (search) {
      whereClauses.push(
        "(LOWER(f.name) LIKE :q OR LOWER(t.name) LIKE :q OR LOWER(p.provider::text) LIKE :q OR LOWER(COALESCE(p.transaction_id, '')) LIKE :q OR p.id::text LIKE :q OR p.booking_id::text LIKE :q)"
      );
      replacements.q = `%${search}%`;
    }

    const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(" AND ")}` : "";

    const [totalRow] = await sequelize.query<{ count: string }>(
      `
      SELECT COUNT(*)::text AS count
      FROM payments p
      JOIN bookings b ON b.id = p.booking_id
      JOIN users f ON f.id = b.farmer_id
      JOIN users t ON t.id = b.technician_id
      ${whereSql}
      `,
      { replacements, type: QueryTypes.SELECT }
    );

    const rows = await sequelize.query<{
      id: string;
      booking_id: string;
      farmer_name: string;
      technician_id: string;
      technician_name: string;
      payment_type: string;
      provider: string;
      amount: string;
      commission_percent_snapshot: number;
      admin_commission_amount: string;
      technician_payout_amount: string;
      transaction_id: string | null;
      idempotency_key: string;
      status: string;
      failure_reason: string | null;
      rejection_reason: string | null;
      has_screenshot: boolean;
      reviewed_at: Date | null;
      created_at: Date;
      payout_method: string | null;
      payout_account_name: string | null;
      payout_account_number: string | null;
      payout_bank_name: string | null;
      has_payout_qr: boolean;
      latest_payout_id: string | null;
      latest_payout_status: string | null;
      latest_payout_method: string | null;
      latest_payout_ref: string | null;
      latest_payout_has_screenshot: boolean | null;
      latest_payout_sent_at: Date | null;
      latest_payout_verified_at: Date | null;
      latest_payout_dispute_reason: string | null;
    }>(
      `
      SELECT
        p.id,
        p.booking_id,
        f.name AS farmer_name,
        b.technician_id,
        t.name AS technician_name,
        p.payment_type::text AS payment_type,
        p.provider::text AS provider,
        p.amount::text AS amount,
        p.commission_percent_snapshot,
        p.admin_commission_amount::text AS admin_commission_amount,
        p.technician_payout_amount::text AS technician_payout_amount,
        p.transaction_id,
        p.idempotency_key,
        p.status::text AS status,
        p.failure_reason,
        p.rejection_reason,
        (p.screenshot_file_data IS NOT NULL OR (p.screenshot_bucket IS NOT NULL AND p.screenshot_key IS NOT NULL)) AS has_screenshot,
        p.reviewed_at,
        p.created_at,
        tp.payout_method::text AS payout_method,
        tp.payout_account_name,
        tp.payout_account_number,
        tp.payout_bank_name,
        (tp.payout_qr_file_data IS NOT NULL OR (tp.payout_qr_storage_bucket IS NOT NULL AND tp.payout_qr_storage_key IS NOT NULL)) AS has_payout_qr,
        lp.id AS latest_payout_id,
        lp.status::text AS latest_payout_status,
        lp.payout_method::text AS latest_payout_method,
        lp.reference_id AS latest_payout_ref,
        (lp.screenshot_file_data IS NOT NULL OR (lp.screenshot_bucket IS NOT NULL AND lp.screenshot_key IS NOT NULL)) AS latest_payout_has_screenshot,
        lp.sent_at AS latest_payout_sent_at,
        lp.tech_verified_at AS latest_payout_verified_at,
        lp.dispute_reason AS latest_payout_dispute_reason
      FROM payments p
      JOIN bookings b ON b.id = p.booking_id
      JOIN users f ON f.id = b.farmer_id
      JOIN users t ON t.id = b.technician_id
      LEFT JOIN technician_profiles tp ON tp.user_id = b.technician_id
      LEFT JOIN LATERAL (
        SELECT *
        FROM payment_payouts pp
        WHERE pp.payment_id = p.id
        ORDER BY pp.created_at DESC
        LIMIT 1
      ) lp ON true
      ${whereSql}
      ORDER BY p.created_at DESC
      LIMIT :limit OFFSET :offset
      `,
      { replacements, type: QueryTypes.SELECT }
    );

    res.status(200).json({
      total: Number(totalRow?.count ?? 0),
      page,
      limit,
      payments: rows.map((p) => ({
        id: p.id,
        bookingId: p.booking_id,
        farmerName: p.farmer_name,
        technicianId: p.technician_id,
        technicianName: p.technician_name,
        paymentType: p.payment_type,
        provider: p.provider,
        amount: Number(p.amount),
        commissionPercent: Number(p.commission_percent_snapshot),
        adminCommissionAmount: Number(p.admin_commission_amount),
        technicianPayoutAmount: Number(p.technician_payout_amount),
        referenceId: p.transaction_id ?? p.idempotency_key,
        transactionId: p.transaction_id,
        status: p.status,
        failureReason: p.rejection_reason ?? p.failure_reason,
        hasScreenshot: Boolean(p.has_screenshot),
        reviewedAt: p.reviewed_at,
        createdAt: p.created_at,
        technicianPayoutAccount: {
          method: p.payout_method,
          accountName: p.payout_account_name,
          accountNumber: p.payout_account_number,
          bankName: p.payout_bank_name,
          hasQr: Boolean(p.has_payout_qr),
        },
        latestPayout: p.latest_payout_id
          ? {
              id: p.latest_payout_id,
              status: p.latest_payout_status,
              payoutMethod: p.latest_payout_method,
              referenceId: p.latest_payout_ref,
              hasScreenshot: Boolean(p.latest_payout_has_screenshot),
              sentAt: p.latest_payout_sent_at,
              techVerifiedAt: p.latest_payout_verified_at,
              disputeReason: p.latest_payout_dispute_reason,
            }
          : null,
      })),
    });
  } catch (error) {
    console.error("Admin list payments error:", error);
    res.status(500).json({ message: "Failed to load payments." });
  }
}

export async function confirmAdminPayment(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const adminId = req.auth?.sub;
  const paymentId = getSingleParam(req.params.id);

  if (!adminId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }
  if (!UUID_REGEX.test(paymentId)) {
    res.status(400).json({ message: "Invalid payment ID." });
    return;
  }

  const transaction = await sequelize.transaction();
  try {
    const [payment] = await sequelize.query<{
      id: string;
      booking_id: string;
      payment_type: string;
      provider: string;
      status: string;
      amount: string;
      admin_commission_amount: string;
      technician_payout_amount: string;
      transaction_id: string | null;
      farmer_id: string;
      technician_id: string;
    }>(
      `
      SELECT p.id, p.booking_id, p.payment_type::text AS payment_type, p.provider::text AS provider,
             p.status::text AS status, p.amount::text AS amount,
             p.admin_commission_amount::text AS admin_commission_amount,
             p.technician_payout_amount::text AS technician_payout_amount,
             p.transaction_id, b.farmer_id, b.technician_id
      FROM payments p
      JOIN bookings b ON b.id = p.booking_id
      WHERE p.id = :paymentId
      FOR UPDATE
      `,
      { replacements: { paymentId }, type: QueryTypes.SELECT, transaction }
    );

    if (!payment) {
      await transaction.rollback();
      res.status(404).json({ message: "Payment not found." });
      return;
    }
    if (payment.status !== "AWAITING_ADMIN_REVIEW" && payment.status !== "PENDING") {
      await transaction.rollback();
      res.status(400).json({ message: "Only payments awaiting review can be confirmed." });
      return;
    }

    await sequelize.query(
      `
      UPDATE payments
      SET status = 'ADMIN_CONFIRMED',
          reviewed_by = :adminId,
          reviewed_at = NOW(),
          verified_at = NOW(),
          rejection_reason = NULL,
          updated_at = NOW()
      WHERE id = :paymentId
      `,
      { replacements: { paymentId, adminId }, transaction }
    );

    await sequelize.query(
      `
      INSERT INTO admin_action_logs (id, admin_id, action, entity_type, entity_id, reason, metadata, created_at)
      VALUES (gen_random_uuid(), :adminId, 'CONFIRM_PAYMENT', 'PAYMENT', :paymentId, 'Confirmed funds arrived in single admin account.', CAST(:metadata AS jsonb), NOW())
      `,
      {
        replacements: {
          adminId,
          paymentId,
          metadata: JSON.stringify({
            targetName: `${payment.provider} Rs ${payment.amount} (${payment.payment_type})`,
            bookingId: payment.booking_id,
            referenceId: payment.transaction_id,
            adminCommissionAmount: Number(payment.admin_commission_amount),
            technicianPayoutAmount: Number(payment.technician_payout_amount),
          }),
        },
        transaction,
      }
    );

    await sequelize.query(
      `
      INSERT INTO notifications (
        id, user_id, type, title, body, channel, status, related_entity_type, related_entity_id, created_at
      )
      VALUES (
        gen_random_uuid(), :farmerId, 'PAYMENT_ADMIN_CONFIRMED',
        :title, :body, 'IN_APP', 'PENDING', 'BOOKING', :bookingId, NOW()
      )
      `,
      {
        replacements: {
          farmerId: payment.farmer_id,
          title: `${payment.payment_type === "ADVANCE" ? "Advance" : "Final"} payment confirmed by admin`,
          body:
            payment.payment_type === "ADVANCE"
              ? `Admin confirmed Rs ${payment.amount}. Transfer to the technician is next; chat unlocks once the technician confirms receipt.`
              : `Admin confirmed your final Rs ${payment.amount} payment. Final payout transfer to the technician is next; consultation chat remains open.`,
          bookingId: payment.booking_id,
        },
        transaction,
      }
    );

    await transaction.commit();
    res.status(200).json({
      id: paymentId,
      status: "ADMIN_CONFIRMED",
      paymentType: payment.payment_type,
      bookingId: payment.booking_id,
      chatLocked: false,
    });
  } catch (error) {
    await transaction.rollback();
    console.error("Confirm admin payment error:", error);
    res.status(500).json({ message: "Failed to confirm payment." });
  }
}

export async function rejectAdminPayment(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const adminId = req.auth?.sub;
  const paymentId = getSingleParam(req.params.id);
  const body = req.body as { reason?: unknown } | undefined;
  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";

  if (!adminId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }
  if (!UUID_REGEX.test(paymentId)) {
    res.status(400).json({ message: "Invalid payment ID." });
    return;
  }
  if (!reason) {
    res.status(400).json({ message: "A rejection reason is required." });
    return;
  }

  const transaction = await sequelize.transaction();
  try {
    const [payment] = await sequelize.query<{
      id: string;
      booking_id: string;
      payment_type: string;
      provider: string;
      status: string;
      amount: string;
      farmer_id: string;
    }>(
      `
      SELECT p.id, p.booking_id, p.payment_type::text AS payment_type, p.provider::text AS provider,
             p.status::text AS status, p.amount::text AS amount, b.farmer_id
      FROM payments p
      JOIN bookings b ON b.id = p.booking_id
      WHERE p.id = :paymentId
      FOR UPDATE
      `,
      { replacements: { paymentId }, type: QueryTypes.SELECT, transaction }
    );

    if (!payment) {
      await transaction.rollback();
      res.status(404).json({ message: "Payment not found." });
      return;
    }
    if (payment.status !== "AWAITING_ADMIN_REVIEW" && payment.status !== "PENDING") {
      await transaction.rollback();
      res.status(400).json({ message: "Only payments awaiting review can be rejected." });
      return;
    }

    await sequelize.query(
      `
      UPDATE payments
      SET status = 'ADMIN_REJECTED',
          reviewed_by = :adminId,
          reviewed_at = NOW(),
          rejection_reason = :reason,
          failure_reason = :reason,
          updated_at = NOW()
      WHERE id = :paymentId
      `,
      { replacements: { paymentId, adminId, reason }, transaction }
    );

    await sequelize.query(
      `
      INSERT INTO admin_action_logs (id, admin_id, action, entity_type, entity_id, reason, metadata, created_at)
      VALUES (gen_random_uuid(), :adminId, 'REJECT_PAYMENT', 'PAYMENT', :paymentId, :reason, CAST(:metadata AS jsonb), NOW())
      `,
      {
        replacements: {
          adminId,
          paymentId,
          reason,
          metadata: JSON.stringify({
            targetName: `${payment.provider} Rs ${payment.amount} (${payment.payment_type})`,
            bookingId: payment.booking_id,
          }),
        },
        transaction,
      }
    );

    await sequelize.query(
      `
      INSERT INTO notifications (
        id, user_id, type, title, body, channel, status, related_entity_type, related_entity_id, created_at
      )
      VALUES (
        gen_random_uuid(), :farmerId, 'PAYMENT_ADMIN_REJECTED',
        'Payment screenshot rejected', :body, 'IN_APP', 'PENDING', 'BOOKING', :bookingId, NOW()
      )
      `,
      {
        replacements: {
          farmerId: payment.farmer_id,
          body: `Your ${payment.payment_type} payment proof (Rs ${payment.amount}) was rejected: ${reason}. Please submit a new screenshot.`,
          bookingId: payment.booking_id,
        },
        transaction,
      }
    );

    await transaction.commit();
    res.status(200).json({ id: paymentId, status: "ADMIN_REJECTED", reason });
  } catch (error) {
    await transaction.rollback();
    console.error("Reject admin payment error:", error);
    res.status(500).json({ message: "Failed to reject payment." });
  }
}

export async function sendAdminPayout(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const adminId = req.auth?.sub;
  const paymentId = getSingleParam(req.params.id);

  if (!adminId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }
  if (!UUID_REGEX.test(paymentId)) {
    res.status(400).json({ message: "Invalid payment ID." });
    return;
  }

  const body = req.body as
    | {
        payoutMethod?: unknown;
        referenceId?: unknown;
        recipientAccountName?: unknown;
        recipientAccountNumber?: unknown;
        recipientBankName?: unknown;
        screenshot?: unknown;
      }
    | undefined;

  const payoutMethod =
    typeof body?.payoutMethod === "string"
      ? body.payoutMethod.trim().toUpperCase()
      : "";
  const referenceId =
    typeof body?.referenceId === "string" && body.referenceId.trim()
      ? body.referenceId.trim().slice(0, 120)
      : null;
  const inputRecipientName =
    typeof body?.recipientAccountName === "string"
      ? body.recipientAccountName.trim().slice(0, 150)
      : "";
  const inputRecipientNumber =
    typeof body?.recipientAccountNumber === "string"
      ? body.recipientAccountNumber.trim().slice(0, 100)
      : "";
  const inputRecipientBank =
    typeof body?.recipientBankName === "string"
      ? body.recipientBankName.trim().slice(0, 150)
      : "";

  if (!VALID_PAYMENT_PROVIDERS.has(payoutMethod)) {
    res.status(400).json({
      message: "Payout method must be ESEWA, KHALTI, QR, or BANK_TRANSFER.",
    });
    return;
  }

  const rawShot =
    typeof body?.screenshot === "object" && body.screenshot !== null
      ? (body.screenshot as { name?: unknown; dataUrl?: unknown })
      : null;
  const validation = validateImageDataUrl(
    typeof rawShot?.dataUrl === "string" ? rawShot.dataUrl : ""
  );
  if (!validation.ok) {
    res.status(400).json({ message: validation.message });
    return;
  }
  const parsedShot = { mimeType: validation.mimeType, buffer: validation.buffer };
  const safeName = sanitizeImageFilename(
    typeof rawShot?.name === "string" ? rawShot.name : "payout-proof.png",
    "payout-proof.png"
  );

  let uploadedPayoutShot: StorageObjectRef | null = null;
  const transaction = await sequelize.transaction();
  try {
    const [payment] = await sequelize.query<{
      id: string;
      booking_id: string;
      payment_type: string;
      status: string;
      technician_payout_amount: string;
      admin_commission_amount: string;
      technician_id: string;
      tech_account_name: string | null;
      tech_account_number: string | null;
      tech_bank_name: string | null;
    }>(
      `
      SELECT p.id, p.booking_id, p.payment_type::text AS payment_type,
             p.status::text AS status,
             p.technician_payout_amount::text AS technician_payout_amount,
             p.admin_commission_amount::text AS admin_commission_amount,
             b.technician_id,
             tp.payout_account_name AS tech_account_name,
             tp.payout_account_number AS tech_account_number,
             tp.payout_bank_name AS tech_bank_name
      FROM payments p
      JOIN bookings b ON b.id = p.booking_id
      LEFT JOIN technician_profiles tp ON tp.user_id = b.technician_id
      WHERE p.id = :paymentId
      FOR UPDATE OF p
      `,
      { replacements: { paymentId }, type: QueryTypes.SELECT, transaction }
    );

    if (!payment) {
      await transaction.rollback();
      res.status(404).json({ message: "Payment not found." });
      return;
    }
    if (payment.status !== "ADMIN_CONFIRMED" && payment.status !== "SUCCESS") {
      await transaction.rollback();
      res.status(400).json({
        message: "Confirm Hop 1 payment receipt before sending payout to the technician.",
      });
      return;
    }

    const [activePayout] = await sequelize.query<{ status: string }>(
      `
      SELECT status::text AS status
      FROM payment_payouts
      WHERE payment_id = :paymentId
        AND status IN ('SENT_AWAITING_TECH_CONFIRM', 'TECH_CONFIRMED')
      LIMIT 1
      `,
      { replacements: { paymentId }, type: QueryTypes.SELECT, transaction }
    );
    if (activePayout) {
      await transaction.rollback();
      res.status(409).json({
        message:
          activePayout.status === "TECH_CONFIRMED"
            ? "Technician has already confirmed receiving this payout."
            : "A payout transfer is already awaiting technician confirmation.",
      });
      return;
    }

    const payoutAmount = Number(payment.technician_payout_amount);
    const recipientAccountName =
      inputRecipientName || payment.tech_account_name || null;
    const recipientAccountNumber =
      inputRecipientNumber || payment.tech_account_number || null;
    const recipientBankName =
      inputRecipientBank || payment.tech_bank_name || null;
    const storageKey = `${paymentId}/${crypto.randomUUID()}_${safeName}`;
    uploadedPayoutShot = await uploadPrivateObject({
      bucket: STORAGE_BUCKETS.PAYOUT_SCREENSHOTS,
      key: storageKey,
      buffer: parsedShot.buffer,
      contentType: parsedShot.mimeType,
    });

    const [inserted] = await sequelize.query<{ id: string }>(
      `
      INSERT INTO payment_payouts (
        id, payment_id, booking_id, technician_id, amount, currency,
        payout_method, reference_id,
        recipient_account_name, recipient_account_number, recipient_bank_name,
        screenshot_bucket, screenshot_key, screenshot_mime_type, screenshot_size_bytes, screenshot_file_data,
        status, sent_by, sent_at, created_at, updated_at
      )
      VALUES (
        gen_random_uuid(), :paymentId, :bookingId, :technicianId, :amount, 'NPR',
        :payoutMethod, :referenceId,
        :recipientAccountName, :recipientAccountNumber, :recipientBankName,
        :screenshotBucket, :storageKey, :mimeType, :sizeBytes, NULL,
        'SENT_AWAITING_TECH_CONFIRM', :adminId, NOW(), NOW(), NOW()
      )
      RETURNING id
      `,
      {
        replacements: {
          paymentId,
          bookingId: payment.booking_id,
          technicianId: payment.technician_id,
          amount: payoutAmount,
          payoutMethod,
          referenceId,
          recipientAccountName,
          recipientAccountNumber,
          recipientBankName,
          screenshotBucket: uploadedPayoutShot.bucket,
          storageKey: uploadedPayoutShot.key,
          mimeType: parsedShot.mimeType,
          sizeBytes: parsedShot.buffer.length,
          adminId,
        },
        type: QueryTypes.SELECT,
        transaction,
      }
    );

    await sequelize.query(
      `
      INSERT INTO admin_action_logs (id, admin_id, action, entity_type, entity_id, reason, metadata, created_at)
      VALUES (gen_random_uuid(), :adminId, 'SEND_PAYOUT', 'PAYOUT', :payoutId, 'Transferred funds to technician with screenshot proof.', CAST(:metadata AS jsonb), NOW())
      `,
      {
        replacements: {
          adminId,
          payoutId: inserted?.id ?? null,
          metadata: JSON.stringify({
            targetName: `Payout Rs ${payoutAmount} (${payment.payment_type})`,
            paymentId,
            bookingId: payment.booking_id,
            payoutMethod,
            recipientAccountName,
            recipientAccountNumber,
            recipientBankName,
            referenceId,
            adminCommissionRetained: Number(payment.admin_commission_amount),
          }),
        },
        transaction,
      }
    );

    await sequelize.query(
      `
      INSERT INTO notifications (
        id, user_id, type, title, body, channel, status, related_entity_type, related_entity_id, created_at
      )
      VALUES (
        gen_random_uuid(), :technicianId, 'PAYOUT_SENT',
        'Payout transferred — please verify', :body, 'IN_APP', 'PENDING', 'PAYOUT', :payoutId, NOW()
      )
      `,
      {
        replacements: {
          technicianId: payment.technician_id,
          body: `Admin sent Rs ${payoutAmount} (${payment.payment_type}) via ${payoutMethod}. Check your account and confirm receipt${payment.payment_type === "ADVANCE" ? " to unlock chat" : ""}.`,
          payoutId: inserted?.id ?? null,
        },
        transaction,
      }
    );

    await transaction.commit();
    res.status(201).json({
      id: inserted?.id,
      paymentId,
      bookingId: payment.booking_id,
      amount: payoutAmount,
      payoutMethod,
      status: "SENT_AWAITING_TECH_CONFIRM",
    });
  } catch (error) {
    await transaction.rollback();
    if (uploadedPayoutShot) {
      await deleteStoredObjectsQuietly([uploadedPayoutShot]);
    }
    handleStorageError(res, error, "Failed to record payout transfer.");
  }
}

export async function verifyQrPayment(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const adminId = req.auth?.sub;
  const paymentId = getSingleParam(req.params.id);

  if (!adminId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  const transaction = await sequelize.transaction();
  try {
    const [payment] = await sequelize.query<{
      id: string;
      booking_id: string;
      payment_type: string;
      provider: string;
      status: string;
      amount: string;
      transaction_id: string | null;
      farmer_id: string;
      technician_id: string;
    }>(
      `
      SELECT p.id, p.booking_id, p.payment_type::text AS payment_type, p.provider::text AS provider,
             p.status::text AS status, p.amount::text AS amount, p.transaction_id,
             b.farmer_id, b.technician_id
      FROM payments p
      JOIN bookings b ON b.id = p.booking_id
      WHERE p.id = :paymentId
      FOR UPDATE
      `,
      { replacements: { paymentId }, type: QueryTypes.SELECT, transaction }
    );

    if (!payment) {
      await transaction.rollback();
      res.status(404).json({ message: "Payment not found." });
      return;
    }
    if (payment.provider !== "QR" || payment.status !== "PENDING") {
      await transaction.rollback();
      res.status(400).json({ message: "Only PENDING QR payments can be manually verified." });
      return;
    }

    await sequelize.query(
      `UPDATE payments SET status = 'SUCCESS', verified_at = NOW(), updated_at = NOW() WHERE id = :paymentId`,
      { replacements: { paymentId }, transaction }
    );

    if (payment.payment_type === "ADVANCE") {
      await sequelize.query(
        `UPDATE bookings SET status = 'CONFIRMED', updated_at = NOW() WHERE id = :bookingId AND status = 'ACCEPTED_AWAITING_ADVANCE'`,
        { replacements: { bookingId: payment.booking_id }, transaction }
      );
      await sequelize.query(
        `
        INSERT INTO chat_rooms (id, booking_id, created_at)
        VALUES (gen_random_uuid(), :bookingId, NOW())
        ON CONFLICT (booking_id) DO NOTHING
        `,
        { replacements: { bookingId: payment.booking_id }, transaction }
      );
    }

    await sequelize.query(
      `
      INSERT INTO admin_action_logs (id, admin_id, action, entity_type, entity_id, reason, metadata, created_at)
      VALUES (gen_random_uuid(), :adminId, 'VERIFY_QR_PAYMENT', 'PAYMENT', :paymentId, 'Confirmed funds received in account.', CAST(:metadata AS jsonb), NOW())
      `,
      {
        replacements: {
          adminId,
          paymentId,
          metadata: JSON.stringify({
            targetName: `QR Rs ${payment.amount} (${payment.payment_type})`,
            bookingId: payment.booking_id,
            referenceId: payment.transaction_id,
          }),
        },
        transaction,
      }
    );

    await transaction.commit();
    res.status(200).json({
      id: paymentId,
      status: "SUCCESS",
      paymentType: payment.payment_type,
      bookingId: payment.booking_id,
    });
  } catch (error) {
    await transaction.rollback();
    console.error("Verify QR payment error:", error);
    res.status(500).json({ message: "Failed to verify QR payment." });
  }
}
