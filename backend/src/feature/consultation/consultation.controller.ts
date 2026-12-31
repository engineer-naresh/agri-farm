import crypto from "node:crypto";
import type { Response } from "express";
import { QueryTypes } from "sequelize";
import { sequelize } from "../../config/index.js";
import type { AuthenticatedRequest } from "../../shared/auth.middleware.js";
import {
  STORAGE_BUCKETS,
  type StorageObjectRef,
  deleteStoredObjectsQuietly,
  handleStorageError,
  resolveStoredObjectBytes,
  uploadPrivateObject,
} from "../../shared/object-storage.js";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_BOOKING_IMAGES = 5;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const ALLOWED_CHAT_IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png"]);

function hasValidImageSignature(mimeType: string, buffer: Buffer): boolean {
  if (mimeType === "image/png") {
    return (
      buffer.length >= 8 &&
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (mimeType === "image/jpeg") {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }
  return false;
}

function parseImageDataUrl(
  dataUrl: string
): { mimeType: string; buffer: Buffer } | null {
  const match = /^data:(image\/(?:jpeg|png));base64,(.+)$/.exec(dataUrl);
  if (!match || !match[1] || !match[2]) return null;
  const buffer = Buffer.from(match[2], "base64");
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) return null;
  if (!hasValidImageSignature(match[1], buffer)) return null;
  return { mimeType: match[1], buffer };
}

function paramStr(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function queryStr(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/* ---------- Public / Farmer: Approved Technician Discovery ---------- */

export async function listApprovedTechnicians(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  try {
    const specialization = queryStr(req.query.specialization);
    const district = queryStr(req.query.district);

    const clauses: string[] = [
      "tp.verification_status = 'APPROVED'",
      "u.is_active = true",
    ];
    const replacements: Record<string, unknown> = {};

    if (specialization && specialization !== "ALL") {
      clauses.push("tp.specialization = :specialization");
      replacements.specialization = specialization;
    }
    if (district && district !== "ALL") {
      clauses.push("tp.district = :district");
      replacements.district = district;
    }

    const rows = await sequelize.query<{
      user_id: string;
      name: string;
      specialization: string;
      experience_years: number;
      consultation_fee: string;
      province: string | null;
      district: string | null;
      availability_status: string;
      avg_rating: string | null;
      review_count: string;
    }>(
      `
      SELECT
        tp.user_id,
        u.name,
        tp.specialization,
        tp.experience_years,
        tp.consultation_fee::text AS consultation_fee,
        tp.province,
        tp.district,
        tp.availability_status::text AS availability_status,
        (SELECT ROUND(AVG(r.rating)::numeric, 1)::text FROM reviews r WHERE r.technician_id = tp.user_id) AS avg_rating,
        (SELECT COUNT(*)::text FROM reviews r WHERE r.technician_id = tp.user_id) AS review_count
      FROM technician_profiles tp
      JOIN users u ON u.id = tp.user_id
      WHERE ${clauses.join(" AND ")}
      ORDER BY u.name ASC
      `,
      { replacements, type: QueryTypes.SELECT }
    );

    const availabilityRows = await sequelize.query<{
      technician_id: string;
      day_of_week: number;
      start_time: string;
      end_time: string;
    }>(
      `
      SELECT technician_id, day_of_week, start_time::text AS start_time, end_time::text AS end_time
      FROM technician_availability
      ORDER BY day_of_week ASC, start_time ASC
      `,
      { type: QueryTypes.SELECT }
    );

    const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const slotsByTech = new Map<string, string[]>();
    for (const a of availabilityRows) {
      const label = `${DAY_SHORT[a.day_of_week] ?? "Day"} ${a.start_time.slice(0, 5)} - ${a.end_time.slice(0, 5)}`;
      const existing = slotsByTech.get(a.technician_id) ?? [];
      existing.push(label);
      slotsByTech.set(a.technician_id, existing);
    }

    res.status(200).json({
      technicians: rows.map((r) => ({
        id: r.user_id,
        name: r.name,
        specialization: r.specialization,
        experienceYears: r.experience_years,
        consultationFee: Number(r.consultation_fee),
        province: r.province ?? "",
        district: r.district ?? "",
        availabilityStatus: r.availability_status,
        rating: r.avg_rating ? Number(r.avg_rating) : 0,
        reviewCount: Number(r.review_count ?? 0),
        availableSlots: slotsByTech.get(r.user_id) ?? [],
      })),
    });
  } catch (error) {
    console.error("List approved technicians error:", error);
    res.status(500).json({ message: "Failed to load technicians." });
  }
}

/* ---------- Bookings ---------- */

export async function createBooking(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const farmerId = req.auth?.sub;
  if (!farmerId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  const body = req.body as
    | {
        technicianId?: unknown;
        scheduledDate?: unknown;
        scheduledSlot?: unknown;
        farmerNote?: unknown;
        aiRequestId?: unknown;
        images?: unknown;
      }
    | undefined;

  const technicianId = typeof body?.technicianId === "string" ? body.technicianId : "";
  const scheduledDate = typeof body?.scheduledDate === "string" ? body.scheduledDate.trim() : "";
  const scheduledSlot = typeof body?.scheduledSlot === "string" ? body.scheduledSlot.trim() : "";
  const farmerNote = typeof body?.farmerNote === "string" ? body.farmerNote.trim() : "";
  const rawAiRequestId =
    typeof body?.aiRequestId === "string" ? body.aiRequestId.trim() : "";
  const rawImages = Array.isArray(body?.images) ? body.images : [];

  if (!technicianId || !scheduledDate) {
    res.status(400).json({ message: "Technician and scheduled date are required." });
    return;
  }
  if (rawAiRequestId && !UUID_REGEX.test(rawAiRequestId)) {
    res.status(400).json({ message: "Invalid linked diagnosis ID." });
    return;
  }
  if (rawImages.length > MAX_BOOKING_IMAGES) {
    res.status(400).json({ message: `Maximum ${MAX_BOOKING_IMAGES} photos can be attached.` });
    return;
  }

  const uploadedImages: Array<{
    name: string;
    mimeType: string;
    buffer: Buffer;
  }> = [];
  for (const item of rawImages) {
    if (typeof item !== "object" || item === null) continue;
    const img = item as Record<string, unknown>;
    const name = typeof img.name === "string" ? img.name.trim() : "photo.jpg";
    const dataUrl = typeof img.dataUrl === "string" ? img.dataUrl : "";
    const parsed = parseImageDataUrl(dataUrl);
    if (!parsed) {
      res.status(400).json({
        message: `${name}: only valid PNG or JPEG images up to 10 MB are allowed.`,
      });
      return;
    }
    uploadedImages.push({ name, mimeType: parsed.mimeType, buffer: parsed.buffer });
  }

  const timeMatch = /\b(\d{1,2}):(\d{2})\b/.exec(scheduledSlot);
  const hh = timeMatch
    ? String(Math.min(23, Math.max(0, Number(timeMatch[1])))).padStart(2, "0")
    : "09";
  const mm = timeMatch
    ? String(Math.min(59, Math.max(0, Number(timeMatch[2])))).padStart(2, "0")
    : "00";
  const startAt = new Date(`${scheduledDate}T${hh}:${mm}:00.000Z`);
  if (Number.isNaN(startAt.getTime())) {
    res.status(400).json({ message: "Invalid scheduled date." });
    return;
  }
  const endAt = new Date(startAt.getTime() + 30 * 60 * 1000);

  const uploadedObjects: StorageObjectRef[] = [];
  const transaction = await sequelize.transaction();
  try {
    const [tech] = await sequelize.query<{
      user_id: string;
      consultation_fee: string;
      verification_status: string;
    }>(
      `
      SELECT user_id, consultation_fee::text AS consultation_fee, verification_status::text AS verification_status
      FROM technician_profiles
      WHERE user_id = :technicianId
      `,
      { replacements: { technicianId }, type: QueryTypes.SELECT, transaction }
    );

    if (!tech || tech.verification_status !== "APPROVED") {
      await transaction.rollback();
      res.status(400).json({ message: "Selected technician is not approved for bookings." });
      return;
    }

    let linkedAiRequestId: string | null = null;
    if (rawAiRequestId) {
      const [existingReq] = await sequelize.query<{
        id: string;
        status: string;
      }>(
        `SELECT id, status::text AS status FROM ai_requests WHERE id = :rawAiRequestId AND farmer_id = :farmerId LIMIT 1`,
        { replacements: { rawAiRequestId, farmerId }, type: QueryTypes.SELECT, transaction }
      );
      if (!existingReq) {
        await transaction.rollback();
        res.status(404).json({ message: "Linked AI diagnosis request not found." });
        return;
      }
      linkedAiRequestId = existingReq.id;

      if (uploadedImages.length > 0) {
        const [countRow] = await sequelize.query<{ cnt: string }>(
          `SELECT COUNT(*)::text AS cnt FROM ai_request_images WHERE ai_request_id = :linkedAiRequestId`,
          { replacements: { linkedAiRequestId }, type: QueryTypes.SELECT, transaction }
        );
        const existingCount = Number(countRow?.cnt ?? 0);
        if (existingCount + uploadedImages.length > MAX_BOOKING_IMAGES) {
          await transaction.rollback();
          res.status(400).json({
            message: `This case can have at most ${MAX_BOOKING_IMAGES} photos total (${existingCount} already attached).`,
          });
          return;
        }
      }

      if (
        existingReq.status === "AI_COMPLETED" ||
        existingReq.status === "TECHNICIAN_RECOMMENDED" ||
        existingReq.status === "SUBMITTED"
      ) {
        await sequelize.query(
          `UPDATE ai_requests SET status = 'BOOKED', updated_at = NOW() WHERE id = :linkedAiRequestId`,
          { replacements: { linkedAiRequestId }, transaction }
        );
      }
    } else if (uploadedImages.length > 0) {
      const [crop] = await sequelize.query<{ id: string }>(
        `
        SELECT id FROM crops
        WHERE is_active = true
        ORDER BY (code = 'OTHER_CROP') DESC, name ASC
        LIMIT 1
        `,
        { type: QueryTypes.SELECT, transaction }
      );
      if (!crop) {
        await transaction.rollback();
        res.status(400).json({ message: "No active crop category available to attach photos." });
        return;
      }
      const [newReq] = await sequelize.query<{ id: string }>(
        `
        INSERT INTO ai_requests (id, farmer_id, crop_id, description, status, created_at, updated_at)
        VALUES (gen_random_uuid(), :farmerId, :cropId, :description, 'BOOKED', NOW(), NOW())
        RETURNING id
        `,
        {
          replacements: {
            farmerId,
            cropId: crop.id,
            description: farmerNote || "Direct technician booking consultation photos",
          },
          type: QueryTypes.SELECT,
          transaction,
        }
      );
      linkedAiRequestId = newReq?.id ?? null;
    }

    if (linkedAiRequestId && uploadedImages.length > 0) {
      for (const img of uploadedImages) {
        const safeName = img.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120);
        const storageKey = `${linkedAiRequestId}/${crypto.randomUUID()}_${safeName}`;
        const stored = await uploadPrivateObject({
          bucket: STORAGE_BUCKETS.AI_REQUEST_IMAGES,
          key: storageKey,
          buffer: img.buffer,
          contentType: img.mimeType,
        });
        uploadedObjects.push(stored);

        await sequelize.query(
          `
          INSERT INTO ai_request_images (
            id, ai_request_id, storage_bucket, storage_key, mime_type, size_bytes, file_data, created_at
          )
          VALUES (
            gen_random_uuid(), :aiRequestId, :storageBucket, :storageKey, :mimeType, :sizeBytes, NULL, NOW()
          )
          `,
          {
            replacements: {
              aiRequestId: linkedAiRequestId,
              storageBucket: stored.bucket,
              storageKey: stored.key,
              mimeType: img.mimeType,
              sizeBytes: img.buffer.length,
            },
            transaction,
          }
        );
      }
    }

    const totalFee = Number(tech.consultation_fee);
    const advanceAmount = Math.round(totalFee * 0.2);
    const finalAmount = totalFee - advanceAmount;
    const noteWithSlot = scheduledSlot
      ? `[Slot: ${scheduledSlot}]${farmerNote ? ` ${farmerNote}` : ""}`
      : farmerNote;

    const [inserted] = await sequelize.query<{ id: string }>(
      `
      INSERT INTO bookings (
        id, ai_request_id, farmer_id, technician_id, scheduled_start_at, scheduled_end_at,
        consultation_fee_snapshot, advance_amount, final_amount,
        status, farmer_note, created_at, updated_at
      )
      VALUES (
        gen_random_uuid(), :aiRequestId, :farmerId, :technicianId, :startAt, :endAt,
        :totalFee, :advanceAmount, :finalAmount,
        'PENDING_TECHNICIAN', :note, NOW(), NOW()
      )
      RETURNING id
      `,
      {
        replacements: {
          aiRequestId: linkedAiRequestId,
          farmerId,
          technicianId,
          startAt: startAt.toISOString(),
          endAt: endAt.toISOString(),
          totalFee,
          advanceAmount,
          finalAmount,
          note: noteWithSlot || null,
        },
        type: QueryTypes.SELECT,
        transaction,
      }
    );

    if (inserted?.id) {
      await sequelize.query(
        `
        INSERT INTO notifications (id, user_id, type, title, body, channel, status, related_entity_type, related_entity_id, created_at)
        VALUES (gen_random_uuid(), :technicianId, 'NEW_BOOKING', 'New booking request', :body, 'IN_APP', 'PENDING', 'BOOKING', :bookingId, NOW())
        `,
        {
          replacements: {
            technicianId,
            body: `A farmer requested a consultation for ${scheduledDate}${scheduledSlot ? ` (${scheduledSlot})` : ""}.`,
            bookingId: inserted.id,
          },
          transaction,
        }
      );
    }

    await transaction.commit();
    res.status(201).json({
      id: inserted?.id,
      status: "PENDING_TECHNICIAN",
      consultationFeeSnapshot: totalFee,
      advanceAmount,
      finalAmount,
    });
  } catch (error) {
    await transaction.rollback();
    await deleteStoredObjectsQuietly(uploadedObjects);
    handleStorageError(res, error, "Failed to create booking request.");
  }
}

export async function listMyBookings(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const userId = req.auth?.sub;
  const role = req.auth?.role;
  if (!userId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  try {
    const filterCol = role === "TECHNICIAN" ? "b.technician_id" : "b.farmer_id";

    const rows = await sequelize.query<{
      id: string;
      ai_request_id: string | null;
      crop_code: string | null;
      crop_name: string | null;
      ai_description: string | null;
      farmer_id: string;
      farmer_name: string;
      farmer_district: string | null;
      technician_id: string;
      technician_name: string;
      technician_specialization: string | null;
      technician_district: string | null;
      scheduled_start_at: Date;
      consultation_fee_snapshot: string;
      advance_amount: string;
      final_amount: string;
      status: string;
      farmer_note: string | null;
      chat_room_id: string | null;
      advance_paid: boolean;
      final_paid: boolean;
      final_confirmed: boolean;
      advance_payment_status: string | null;
      advance_rejection_reason: string | null;
      advance_payout_status: string | null;
      final_payment_status: string | null;
      final_rejection_reason: string | null;
      final_payout_status: string | null;
      tech_has_payout_account: boolean;
      review_id: string | null;
      review_rating: number | null;
      review_comment: string | null;
      review_created_at: Date | null;
      created_at: Date;
    }>(
      `
      SELECT
        b.id,
        b.ai_request_id,
        c.code AS crop_code,
        c.name AS crop_name,
        ar.description AS ai_description,
        b.farmer_id,
        f.name AS farmer_name,
        fp.district AS farmer_district,
        b.technician_id,
        t.name AS technician_name,
        tp.specialization AS technician_specialization,
        tp.district AS technician_district,
        b.scheduled_start_at,
        b.consultation_fee_snapshot::text AS consultation_fee_snapshot,
        b.advance_amount::text AS advance_amount,
        b.final_amount::text AS final_amount,
        b.status::text AS status,
        b.farmer_note,
        cr.id AS chat_room_id,
        (
          EXISTS (
            SELECT 1 FROM payments p
            JOIN payment_payouts pp ON pp.payment_id = p.id
            WHERE p.booking_id = b.id AND p.payment_type = 'ADVANCE' AND pp.status = 'TECH_CONFIRMED'
          )
          OR EXISTS (
            SELECT 1 FROM payments p
            WHERE p.booking_id = b.id AND p.payment_type = 'ADVANCE' AND p.status = 'SUCCESS'
          )
        ) AS advance_paid,
        (
          EXISTS (
            SELECT 1 FROM payments p
            JOIN payment_payouts pp ON pp.payment_id = p.id
            WHERE p.booking_id = b.id AND p.payment_type = 'FINAL' AND pp.status = 'TECH_CONFIRMED'
          )
          OR EXISTS (
            SELECT 1 FROM payments p
            WHERE p.booking_id = b.id AND p.payment_type = 'FINAL' AND p.status = 'SUCCESS'
          )
        ) AS final_paid,
        EXISTS (
          SELECT 1 FROM payments p
          WHERE p.booking_id = b.id AND p.payment_type = 'FINAL' AND p.status IN ('ADMIN_CONFIRMED', 'SUCCESS')
        ) AS final_confirmed,
        (SELECT p.status::text FROM payments p WHERE p.booking_id = b.id AND p.payment_type = 'ADVANCE' ORDER BY p.created_at DESC LIMIT 1) AS advance_payment_status,
        (SELECT p.rejection_reason FROM payments p WHERE p.booking_id = b.id AND p.payment_type = 'ADVANCE' ORDER BY p.created_at DESC LIMIT 1) AS advance_rejection_reason,
        (SELECT pp.status::text FROM payment_payouts pp JOIN payments p ON p.id = pp.payment_id WHERE p.booking_id = b.id AND p.payment_type = 'ADVANCE' ORDER BY pp.created_at DESC LIMIT 1) AS advance_payout_status,
        (SELECT p.status::text FROM payments p WHERE p.booking_id = b.id AND p.payment_type = 'FINAL' ORDER BY p.created_at DESC LIMIT 1) AS final_payment_status,
        (SELECT p.rejection_reason FROM payments p WHERE p.booking_id = b.id AND p.payment_type = 'FINAL' ORDER BY p.created_at DESC LIMIT 1) AS final_rejection_reason,
        (SELECT pp.status::text FROM payment_payouts pp JOIN payments p ON p.id = pp.payment_id WHERE p.booking_id = b.id AND p.payment_type = 'FINAL' ORDER BY pp.created_at DESC LIMIT 1) AS final_payout_status,
        (tp.payout_method IS NOT NULL AND COALESCE(btrim(tp.payout_account_name), '') <> '' AND COALESCE(btrim(tp.payout_account_number), '') <> '') AS tech_has_payout_account,
        rv.id AS review_id,
        rv.rating AS review_rating,
        rv.comment AS review_comment,
        rv.created_at AS review_created_at,
        b.created_at
      FROM bookings b
      JOIN users f ON f.id = b.farmer_id
      LEFT JOIN farmer_profiles fp ON fp.user_id = b.farmer_id
      JOIN users t ON t.id = b.technician_id
      LEFT JOIN technician_profiles tp ON tp.user_id = b.technician_id
      LEFT JOIN ai_requests ar ON ar.id = b.ai_request_id
      LEFT JOIN crops c ON c.id = ar.crop_id
      LEFT JOIN chat_rooms cr ON cr.booking_id = b.id
      LEFT JOIN reviews rv ON rv.booking_id = b.id
      WHERE ${filterCol} = :userId
      ORDER BY b.created_at DESC
      `,
      { replacements: { userId }, type: QueryTypes.SELECT }
    );

    const requestIds = Array.from(
      new Set(
        rows
          .map((r) => r.ai_request_id)
          .filter((id): id is string => Boolean(id))
      )
    );
    const imagesByRequest = new Map<
      string,
      Array<{
        id: string;
        name: string;
        mimeType: string;
        sizeBytes: number;
        hasFile: boolean;
      }>
    >();

    if (requestIds.length > 0) {
      const imgRows = await sequelize.query<{
        id: string;
        ai_request_id: string;
        storage_key: string;
        mime_type: string;
        size_bytes: string;
        has_file: boolean;
      }>(
        `
        SELECT id, ai_request_id, storage_key, mime_type,
               size_bytes::text AS size_bytes,
               (file_data IS NOT NULL OR (storage_bucket IS NOT NULL AND storage_key IS NOT NULL)) AS has_file
        FROM ai_request_images
        WHERE ai_request_id IN (:requestIds)
        ORDER BY created_at ASC
        `,
        { replacements: { requestIds }, type: QueryTypes.SELECT }
      );
      for (const img of imgRows) {
        const list = imagesByRequest.get(img.ai_request_id) ?? [];
        list.push({
          id: img.id,
          name: img.storage_key.split("/").pop() ?? "photo",
          mimeType: img.mime_type,
          sizeBytes: Number(img.size_bytes),
          hasFile: Boolean(img.has_file),
        });
        imagesByRequest.set(img.ai_request_id, list);
      }
    }

    res.status(200).json({
      bookings: rows.map((r) => ({
        id: r.id,
        aiRequestId: r.ai_request_id,
        cropCode: r.crop_code,
        cropName: r.crop_name,
        aiDescription: r.ai_description,
        farmerId: r.farmer_id,
        farmerName: r.farmer_name,
        farmerDistrict: r.farmer_district ?? "—",
        technicianId: r.technician_id,
        technicianName: r.technician_name,
        technicianSpecialization: r.technician_specialization ?? "Agriculture",
        technicianDistrict: r.technician_district ?? "—",
        scheduledStartAt: r.scheduled_start_at,
        consultationFeeSnapshot: Number(r.consultation_fee_snapshot),
        advanceAmount: Number(r.advance_amount),
        finalAmount: Number(r.final_amount),
        status: r.status,
        farmerNote: r.farmer_note ?? "",
        chatRoomId: r.chat_room_id,
        advancePaid: Boolean(r.advance_paid),
        finalPaid: Boolean(r.final_paid),
        finalConfirmed: Boolean(r.final_confirmed),
        advancePaymentStatus: r.advance_payment_status,
        advanceRejectionReason: r.advance_rejection_reason,
        advancePayoutStatus: r.advance_payout_status,
        finalPaymentStatus: r.final_payment_status,
        finalRejectionReason: r.final_rejection_reason,
        finalPayoutStatus: r.final_payout_status,
        techHasPayoutAccount: Boolean(r.tech_has_payout_account),
        reviewed: Boolean(r.review_id),
        review: r.review_id
          ? {
              id: r.review_id,
              rating: Number(r.review_rating),
              comment: r.review_comment ?? "",
              createdAt: r.review_created_at,
            }
          : null,
        createdAt: r.created_at,
        images: r.ai_request_id ? (imagesByRequest.get(r.ai_request_id) ?? []) : [],
      })),
    });
  } catch (error) {
    console.error("List my bookings error:", error);
    res.status(500).json({ message: "Failed to load bookings." });
  }
}

export async function acceptBooking(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const techId = req.auth?.sub;
  const bookingId = paramStr(req.params.id);
  if (!techId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  const transaction = await sequelize.transaction();
  try {
    const [booking] = await sequelize.query<{
      id: string;
      farmer_id: string;
      technician_id: string;
      status: string;
      advance_amount: string;
    }>(
      `SELECT id, farmer_id, technician_id, status::text AS status, advance_amount::text AS advance_amount FROM bookings WHERE id = :bookingId FOR UPDATE`,
      { replacements: { bookingId }, type: QueryTypes.SELECT, transaction }
    );

    if (!booking || booking.technician_id !== techId) {
      await transaction.rollback();
      res.status(404).json({ message: "Booking not found." });
      return;
    }
    if (booking.status !== "PENDING_TECHNICIAN") {
      await transaction.rollback();
      res.status(400).json({ message: "Only pending bookings can be accepted." });
      return;
    }

    const [techPayout] = await sequelize.query<{
      payout_method: string | null;
      payout_account_name: string | null;
      payout_account_number: string | null;
    }>(
      `
      SELECT payout_method::text AS payout_method, payout_account_name, payout_account_number
      FROM technician_profiles
      WHERE user_id = :techId
      LIMIT 1
      `,
      { replacements: { techId }, type: QueryTypes.SELECT, transaction }
    );
    if (
      !techPayout?.payout_method ||
      !techPayout.payout_account_name?.trim() ||
      !techPayout.payout_account_number?.trim()
    ) {
      await transaction.rollback();
      res.status(400).json({
        message:
          "Please add your receiving payout account details in Profile & Availability before accepting bookings.",
      });
      return;
    }

    await sequelize.query(
      `
      UPDATE bookings
      SET status = 'ACCEPTED_AWAITING_ADVANCE', accepted_at = NOW(), updated_at = NOW()
      WHERE id = :bookingId
      `,
      { replacements: { bookingId }, transaction }
    );

    await sequelize.query(
      `
      INSERT INTO notifications (id, user_id, type, title, body, channel, status, related_entity_type, related_entity_id, created_at)
      VALUES (gen_random_uuid(), :farmerId, 'BOOKING_ACCEPTED', 'Booking accepted', :body, 'IN_APP', 'PENDING', 'BOOKING', :bookingId, NOW())
      `,
      {
        replacements: {
          farmerId: booking.farmer_id,
          body: `Your booking was accepted. Please pay the 20% advance (Rs ${booking.advance_amount}) to the single admin account and upload your screenshot.`,
          bookingId,
        },
        transaction,
      }
    );

    await transaction.commit();
    res.status(200).json({ id: bookingId, status: "ACCEPTED_AWAITING_ADVANCE" });
  } catch (error) {
    await transaction.rollback();
    console.error("Accept booking error:", error);
    res.status(500).json({ message: "Failed to accept booking." });
  }
}

export async function rejectBooking(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const techId = req.auth?.sub;
  const bookingId = paramStr(req.params.id);
  if (!techId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  try {
    const [updated] = await sequelize.query<{ id: string }>(
      `
      UPDATE bookings
      SET status = 'REJECTED', rejected_at = NOW(), updated_at = NOW()
      WHERE id = :bookingId AND technician_id = :techId AND status = 'PENDING_TECHNICIAN'
      RETURNING id
      `,
      { replacements: { bookingId, techId }, type: QueryTypes.SELECT }
    );

    if (!updated) {
      res.status(404).json({ message: "Pending booking not found." });
      return;
    }
    res.status(200).json({ id: bookingId, status: "REJECTED" });
  } catch (error) {
    console.error("Reject booking error:", error);
    res.status(500).json({ message: "Failed to reject booking." });
  }
}

export async function payBookingInstallment(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const farmerId = req.auth?.sub;
  const bookingId = paramStr(req.params.id);
  const body = req.body as
    | { paymentType?: unknown; provider?: unknown; referenceId?: unknown }
    | undefined;
  const paymentType = body?.paymentType === "FINAL" ? "FINAL" : "ADVANCE";
  const provider =
    body?.provider === "KHALTI" || body?.provider === "QR"
      ? body.provider
      : "ESEWA";
  const referenceId =
    typeof body?.referenceId === "string" ? body.referenceId.trim() : null;

  if (!farmerId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  const transaction = await sequelize.transaction();
  try {
    const [booking] = await sequelize.query<{
      id: string;
      farmer_id: string;
      status: string;
      advance_amount: string;
      final_amount: string;
    }>(
      `
      SELECT id, farmer_id, status::text AS status,
             advance_amount::text AS advance_amount, final_amount::text AS final_amount
      FROM bookings WHERE id = :bookingId FOR UPDATE
      `,
      { replacements: { bookingId }, type: QueryTypes.SELECT, transaction }
    );

    if (!booking || booking.farmer_id !== farmerId) {
      await transaction.rollback();
      res.status(404).json({ message: "Booking not found." });
      return;
    }

    const amount =
      paymentType === "ADVANCE"
        ? Number(booking.advance_amount)
        : Number(booking.final_amount);
    const isQr = provider === "QR";

    await sequelize.query(
      `
      INSERT INTO payments (
        id, booking_id, payment_type, provider, amount, currency,
        transaction_id, idempotency_key, status, verified_at, created_at, updated_at
      )
      VALUES (
        gen_random_uuid(), :bookingId, :paymentType, :provider, :amount, 'NPR',
        :txId, :idemKey, :status, ${isQr ? "NULL" : "NOW()"}, NOW(), NOW()
      )
      `,
      {
        replacements: {
          bookingId,
          paymentType,
          provider,
          amount,
          txId: referenceId || `${provider}-${Date.now()}`,
          idemKey: `${paymentType.toLowerCase()}_${bookingId}_${crypto.randomUUID().slice(0, 8)}`,
          status: isQr ? "PENDING" : "SUCCESS",
        },
        transaction,
      }
    );

    if (!isQr && paymentType === "ADVANCE") {
      await sequelize.query(
        `UPDATE bookings SET status = 'CONFIRMED', updated_at = NOW() WHERE id = :bookingId`,
        { replacements: { bookingId }, transaction }
      );
      await sequelize.query(
        `
        INSERT INTO chat_rooms (id, booking_id, created_at)
        VALUES (gen_random_uuid(), :bookingId, NOW())
        ON CONFLICT (booking_id) DO NOTHING
        `,
        { replacements: { bookingId }, transaction }
      );
    }

    await transaction.commit();
    res.status(200).json({
      bookingId,
      paymentType,
      provider,
      status: isQr ? "PENDING" : "SUCCESS",
      bookingStatus:
        !isQr && paymentType === "ADVANCE" ? "CONFIRMED" : booking.status,
    });
  } catch (error) {
    await transaction.rollback();
    console.error("Pay installment error:", error);
    res.status(500).json({ message: "Payment processing failed." });
  }
}

export async function completeBooking(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const techId = req.auth?.sub;
  const bookingId = paramStr(req.params.id);
  const body = req.body as { outcomeNote?: unknown } | undefined;
  const outcomeNote =
    typeof body?.outcomeNote === "string" ? body.outcomeNote.trim() : "";

  if (!techId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  try {
    const [updated] = await sequelize.query<{ id: string }>(
      `
      UPDATE bookings
      SET status = 'COMPLETED',
          completed_at = NOW(),
          farmer_note = CASE WHEN :note <> '' THEN COALESCE(farmer_note, '') || E'\n[Outcome] ' || :note ELSE farmer_note END,
          updated_at = NOW()
      WHERE id = :bookingId
        AND technician_id = :techId
        AND status IN ('CONFIRMED', 'IN_PROGRESS')
      RETURNING id
      `,
      { replacements: { bookingId, techId, note: outcomeNote }, type: QueryTypes.SELECT }
    );

    if (!updated) {
      res.status(404).json({ message: "Active booking not found." });
      return;
    }

    res.status(200).json({ id: bookingId, status: "COMPLETED" });
  } catch (error) {
    console.error("Complete booking error:", error);
    res.status(500).json({ message: "Failed to complete booking." });
  }
}

export async function submitBookingReview(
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

  const body = req.body as { rating?: unknown; comment?: unknown } | undefined;
  const rawRating = body?.rating;
  const rating =
    typeof rawRating === "number" && Number.isInteger(rawRating)
      ? rawRating
      : typeof rawRating === "string" && /^[1-5]$/.test(rawRating.trim())
        ? Number(rawRating.trim())
        : NaN;

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    res.status(400).json({ message: "Rating must be an integer between 1 and 5." });
    return;
  }

  const rawComment = typeof body?.comment === "string" ? body.comment.trim() : "";
  if (rawComment.length > 1000) {
    res.status(400).json({ message: "Comment must be 1000 characters or fewer." });
    return;
  }
  const comment = rawComment.length > 0 ? rawComment : null;

  const transaction = await sequelize.transaction();
  try {
    const [booking] = await sequelize.query<{
      id: string;
      farmer_id: string;
      technician_id: string;
      status: string;
    }>(
      `
      SELECT id, farmer_id, technician_id, status::text AS status
      FROM bookings
      WHERE id = :bookingId
      FOR UPDATE
      `,
      { replacements: { bookingId }, type: QueryTypes.SELECT, transaction }
    );

    if (!booking) {
      await transaction.rollback();
      res.status(404).json({ message: "Booking not found." });
      return;
    }

    if (booking.farmer_id !== farmerId) {
      await transaction.rollback();
      res.status(403).json({ message: "Only the booking's farmer can submit a review." });
      return;
    }

    if (booking.status !== "COMPLETED") {
      await transaction.rollback();
      res.status(400).json({ message: "Reviews can only be submitted after the booking is completed." });
      return;
    }

    const [existing] = await sequelize.query<{ id: string }>(
      `SELECT id FROM reviews WHERE booking_id = :bookingId LIMIT 1`,
      { replacements: { bookingId }, type: QueryTypes.SELECT, transaction }
    );

    if (existing) {
      await transaction.rollback();
      res.status(409).json({ message: "A review has already been submitted for this booking." });
      return;
    }

    const [created] = await sequelize.query<{
      id: string;
      booking_id: string;
      farmer_id: string;
      technician_id: string;
      rating: number;
      comment: string | null;
      created_at: Date;
    }>(
      `
      INSERT INTO reviews (id, booking_id, farmer_id, technician_id, rating, comment, created_at)
      VALUES (gen_random_uuid(), :bookingId, :farmerId, :technicianId, :rating, :comment, NOW())
      RETURNING id, booking_id, farmer_id, technician_id, rating, comment, created_at
      `,
      {
        replacements: {
          bookingId,
          farmerId,
          technicianId: booking.technician_id,
          rating,
          comment,
        },
        type: QueryTypes.SELECT,
        transaction,
      }
    );

    if (!created) {
      await transaction.rollback();
      res.status(500).json({ message: "Failed to save review." });
      return;
    }

    const notifBody = comment
      ? `A farmer rated your consultation ${rating}/5: "${comment.slice(0, 120)}${comment.length > 120 ? "..." : ""}"`
      : `A farmer rated your consultation ${rating}/5.`;

    await sequelize.query(
      `
      INSERT INTO notifications (id, user_id, type, title, body, channel, status, related_entity_type, related_entity_id, created_at)
      VALUES (gen_random_uuid(), :techId, 'REVIEW_RECEIVED', 'New farmer review', :body, 'IN_APP', 'PENDING', 'BOOKING', :bookingId, NOW())
      `,
      {
        replacements: {
          techId: booking.technician_id,
          body: notifBody,
          bookingId,
        },
        transaction,
      }
    );

    await transaction.commit();
    res.status(201).json({
      review: {
        id: created.id,
        bookingId: created.booking_id,
        farmerId: created.farmer_id,
        technicianId: created.technician_id,
        rating: Number(created.rating),
        comment: created.comment ?? "",
        createdAt: created.created_at,
      },
    });
  } catch (error: unknown) {
    await transaction.rollback();
    const pgCode =
      (error as { parent?: { code?: string }; original?: { code?: string } })?.parent?.code ??
      (error as { original?: { code?: string } })?.original?.code;
    if (pgCode === "23505") {
      res.status(409).json({ message: "A review has already been submitted for this booking." });
      return;
    }
    console.error("Submit booking review error:", error);
    res.status(500).json({ message: "Failed to submit review." });
  }
}

/* ---------- Real Consultation Chat (Rooms + Messages) ---------- */

export async function listMyChatRooms(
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
      room_id: string;
      booking_id: string;
      farmer_id: string;
      farmer_name: string;
      technician_id: string;
      technician_name: string;
      booking_status: string;
      final_paid: boolean;
      reviewed: boolean;
      scheduled_start_at: Date;
      farmer_note: string | null;
      last_message: string | null;
      last_message_type: string | null;
      last_message_at: Date | null;
      unread_count: number;
    }>(
      `
      SELECT
        cr.id AS room_id,
        b.id AS booking_id,
        b.farmer_id,
        f.name AS farmer_name,
        b.technician_id,
        t.name AS technician_name,
        b.status::text AS booking_status,
        EXISTS (
          SELECT 1 FROM payments p
          WHERE p.booking_id = b.id AND p.payment_type = 'FINAL' AND p.status IN ('ADMIN_CONFIRMED', 'SUCCESS')
        ) AS final_paid,
        EXISTS (
          SELECT 1 FROM reviews rv WHERE rv.booking_id = b.id
        ) AS reviewed,
        b.scheduled_start_at,
        b.farmer_note,
        lm.content AS last_message,
        lm.message_type::text AS last_message_type,
        lm.created_at AS last_message_at,
        (
          SELECT COUNT(*)::int
          FROM messages m
          WHERE m.chat_room_id = cr.id
            AND m.sender_id <> :userId
            AND m.read_at IS NULL
        ) AS unread_count
      FROM chat_rooms cr
      JOIN bookings b ON b.id = cr.booking_id
      JOIN users f ON f.id = b.farmer_id
      JOIN users t ON t.id = b.technician_id
      LEFT JOIN LATERAL (
        SELECT content, message_type, created_at
        FROM messages m
        WHERE m.chat_room_id = cr.id
        ORDER BY m.created_at DESC
        LIMIT 1
      ) lm ON true
      WHERE b.farmer_id = :userId OR b.technician_id = :userId
      ORDER BY COALESCE(lm.created_at, cr.created_at) DESC
      `,
      { replacements: { userId }, type: QueryTypes.SELECT }
    );

    const mappedRooms = rows.map((r) => ({
      roomId: r.room_id,
      bookingId: r.booking_id,
      farmerId: r.farmer_id,
      farmerName: r.farmer_name,
      technicianId: r.technician_id,
      technicianName: r.technician_name,
      bookingStatus: r.booking_status,
      finalPaid: Boolean(r.final_paid),
      reviewed: Boolean(r.reviewed),
      scheduledStartAt: r.scheduled_start_at,
      farmerNote: r.farmer_note ?? "",
      unreadCount: Number(r.unread_count ?? 0),
      lastMessage:
        r.last_message_type === "IMAGE"
          ? r.last_message?.trim()
            ? `Photo: ${r.last_message.trim()}`
            : "Photo sent"
          : (r.last_message ?? null),
      lastMessageAt: r.last_message_at,
    }));

    const totalUnreadCount = mappedRooms.reduce(
      (sum, r) => sum + r.unreadCount,
      0
    );

    res.status(200).json({
      totalUnreadCount,
      rooms: mappedRooms,
    });
  } catch (error) {
    console.error("List chat rooms error:", error);
    res.status(500).json({ message: "Failed to load chat rooms." });
  }
}

export async function getBookingMessages(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const userId = req.auth?.sub;
  const bookingId = paramStr(req.params.bookingId);
  if (!userId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  try {
    const [room] = await sequelize.query<{
      room_id: string;
      farmer_id: string;
      technician_id: string;
      final_paid: boolean;
    }>(
      `
      SELECT
        cr.id AS room_id,
        b.farmer_id,
        b.technician_id,
        EXISTS (
          SELECT 1 FROM payments p
          WHERE p.booking_id = b.id AND p.payment_type = 'FINAL' AND p.status IN ('ADMIN_CONFIRMED', 'SUCCESS')
        ) AS final_paid
      FROM chat_rooms cr
      JOIN bookings b ON b.id = cr.booking_id
      WHERE b.id = :bookingId
      `,
      { replacements: { bookingId }, type: QueryTypes.SELECT }
    );

    if (!room) {
      res.status(404).json({ message: "Chat room not found." });
      return;
    }
    if (room.farmer_id !== userId && room.technician_id !== userId) {
      res.status(403).json({ message: "Forbidden: not a participant." });
      return;
    }

    const shouldMarkRead = req.query.markRead !== "false";
    const markedRows = shouldMarkRead
      ? await sequelize.query<{ id: string }>(
          `
          UPDATE messages
          SET read_at = NOW()
          WHERE chat_room_id = :roomId
            AND sender_id <> :userId
            AND read_at IS NULL
          RETURNING id
          `,
          { replacements: { roomId: room.room_id, userId }, type: QueryTypes.SELECT }
        )
      : [];

    const messages = await sequelize.query<{
      id: string;
      sender_id: string;
      sender_role: string;
      sender_name: string;
      message_type: string;
      content: string | null;
      image_storage_key: string | null;
      image_mime_type: string | null;
      has_image: boolean;
      created_at: Date;
    }>(
      `
      SELECT
        m.id,
        m.sender_id,
        u.role::text AS sender_role,
        u.name AS sender_name,
        m.message_type::text AS message_type,
        m.content,
        m.image_storage_key,
        m.image_mime_type,
        (m.image_data IS NOT NULL OR (m.image_bucket IS NOT NULL AND m.image_storage_key IS NOT NULL)) AS has_image,
        m.created_at
      FROM messages m
      JOIN users u ON u.id = m.sender_id
      WHERE m.chat_room_id = :roomId
      ORDER BY m.created_at ASC
      `,
      { replacements: { roomId: room.room_id }, type: QueryTypes.SELECT }
    );

    res.status(200).json({
      roomId: room.room_id,
      bookingId,
      finalPaid: Boolean(room.final_paid),
      markedReadCount: markedRows.length,
      messages: messages.map((m) => ({
        id: m.id,
        senderId: m.sender_id,
        senderRole: m.sender_role,
        senderName: m.sender_name,
        messageType: m.message_type,
        content: m.content ?? "",
        imageName: m.image_storage_key
          ? (m.image_storage_key.split("/").pop() ?? "photo")
          : null,
        imageMimeType: m.image_mime_type,
        hasImage: Boolean(m.has_image),
        createdAt: m.created_at,
      })),
    });
  } catch (error) {
    console.error("Get messages error:", error);
    res.status(500).json({ message: "Failed to load messages." });
  }
}

export async function postBookingMessage(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const userId = req.auth?.sub;
  const bookingId = paramStr(req.params.bookingId);
  const body = req.body as
    | {
        messageType?: unknown;
        content?: unknown;
        image?: unknown;
      }
    | undefined;

  if (!userId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  const content = typeof body?.content === "string" ? body.content.trim() : "";
  const rawImage =
    typeof body?.image === "object" && body.image !== null
      ? (body.image as { name?: unknown; dataUrl?: unknown })
      : null;
  const isImageMessage =
    body?.messageType === "IMAGE" || (body?.messageType === undefined && rawImage !== null);

  let parsedImage: { name: string; mimeType: string; buffer: Buffer } | null = null;
  if (isImageMessage) {
    const rawName =
      typeof rawImage?.name === "string" && rawImage.name.trim()
        ? rawImage.name.trim()
        : "photo.jpg";
    const dataUrl = typeof rawImage?.dataUrl === "string" ? rawImage.dataUrl : "";
    const parsed = parseImageDataUrl(dataUrl);
    if (!parsed) {
      res.status(400).json({
        message: "Only valid PNG or JPEG images up to 10 MB are allowed.",
      });
      return;
    }
    parsedImage = {
      name: rawName,
      mimeType: parsed.mimeType,
      buffer: parsed.buffer,
    };
  } else if (!content) {
    res.status(400).json({ message: "Message content cannot be empty." });
    return;
  }

  let uploadedChatImage: StorageObjectRef | null = null;
  const transaction = await sequelize.transaction();
  try {
    const [room] = await sequelize.query<{
      room_id: string;
      farmer_id: string;
      technician_id: string;
      booking_status: string;
    }>(
      `
      SELECT
        cr.id AS room_id,
        b.farmer_id,
        b.technician_id,
        b.status::text AS booking_status
      FROM chat_rooms cr
      JOIN bookings b ON b.id = cr.booking_id
      WHERE b.id = :bookingId
      FOR UPDATE OF b
      `,
      { replacements: { bookingId }, type: QueryTypes.SELECT, transaction }
    );

    if (!room) {
      await transaction.rollback();
      res.status(404).json({ message: "Chat room not found." });
      return;
    }
    if (room.farmer_id !== userId && room.technician_id !== userId) {
      await transaction.rollback();
      res.status(403).json({ message: "Forbidden: not a participant." });
      return;
    }

    let inserted: { id: string; created_at: Date } | undefined;
    let imageName: string | null = null;
    let imageMimeType: string | null = null;

    if (isImageMessage && parsedImage) {
      const safeName =
        parsedImage.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "photo";
      const storageKey = `${room.room_id}/${crypto.randomUUID()}_${safeName}`;
      uploadedChatImage = await uploadPrivateObject({
        bucket: STORAGE_BUCKETS.CHAT_IMAGES,
        key: storageKey,
        buffer: parsedImage.buffer,
        contentType: parsedImage.mimeType,
      });
      imageName = safeName;
      imageMimeType = parsedImage.mimeType;

      [inserted] = await sequelize.query<{
        id: string;
        created_at: Date;
      }>(
        `
        INSERT INTO messages (
          id, chat_room_id, sender_id, message_type, content,
          image_bucket, image_storage_key, image_mime_type, image_data, created_at
        )
        VALUES (
          gen_random_uuid(), :roomId, :userId, 'IMAGE', :content,
          :imageBucket, :storageKey, :mimeType, NULL, NOW()
        )
        RETURNING id, created_at
        `,
        {
          replacements: {
            roomId: room.room_id,
            userId,
            content: content || null,
            imageBucket: uploadedChatImage.bucket,
            storageKey: uploadedChatImage.key,
            mimeType: parsedImage.mimeType,
          },
          type: QueryTypes.SELECT,
          transaction,
        }
      );
    } else {
      [inserted] = await sequelize.query<{
        id: string;
        created_at: Date;
      }>(
        `
        INSERT INTO messages (id, chat_room_id, sender_id, message_type, content, created_at)
        VALUES (gen_random_uuid(), :roomId, :userId, 'TEXT', :content, NOW())
        RETURNING id, created_at
        `,
        {
          replacements: { roomId: room.room_id, userId, content },
          type: QueryTypes.SELECT,
          transaction,
        }
      );
    }

    if (room.booking_status === "CONFIRMED") {
      await sequelize.query(
        `UPDATE bookings SET status = 'IN_PROGRESS', updated_at = NOW() WHERE id = :bookingId`,
        { replacements: { bookingId }, transaction }
      );
    }

    await transaction.commit();
    res.status(201).json({
      message: {
        id: inserted?.id,
        senderId: userId,
        senderRole: req.auth?.role ?? "FARMER",
        messageType: isImageMessage ? "IMAGE" : "TEXT",
        content,
        imageName,
        imageMimeType,
        hasImage: isImageMessage,
        createdAt: inserted?.created_at,
      },
    });
  } catch (error) {
    await transaction.rollback();
    if (uploadedChatImage) {
      await deleteStoredObjectsQuietly([uploadedChatImage]);
    }
    handleStorageError(res, error, "Failed to send message.");
  }
}

export async function getChatMessageImageFile(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const userId = req.auth?.sub;
  const bookingId = paramStr(req.params.bookingId);
  const messageId = paramStr(req.params.messageId);

  if (!userId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }
  if (!UUID_REGEX.test(bookingId) || !UUID_REGEX.test(messageId)) {
    res.status(400).json({ message: "Invalid booking or message ID." });
    return;
  }

  try {
    const [room] = await sequelize.query<{
      room_id: string;
      farmer_id: string;
      technician_id: string;
    }>(
      `
      SELECT cr.id AS room_id, b.farmer_id, b.technician_id
      FROM chat_rooms cr
      JOIN bookings b ON b.id = cr.booking_id
      WHERE b.id = :bookingId
      LIMIT 1
      `,
      { replacements: { bookingId }, type: QueryTypes.SELECT }
    );

    if (!room) {
      res.status(404).json({ message: "Chat room not found." });
      return;
    }
    if (room.farmer_id !== userId && room.technician_id !== userId) {
      res.status(403).json({ message: "Forbidden: not a participant." });
      return;
    }

    const [msg] = await sequelize.query<{
      image_bucket: string | null;
      image_storage_key: string | null;
      image_mime_type: string | null;
      image_data: Buffer | null;
    }>(
      `
      SELECT image_bucket, image_storage_key, image_mime_type, image_data
      FROM messages
      WHERE id = :messageId AND chat_room_id = :roomId AND message_type = 'IMAGE'
      LIMIT 1
      `,
      { replacements: { messageId, roomId: room.room_id }, type: QueryTypes.SELECT }
    );

    if (!msg) {
      res.status(404).json({ message: "Image message not found." });
      return;
    }
    const bytes = await resolveStoredObjectBytes({
      legacyBytes: msg.image_data,
      bucket: msg.image_bucket,
      key: msg.image_storage_key,
    });
    if (!bytes) {
      res.status(404).json({
        message: "Image preview unavailable.",
      });
      return;
    }

    const mimeType =
      msg.image_mime_type && ALLOWED_CHAT_IMAGE_MIME_TYPES.has(msg.image_mime_type)
        ? msg.image_mime_type
        : "application/octet-stream";
    const safeName =
      (msg.image_storage_key?.split("/").pop() ?? "photo")
        .replace(/[^a-zA-Z0-9._-]/g, "_")
        .slice(0, 120) || "photo";

    res.setHeader("Content-Type", mimeType);
    res.setHeader("Content-Disposition", `inline; filename="${safeName}"`);
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.status(200).send(bytes);
  } catch (error) {
    console.error("Get chat message image error:", error);
    res.status(500).json({ message: "Failed to load chat image." });
  }
}

export async function deleteChatRoom(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const userId = req.auth?.sub;
  const role = req.auth?.role;
  const bookingId = paramStr(req.params.bookingId);

  if (!userId || !role) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }
  if (!UUID_REGEX.test(bookingId)) {
    res.status(400).json({ message: "Invalid booking ID." });
    return;
  }

  try {
    const [room] = await sequelize.query<{
      room_id: string;
      farmer_id: string;
      technician_id: string;
    }>(
      `
      SELECT cr.id AS room_id, b.farmer_id, b.technician_id
      FROM chat_rooms cr
      JOIN bookings b ON b.id = cr.booking_id
      WHERE b.id = :bookingId
      LIMIT 1
      `,
      { replacements: { bookingId }, type: QueryTypes.SELECT }
    );

    if (!room) {
      res.status(404).json({ message: "Chat room not found." });
      return;
    }

    if (
      role !== "ADMIN" &&
      room.farmer_id !== userId &&
      room.technician_id !== userId
    ) {
      res.status(403).json({ message: "Forbidden: you cannot delete this chat." });
      return;
    }

    const chatObjectsToDelete = await sequelize.query<{
      image_bucket: string | null;
      image_storage_key: string | null;
    }>(
      `
      SELECT image_bucket, image_storage_key
      FROM messages
      WHERE chat_room_id = :roomId AND message_type = 'IMAGE'
      `,
      { replacements: { roomId: room.room_id }, type: QueryTypes.SELECT }
    );

    await sequelize.query(`DELETE FROM chat_rooms WHERE id = :roomId`, {
      replacements: { roomId: room.room_id },
    });

    await deleteStoredObjectsQuietly(
      chatObjectsToDelete.map((m) => ({
        bucket: m.image_bucket,
        key: m.image_storage_key,
      }))
    );

    res.status(200).json({ bookingId, roomId: room.room_id, deleted: true });
  } catch (error) {
    console.error("Delete chat room error:", error);
    res.status(500).json({ message: "Failed to delete chat conversation." });
  }
}

export async function deleteBooking(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const userId = req.auth?.sub;
  const role = req.auth?.role;
  const bookingId = paramStr(req.params.id);

  if (!userId || !role) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }
  if (!UUID_REGEX.test(bookingId)) {
    res.status(400).json({ message: "Invalid booking ID." });
    return;
  }

  const transaction = await sequelize.transaction();
  try {
    const [booking] = await sequelize.query<{
      id: string;
      farmer_id: string;
      technician_id: string;
      status: string;
    }>(
      `
      SELECT id, farmer_id, technician_id, status::text AS status
      FROM bookings
      WHERE id = :bookingId
      FOR UPDATE
      `,
      { replacements: { bookingId }, type: QueryTypes.SELECT, transaction }
    );

    if (!booking) {
      await transaction.rollback();
      res.status(404).json({ message: "Booking not found." });
      return;
    }

    if (
      role !== "ADMIN" &&
      booking.farmer_id !== userId &&
      booking.technician_id !== userId
    ) {
      await transaction.rollback();
      res.status(403).json({ message: "Forbidden: you cannot delete this booking." });
      return;
    }

    await sequelize.query(
      `
      DELETE FROM notifications
      WHERE related_entity_type = 'BOOKING' AND related_entity_id = :bookingId
      `,
      { replacements: { bookingId }, transaction }
    );

    const payoutShotsToDelete = await sequelize.query<{
      screenshot_bucket: string | null;
      screenshot_key: string | null;
    }>(
      `
      SELECT screenshot_bucket, screenshot_key
      FROM payment_payouts
      WHERE booking_id = :bookingId
         OR payment_id IN (SELECT id FROM payments WHERE booking_id = :bookingId)
      `,
      { replacements: { bookingId }, type: QueryTypes.SELECT, transaction }
    );
    const paymentShotsToDelete = await sequelize.query<{
      screenshot_bucket: string | null;
      screenshot_key: string | null;
    }>(
      `
      SELECT screenshot_bucket, screenshot_key
      FROM payments
      WHERE booking_id = :bookingId
      `,
      { replacements: { bookingId }, type: QueryTypes.SELECT, transaction }
    );
    const chatImagesToDelete = await sequelize.query<{
      image_bucket: string | null;
      image_storage_key: string | null;
    }>(
      `
      SELECT m.image_bucket, m.image_storage_key
      FROM messages m
      JOIN chat_rooms cr ON cr.id = m.chat_room_id
      WHERE cr.booking_id = :bookingId AND m.message_type = 'IMAGE'
      `,
      { replacements: { bookingId }, type: QueryTypes.SELECT, transaction }
    );

    await sequelize.query(
      `
      DELETE FROM payment_payouts
      WHERE booking_id = :bookingId
         OR payment_id IN (SELECT id FROM payments WHERE booking_id = :bookingId)
      `,
      { replacements: { bookingId }, transaction }
    );

    await sequelize.query(
      `DELETE FROM payments WHERE booking_id = :bookingId`,
      { replacements: { bookingId }, transaction }
    );

    // Cascades to chat_rooms, messages, and reviews.
    await sequelize.query(
      `DELETE FROM bookings WHERE id = :bookingId`,
      { replacements: { bookingId }, transaction }
    );

    if (role === "ADMIN") {
      await sequelize.query(
        `
        INSERT INTO admin_action_logs (id, admin_id, action, entity_type, entity_id, metadata, created_at)
        VALUES (gen_random_uuid(), :adminId, 'DELETE_BOOKING', 'BOOKING', :bookingId, CAST(:metadata AS jsonb), NOW())
        `,
        {
          replacements: {
            adminId: userId,
            bookingId,
            metadata: JSON.stringify({
              previousStatus: booking.status,
              farmerId: booking.farmer_id,
              technicianId: booking.technician_id,
            }),
          },
          transaction,
        }
      );
    }

    await transaction.commit();
    await deleteStoredObjectsQuietly([
      ...payoutShotsToDelete.map((r) => ({
        bucket: r.screenshot_bucket,
        key: r.screenshot_key,
      })),
      ...paymentShotsToDelete.map((r) => ({
        bucket: r.screenshot_bucket,
        key: r.screenshot_key,
      })),
      ...chatImagesToDelete.map((r) => ({
        bucket: r.image_bucket,
        key: r.image_storage_key,
      })),
    ]);
    res.status(200).json({ id: bookingId, deleted: true });
  } catch (error) {
    await transaction.rollback();
    console.error("Delete booking error:", error);
    res.status(500).json({ message: "Failed to delete booking." });
  }
}
