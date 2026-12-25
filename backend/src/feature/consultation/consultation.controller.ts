import crypto from "node:crypto";
import type { Response } from "express";
import { QueryTypes } from "sequelize";
import { sequelize } from "../../config/index.js";
import type { AuthenticatedRequest } from "../../shared/auth.middleware.js";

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
      }
    | undefined;

  const technicianId = typeof body?.technicianId === "string" ? body.technicianId : "";
  const scheduledDate = typeof body?.scheduledDate === "string" ? body.scheduledDate.trim() : "";
  const scheduledSlot = typeof body?.scheduledSlot === "string" ? body.scheduledSlot.trim() : "";
  const farmerNote = typeof body?.farmerNote === "string" ? body.farmerNote.trim() : "";

  if (!technicianId || !scheduledDate) {
    res.status(400).json({ message: "Technician and scheduled date are required." });
    return;
  }

  const startAt = new Date(`${scheduledDate}T09:00:00.000Z`);
  if (Number.isNaN(startAt.getTime())) {
    res.status(400).json({ message: "Invalid scheduled date." });
    return;
  }
  const endAt = new Date(startAt.getTime() + 30 * 60 * 1000);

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

    const totalFee = Number(tech.consultation_fee);
    const advanceAmount = Math.round(totalFee * 0.2);
    const finalAmount = totalFee - advanceAmount;
    const noteWithSlot = scheduledSlot
      ? `[Slot: ${scheduledSlot}]${farmerNote ? ` ${farmerNote}` : ""}`
      : farmerNote;

    const [inserted] = await sequelize.query<{ id: string }>(
      `
      INSERT INTO bookings (
        id, farmer_id, technician_id, scheduled_start_at, scheduled_end_at,
        consultation_fee_snapshot, advance_amount, final_amount,
        status, farmer_note, created_at, updated_at
      )
      VALUES (
        gen_random_uuid(), :farmerId, :technicianId, :startAt, :endAt,
        :totalFee, :advanceAmount, :finalAmount,
        'PENDING_TECHNICIAN', :note, NOW(), NOW()
      )
      RETURNING id
      `,
      {
        replacements: {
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
    console.error("Create booking error:", error);
    res.status(500).json({ message: "Failed to create booking request." });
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
      created_at: Date;
    }>(
      `
      SELECT
        b.id,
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
        EXISTS (
          SELECT 1 FROM payments p
          WHERE p.booking_id = b.id AND p.payment_type = 'ADVANCE' AND p.status = 'SUCCESS'
        ) AS advance_paid,
        EXISTS (
          SELECT 1 FROM payments p
          WHERE p.booking_id = b.id AND p.payment_type = 'FINAL' AND p.status = 'SUCCESS'
        ) AS final_paid,
        b.created_at
      FROM bookings b
      JOIN users f ON f.id = b.farmer_id
      LEFT JOIN farmer_profiles fp ON fp.user_id = b.farmer_id
      JOIN users t ON t.id = b.technician_id
      LEFT JOIN technician_profiles tp ON tp.user_id = b.technician_id
      LEFT JOIN chat_rooms cr ON cr.booking_id = b.id
      WHERE ${filterCol} = :userId
      ORDER BY b.created_at DESC
      `,
      { replacements: { userId }, type: QueryTypes.SELECT }
    );

    res.status(200).json({
      bookings: rows.map((r) => ({
        id: r.id,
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
        createdAt: r.created_at,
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
      INSERT INTO payments (id, booking_id, payment_type, provider, amount, currency, idempotency_key, status, created_at, updated_at)
      VALUES (gen_random_uuid(), :bookingId, 'ADVANCE', 'ESEWA', :amount, 'NPR', :idemKey, 'PENDING', NOW(), NOW())
      `,
      {
        replacements: {
          bookingId,
          amount: Number(booking.advance_amount),
          idemKey: `adv_${bookingId}_${crypto.randomUUID().slice(0, 8)}`,
        },
        transaction,
      }
    );

    await sequelize.query(
      `
      INSERT INTO notifications (id, user_id, type, title, body, channel, status, related_entity_type, related_entity_id, created_at)
      VALUES (gen_random_uuid(), :farmerId, 'BOOKING_ACCEPTED', 'Booking accepted', :body, 'IN_APP', 'PENDING', 'BOOKING', :bookingId, NOW())
      `,
      {
        replacements: {
          farmerId: booking.farmer_id,
          body: `Your booking was accepted. Please pay the 20% advance (Rs ${booking.advance_amount}) to open chat.`,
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
      scheduled_start_at: Date;
      farmer_note: string | null;
      last_message: string | null;
      last_message_type: string | null;
      last_message_at: Date | null;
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
        b.scheduled_start_at,
        b.farmer_note,
        lm.content AS last_message,
        lm.message_type::text AS last_message_type,
        lm.created_at AS last_message_at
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

    res.status(200).json({
      rooms: rows.map((r) => ({
        roomId: r.room_id,
        bookingId: r.booking_id,
        farmerId: r.farmer_id,
        farmerName: r.farmer_name,
        technicianId: r.technician_id,
        technicianName: r.technician_name,
        bookingStatus: r.booking_status,
        scheduledStartAt: r.scheduled_start_at,
        farmerNote: r.farmer_note ?? "",
        lastMessage:
          r.last_message_type === "IMAGE"
            ? "Photo sent"
            : (r.last_message ?? null),
        lastMessageAt: r.last_message_at,
      })),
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
    }>(
      `
      SELECT cr.id AS room_id, b.farmer_id, b.technician_id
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

    const messages = await sequelize.query<{
      id: string;
      sender_id: string;
      sender_role: string;
      sender_name: string;
      message_type: string;
      content: string | null;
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
      messages: messages.map((m) => ({
        id: m.id,
        senderId: m.sender_id,
        senderRole: m.sender_role,
        senderName: m.sender_name,
        messageType: m.message_type,
        content: m.content ?? "",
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
  const body = req.body as { content?: unknown } | undefined;
  const content = typeof body?.content === "string" ? body.content.trim() : "";

  if (!userId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }
  if (!content) {
    res.status(400).json({ message: "Message content cannot be empty." });
    return;
  }

  const transaction = await sequelize.transaction();
  try {
    const [room] = await sequelize.query<{
      room_id: string;
      farmer_id: string;
      technician_id: string;
      booking_status: string;
    }>(
      `
      SELECT cr.id AS room_id, b.farmer_id, b.technician_id, b.status::text AS booking_status
      FROM chat_rooms cr
      JOIN bookings b ON b.id = cr.booking_id
      WHERE b.id = :bookingId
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

    const [inserted] = await sequelize.query<{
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
        messageType: "TEXT",
        content,
        createdAt: inserted?.created_at,
      },
    });
  } catch (error) {
    await transaction.rollback();
    console.error("Post message error:", error);
    res.status(500).json({ message: "Failed to send message." });
  }
}
