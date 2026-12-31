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

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function paramStr(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/* ---------- Farmer Hop 1: Submit Payment Screenshot to Single Admin Account ---------- */

export async function submitBookingPaymentProof(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const farmerId = req.auth?.sub;
  const bookingId = paramStr(req.params.id);

  if (!farmerId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }
  if (!UUID_REGEX.test(bookingId)) {
    res.status(400).json({ message: "Invalid booking ID." });
    return;
  }

  const body = req.body as
    | {
        paymentType?: unknown;
        provider?: unknown;
        referenceId?: unknown;
        idempotencyKey?: unknown;
        screenshot?: unknown;
      }
    | undefined;

  const paymentType = body?.paymentType === "FINAL" ? "FINAL" : "ADVANCE";
  const provider =
    typeof body?.provider === "string"
      ? body.provider.trim().toUpperCase()
      : "";
  const referenceId =
    typeof body?.referenceId === "string" && body.referenceId.trim()
      ? body.referenceId.trim().slice(0, 120)
      : null;
  const idempotencyKey =
    typeof body?.idempotencyKey === "string" && body.idempotencyKey.trim()
      ? body.idempotencyKey.trim().slice(0, 160)
      : `${paymentType.toLowerCase()}_${bookingId}_${crypto.randomUUID()}`;

  if (!VALID_PAYMENT_PROVIDERS.has(provider)) {
    res.status(400).json({
      message: "Payment method must be ESEWA, KHALTI, QR, or BANK_TRANSFER.",
    });
    return;
  }

  const rawScreenshot =
    typeof body?.screenshot === "object" && body.screenshot !== null
      ? (body.screenshot as { name?: unknown; dataUrl?: unknown })
      : null;
  const dataUrl =
    typeof rawScreenshot?.dataUrl === "string" ? rawScreenshot.dataUrl : "";
  const validation = validateImageDataUrl(dataUrl);
  if (!validation.ok) {
    res.status(400).json({ message: validation.message });
    return;
  }
  const parsedShot = { mimeType: validation.mimeType, buffer: validation.buffer };
  const safeName = sanitizeImageFilename(
    typeof rawScreenshot?.name === "string"
      ? rawScreenshot.name
      : `${paymentType.toLowerCase()}-proof.png`,
    "payment-proof.png"
  );

  let uploadedObject: StorageObjectRef | null = null;
  const transaction = await sequelize.transaction();
  try {
    // Idempotency guard: if key already exists for this booking, return existing record
    const [existingByKey] = await sequelize.query<{
      id: string;
      status: string;
      payment_type: string;
      amount: string;
      booking_id: string;
    }>(
      `
      SELECT id, status::text AS status, payment_type::text AS payment_type,
             amount::text AS amount, booking_id
      FROM payments
      WHERE idempotency_key = :idempotencyKey
      LIMIT 1
      `,
      { replacements: { idempotencyKey }, type: QueryTypes.SELECT, transaction }
    );
    if (existingByKey) {
      await transaction.commit();
      res.status(200).json({
        id: existingByKey.id,
        bookingId: existingByKey.booking_id,
        paymentType: existingByKey.payment_type,
        amount: Number(existingByKey.amount),
        status: existingByKey.status,
        idempotentReplay: true,
      });
      return;
    }

    const [booking] = await sequelize.query<{
      id: string;
      farmer_id: string;
      technician_id: string;
      status: string;
      advance_amount: string;
      final_amount: string;
    }>(
      `
      SELECT id, farmer_id, technician_id, status::text AS status,
             advance_amount::text AS advance_amount, final_amount::text AS final_amount
      FROM bookings
      WHERE id = :bookingId
      FOR UPDATE
      `,
      { replacements: { bookingId }, type: QueryTypes.SELECT, transaction }
    );

    if (!booking || booking.farmer_id !== farmerId) {
      await transaction.rollback();
      res.status(404).json({ message: "Booking not found." });
      return;
    }

    if (paymentType === "ADVANCE" && booking.status !== "ACCEPTED_AWAITING_ADVANCE") {
      await transaction.rollback();
      res.status(400).json({
        message: "Advance payment can only be submitted after the technician accepts the booking.",
      });
      return;
    }
    if (paymentType === "FINAL" && booking.status !== "COMPLETED") {
      await transaction.rollback();
      res.status(400).json({
        message: "Final payment can only be submitted after the consultation is marked completed.",
      });
      return;
    }

    // Reject duplicate active/confirmed submission for the same installment
    const [activeExisting] = await sequelize.query<{ status: string }>(
      `
      SELECT status::text AS status
      FROM payments
      WHERE booking_id = :bookingId
        AND payment_type = :paymentType
        AND status IN ('AWAITING_ADMIN_REVIEW', 'ADMIN_CONFIRMED', 'SUCCESS')
      LIMIT 1
      `,
      { replacements: { bookingId, paymentType }, type: QueryTypes.SELECT, transaction }
    );
    if (activeExisting) {
      await transaction.rollback();
      res.status(409).json({
        message:
          activeExisting.status === "AWAITING_ADMIN_REVIEW"
            ? `A ${paymentType.toLowerCase()} payment screenshot is already awaiting admin review.`
            : `The ${paymentType.toLowerCase()} payment has already been confirmed by admin.`,
      });
      return;
    }

    const amount =
      paymentType === "ADVANCE"
        ? Number(booking.advance_amount)
        : Number(booking.final_amount);

    let commissionPct = 0;
    if (paymentType === "FINAL") {
      const [settingsRow] = await sequelize.query<{
        final_commission_percent: number;
      }>(
        `SELECT final_commission_percent FROM platform_payment_settings WHERE id = 1 LIMIT 1`,
        { type: QueryTypes.SELECT, transaction }
      );
      commissionPct = settingsRow ? Number(settingsRow.final_commission_percent) : 20;
    }
    const adminCommissionAmount = Math.round((amount * commissionPct) / 100);
    const technicianPayoutAmount = amount - adminCommissionAmount;

    const storageKey = `${bookingId}/${paymentType.toLowerCase()}/${crypto.randomUUID()}_${safeName}`;
    uploadedObject = await uploadPrivateObject({
      bucket: STORAGE_BUCKETS.PAYMENT_SCREENSHOTS,
      key: storageKey,
      buffer: parsedShot.buffer,
      contentType: parsedShot.mimeType,
    });

    const [inserted] = await sequelize.query<{ id: string }>(
      `
      INSERT INTO payments (
        id, booking_id, payment_type, provider, amount, currency,
        commission_percent_snapshot, admin_commission_amount, technician_payout_amount,
        transaction_id, idempotency_key, status,
        screenshot_bucket, screenshot_key, screenshot_mime_type, screenshot_size_bytes, screenshot_file_data,
        created_at, updated_at
      )
      VALUES (
        gen_random_uuid(), :bookingId, :paymentType, :provider, :amount, 'NPR',
        :commissionPct, :adminCommissionAmount, :technicianPayoutAmount,
        :txId, :idempotencyKey, 'AWAITING_ADMIN_REVIEW',
        :screenshotBucket, :storageKey, :mimeType, :sizeBytes, NULL,
        NOW(), NOW()
      )
      RETURNING id
      `,
      {
        replacements: {
          bookingId,
          paymentType,
          provider,
          amount,
          commissionPct,
          adminCommissionAmount,
          technicianPayoutAmount,
          txId: referenceId,
          idempotencyKey,
          screenshotBucket: uploadedObject.bucket,
          storageKey: uploadedObject.key,
          mimeType: parsedShot.mimeType,
          sizeBytes: parsedShot.buffer.length,
        },
        type: QueryTypes.SELECT,
        transaction,
      }
    );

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
          gen_random_uuid(), :adminId, 'PAYMENT_PROOF_SUBMITTED',
          :title, :body, 'IN_APP', 'PENDING', 'PAYMENT', :paymentId, NOW()
        )
        `,
        {
          replacements: {
            adminId: admin.id,
            title: `${paymentType === "ADVANCE" ? "Advance" : "Final"} payment proof submitted`,
            body: `A farmer submitted a ${provider} screenshot for Rs ${amount} (Booking ${bookingId.slice(0, 8)}).`,
            paymentId: inserted?.id ?? null,
          },
          transaction,
        }
      );
    }

    await transaction.commit();
    res.status(201).json({
      id: inserted?.id,
      bookingId,
      paymentType,
      provider,
      amount,
      commissionPercentSnapshot: commissionPct,
      adminCommissionAmount,
      technicianPayoutAmount,
      status: "AWAITING_ADMIN_REVIEW",
    });
  } catch (error: unknown) {
    await transaction.rollback();
    if (uploadedObject) {
      await deleteStoredObjectsQuietly([uploadedObject]);
    }
    const pgErr = error as { original?: { constraint?: string } };
    if (pgErr?.original?.constraint === "payments_txn_uq") {
      res.status(409).json({
        message: "This transaction reference code has already been submitted for this provider.",
      });
      return;
    }
    handleStorageError(res, error, "Failed to submit payment screenshot.");
  }
}

/* ---------- Private Screenshot Streaming ---------- */

export async function getPaymentScreenshotFile(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const userId = req.auth?.sub;
  const role = req.auth?.role;
  const paymentId = paramStr(req.params.id);

  if (!userId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }
  if (!UUID_REGEX.test(paymentId)) {
    res.status(400).json({ message: "Invalid payment ID." });
    return;
  }

  try {
    const [row] = await sequelize.query<{
      farmer_id: string;
      technician_id: string;
      screenshot_bucket: string | null;
      screenshot_key: string | null;
      screenshot_mime_type: string | null;
      screenshot_file_data: Buffer | null;
    }>(
      `
      SELECT b.farmer_id, b.technician_id,
             p.screenshot_bucket, p.screenshot_key, p.screenshot_mime_type, p.screenshot_file_data
      FROM payments p
      JOIN bookings b ON b.id = p.booking_id
      WHERE p.id = :paymentId
      LIMIT 1
      `,
      { replacements: { paymentId }, type: QueryTypes.SELECT }
    );

    if (!row) {
      res.status(404).json({ message: "Payment not found." });
      return;
    }
    if (role !== "ADMIN" && row.farmer_id !== userId && row.technician_id !== userId) {
      res.status(403).json({ message: "Forbidden: not authorized to view this screenshot." });
      return;
    }
    const bytes = await resolveStoredObjectBytes({
      legacyBytes: row.screenshot_file_data,
      bucket: row.screenshot_bucket,
      key: row.screenshot_key,
    });
    if (!bytes) {
      res.status(404).json({ message: "No screenshot attached to this payment." });
      return;
    }

    streamPrivateImage(
      res,
      bytes,
      row.screenshot_mime_type,
      row.screenshot_key,
      "payment-proof.png"
    );
  } catch (error) {
    console.error("Get payment screenshot error:", error);
    res.status(500).json({ message: "Failed to load payment screenshot." });
  }
}

export async function getPayoutScreenshotFile(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const userId = req.auth?.sub;
  const role = req.auth?.role;
  const payoutId = paramStr(req.params.id);

  if (!userId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }
  if (!UUID_REGEX.test(payoutId)) {
    res.status(400).json({ message: "Invalid payout ID." });
    return;
  }

  try {
    const [row] = await sequelize.query<{
      farmer_id: string;
      technician_id: string;
      screenshot_bucket: string | null;
      screenshot_key: string | null;
      screenshot_mime_type: string | null;
      screenshot_file_data: Buffer | null;
    }>(
      `
      SELECT b.farmer_id, pp.technician_id,
             pp.screenshot_bucket, pp.screenshot_key, pp.screenshot_mime_type, pp.screenshot_file_data
      FROM payment_payouts pp
      JOIN bookings b ON b.id = pp.booking_id
      WHERE pp.id = :payoutId
      LIMIT 1
      `,
      { replacements: { payoutId }, type: QueryTypes.SELECT }
    );

    if (!row) {
      res.status(404).json({ message: "Payout not found." });
      return;
    }
    if (role !== "ADMIN" && row.farmer_id !== userId && row.technician_id !== userId) {
      res.status(403).json({ message: "Forbidden: not authorized to view this screenshot." });
      return;
    }
    const bytes = await resolveStoredObjectBytes({
      legacyBytes: row.screenshot_file_data,
      bucket: row.screenshot_bucket,
      key: row.screenshot_key,
    });
    if (!bytes) {
      res.status(404).json({ message: "No screenshot attached to this payout." });
      return;
    }

    streamPrivateImage(
      res,
      bytes,
      row.screenshot_mime_type,
      row.screenshot_key,
      "payout-proof.png"
    );
  } catch (error) {
    console.error("Get payout screenshot error:", error);
    res.status(500).json({ message: "Failed to load payout screenshot." });
  }
}

/* ---------- Technician Hop 2: View, Confirm, or Dispute Incoming Payouts ---------- */

export async function listTechnicianPayouts(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const techId = req.auth?.sub;
  if (!techId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  try {
    const rows = await sequelize.query<{
      id: string;
      payment_id: string;
      booking_id: string;
      farmer_name: string;
      payment_type: string;
      gross_amount: string;
      commission_percent_snapshot: number;
      admin_commission_amount: string;
      amount: string;
      payout_method: string;
      reference_id: string | null;
      status: string;
      has_screenshot: boolean;
      payment_has_screenshot: boolean;
      recipient_account_name: string | null;
      recipient_account_number: string | null;
      recipient_bank_name: string | null;
      sent_at: Date;
      tech_verified_at: Date | null;
      dispute_reason: string | null;
    }>(
      `
      SELECT
        pp.id,
        pp.payment_id,
        pp.booking_id,
        f.name AS farmer_name,
        p.payment_type::text AS payment_type,
        p.amount::text AS gross_amount,
        p.commission_percent_snapshot,
        p.admin_commission_amount::text AS admin_commission_amount,
        pp.amount::text AS amount,
        pp.payout_method::text AS payout_method,
        pp.reference_id,
        pp.status::text AS status,
        (pp.screenshot_file_data IS NOT NULL OR (pp.screenshot_bucket IS NOT NULL AND pp.screenshot_key IS NOT NULL)) AS has_screenshot,
        (p.screenshot_file_data IS NOT NULL OR (p.screenshot_bucket IS NOT NULL AND p.screenshot_key IS NOT NULL)) AS payment_has_screenshot,
        pp.recipient_account_name,
        pp.recipient_account_number,
        pp.recipient_bank_name,
        pp.sent_at,
        pp.tech_verified_at,
        pp.dispute_reason
      FROM payment_payouts pp
      JOIN payments p ON p.id = pp.payment_id
      JOIN bookings b ON b.id = pp.booking_id
      JOIN users f ON f.id = b.farmer_id
      WHERE pp.technician_id = :techId
      ORDER BY pp.created_at DESC
      `,
      { replacements: { techId }, type: QueryTypes.SELECT }
    );

    const pendingTransfers = await sequelize.query<{
      payment_id: string;
      booking_id: string;
      farmer_name: string;
      payment_type: string;
      gross_amount: string;
      commission_percent_snapshot: number;
      admin_commission_amount: string;
      technician_payout_amount: string;
      provider: string;
      has_screenshot: boolean;
      reviewed_at: Date | null;
    }>(
      `
      SELECT
        p.id AS payment_id,
        p.booking_id,
        f.name AS farmer_name,
        p.payment_type::text AS payment_type,
        p.amount::text AS gross_amount,
        p.commission_percent_snapshot,
        p.admin_commission_amount::text AS admin_commission_amount,
        p.technician_payout_amount::text AS technician_payout_amount,
        p.provider::text AS provider,
        (p.screenshot_file_data IS NOT NULL OR (p.screenshot_bucket IS NOT NULL AND p.screenshot_key IS NOT NULL)) AS has_screenshot,
        p.reviewed_at
      FROM payments p
      JOIN bookings b ON b.id = p.booking_id
      JOIN users f ON f.id = b.farmer_id
      WHERE b.technician_id = :techId
        AND p.status = 'ADMIN_CONFIRMED'
        AND NOT EXISTS (
          SELECT 1 FROM payment_payouts pp
          WHERE pp.payment_id = p.id
            AND pp.status IN ('SENT_AWAITING_TECH_CONFIRM', 'TECH_CONFIRMED')
        )
      ORDER BY p.reviewed_at DESC NULLS LAST, p.created_at DESC
      `,
      { replacements: { techId }, type: QueryTypes.SELECT }
    );

    const confirmedNetEarnings = rows
      .filter((r) => r.status === "TECH_CONFIRMED")
      .reduce((sum, r) => sum + Number(r.amount), 0);

    res.status(200).json({
      confirmedNetEarnings,
      pendingCount: rows.filter((r) => r.status === "SENT_AWAITING_TECH_CONFIRM").length,
      incomingConfirmedPayments: pendingTransfers.map((t) => ({
        paymentId: t.payment_id,
        bookingId: t.booking_id,
        farmerName: t.farmer_name,
        paymentType: t.payment_type,
        grossAmount: Number(t.gross_amount),
        commissionPercent: Number(t.commission_percent_snapshot),
        adminCommissionAmount: Number(t.admin_commission_amount),
        technicianPayoutAmount: Number(t.technician_payout_amount),
        provider: t.provider,
        hasScreenshot: Boolean(t.has_screenshot),
        reviewedAt: t.reviewed_at,
      })),
      payouts: rows.map((r) => ({
        id: r.id,
        paymentId: r.payment_id,
        bookingId: r.booking_id,
        farmerName: r.farmer_name,
        paymentType: r.payment_type,
        grossAmount: Number(r.gross_amount),
        commissionPercent: Number(r.commission_percent_snapshot),
        adminCommissionAmount: Number(r.admin_commission_amount),
        amount: Number(r.amount),
        payoutMethod: r.payout_method,
        referenceId: r.reference_id,
        recipientAccountName: r.recipient_account_name,
        recipientAccountNumber: r.recipient_account_number,
        recipientBankName: r.recipient_bank_name,
        status: r.status,
        hasScreenshot: Boolean(r.has_screenshot),
        paymentHasScreenshot: Boolean(r.payment_has_screenshot),
        sentAt: r.sent_at,
        techVerifiedAt: r.tech_verified_at,
        disputeReason: r.dispute_reason,
      })),
    });
  } catch (error) {
    console.error("List technician payouts error:", error);
    res.status(500).json({ message: "Failed to load payouts." });
  }
}

export async function confirmTechnicianPayout(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const techId = req.auth?.sub;
  const payoutId = paramStr(req.params.id);

  if (!techId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }
  if (!UUID_REGEX.test(payoutId)) {
    res.status(400).json({ message: "Invalid payout ID." });
    return;
  }

  const transaction = await sequelize.transaction();
  try {
    const [payout] = await sequelize.query<{
      id: string;
      payment_id: string;
      booking_id: string;
      technician_id: string;
      farmer_id: string;
      payment_type: string;
      booking_status: string;
      amount: string;
      status: string;
      sent_by: string;
    }>(
      `
      SELECT pp.id, pp.payment_id, pp.booking_id, pp.technician_id,
             b.farmer_id, p.payment_type::text AS payment_type,
             b.status::text AS booking_status, pp.amount::text AS amount,
             pp.status::text AS status, pp.sent_by
      FROM payment_payouts pp
      JOIN payments p ON p.id = pp.payment_id
      JOIN bookings b ON b.id = pp.booking_id
      WHERE pp.id = :payoutId
      FOR UPDATE
      `,
      { replacements: { payoutId }, type: QueryTypes.SELECT, transaction }
    );

    if (!payout || payout.technician_id !== techId) {
      await transaction.rollback();
      res.status(404).json({ message: "Payout not found." });
      return;
    }
    if (payout.status !== "SENT_AWAITING_TECH_CONFIRM") {
      await transaction.rollback();
      res.status(400).json({ message: "Only payouts awaiting confirmation can be confirmed." });
      return;
    }

    await sequelize.query(
      `
      UPDATE payment_payouts
      SET status = 'TECH_CONFIRMED', tech_verified_at = NOW(), updated_at = NOW()
      WHERE id = :payoutId
      `,
      { replacements: { payoutId }, transaction }
    );

    let chatUnlocked = false;
    if (payout.payment_type === "ADVANCE") {
      await sequelize.query(
        `
        UPDATE bookings
        SET status = 'CONFIRMED', updated_at = NOW()
        WHERE id = :bookingId AND status = 'ACCEPTED_AWAITING_ADVANCE'
        `,
        { replacements: { bookingId: payout.booking_id }, transaction }
      );
      await sequelize.query(
        `
        INSERT INTO chat_rooms (id, booking_id, created_at)
        VALUES (gen_random_uuid(), :bookingId, NOW())
        ON CONFLICT (booking_id) DO NOTHING
        `,
        { replacements: { bookingId: payout.booking_id }, transaction }
      );
      chatUnlocked = true;

      await sequelize.query(
        `
        INSERT INTO notifications (
          id, user_id, type, title, body, channel, status, related_entity_type, related_entity_id, created_at
        )
        VALUES (
          gen_random_uuid(), :farmerId, 'CHAT_UNLOCKED',
          'Chat unlocked!', :body, 'IN_APP', 'PENDING', 'BOOKING', :bookingId, NOW()
        )
        `,
        {
          replacements: {
            farmerId: payout.farmer_id,
            body: `Your technician confirmed receipt of the 20% advance. Consultation chat is now open.`,
            bookingId: payout.booking_id,
          },
          transaction,
        }
      );
    } else {
      await sequelize.query(
        `
        INSERT INTO notifications (
          id, user_id, type, title, body, channel, status, related_entity_type, related_entity_id, created_at
        )
        VALUES (
          gen_random_uuid(), :farmerId, 'FINAL_PAYOUT_CONFIRMED',
          'Final settlement completed', :body, 'IN_APP', 'PENDING', 'BOOKING', :bookingId, NOW()
        )
        `,
        {
          replacements: {
            farmerId: payout.farmer_id,
            body: `Final payment settlement for booking ${payout.booking_id.slice(0, 8)} is complete.`,
            bookingId: payout.booking_id,
          },
          transaction,
        }
      );
    }

    await sequelize.query(
      `
      INSERT INTO notifications (
        id, user_id, type, title, body, channel, status, related_entity_type, related_entity_id, created_at
      )
      VALUES (
        gen_random_uuid(), :adminId, 'PAYOUT_TECH_CONFIRMED',
        'Technician confirmed payout', :body, 'IN_APP', 'PENDING', 'PAYOUT', :payoutId, NOW()
      )
      `,
      {
        replacements: {
          adminId: payout.sent_by,
          body: `Technician confirmed receiving Rs ${payout.amount} (${payout.payment_type}) for booking ${payout.booking_id.slice(0, 8)}.`,
          payoutId,
        },
        transaction,
      }
    );

    await transaction.commit();
    res.status(200).json({
      id: payoutId,
      status: "TECH_CONFIRMED",
      paymentType: payout.payment_type,
      bookingId: payout.booking_id,
      chatUnlocked,
    });
  } catch (error) {
    await transaction.rollback();
    console.error("Confirm technician payout error:", error);
    res.status(500).json({ message: "Failed to confirm payout receipt." });
  }
}

export async function disputeTechnicianPayout(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const techId = req.auth?.sub;
  const payoutId = paramStr(req.params.id);
  const body = req.body as { reason?: unknown } | undefined;
  const reason = typeof body?.reason === "string" ? body.reason.trim() : "";

  if (!techId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }
  if (!UUID_REGEX.test(payoutId)) {
    res.status(400).json({ message: "Invalid payout ID." });
    return;
  }
  if (!reason) {
    res.status(400).json({ message: "Please explain why this payout could not be verified." });
    return;
  }

  const transaction = await sequelize.transaction();
  try {
    const [payout] = await sequelize.query<{
      id: string;
      booking_id: string;
      technician_id: string;
      amount: string;
      status: string;
      payment_type: string;
    }>(
      `
      SELECT pp.id, pp.booking_id, pp.technician_id, pp.amount::text AS amount,
             pp.status::text AS status, p.payment_type::text AS payment_type
      FROM payment_payouts pp
      JOIN payments p ON p.id = pp.payment_id
      WHERE pp.id = :payoutId
      FOR UPDATE
      `,
      { replacements: { payoutId }, type: QueryTypes.SELECT, transaction }
    );

    if (!payout || payout.technician_id !== techId) {
      await transaction.rollback();
      res.status(404).json({ message: "Payout not found." });
      return;
    }
    if (payout.status !== "SENT_AWAITING_TECH_CONFIRM") {
      await transaction.rollback();
      res.status(400).json({ message: "Only payouts awaiting confirmation can be disputed." });
      return;
    }

    await sequelize.query(
      `
      UPDATE payment_payouts
      SET status = 'TECH_DISPUTED', dispute_reason = :reason, updated_at = NOW()
      WHERE id = :payoutId
      `,
      { replacements: { payoutId, reason }, transaction }
    );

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
          gen_random_uuid(), :adminId, 'PAYOUT_DISPUTED',
          'Technician disputed payout', :body, 'IN_APP', 'PENDING', 'PAYOUT', :payoutId, NOW()
        )
        `,
        {
          replacements: {
            adminId: admin.id,
            body: `Technician could not verify Rs ${payout.amount} (${payout.payment_type}) for booking ${payout.booking_id.slice(0, 8)}: ${reason}`,
            payoutId,
          },
          transaction,
        }
      );
    }

    await transaction.commit();
    res.status(200).json({ id: payoutId, status: "TECH_DISPUTED", reason });
  } catch (error) {
    await transaction.rollback();
    console.error("Dispute technician payout error:", error);
    res.status(500).json({ message: "Failed to dispute payout." });
  }
}
