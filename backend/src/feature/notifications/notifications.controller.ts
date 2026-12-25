import type { Response } from "express";
import { QueryTypes } from "sequelize";
import { sequelize } from "../../config/index.js";
import type { AuthenticatedRequest } from "../../shared/auth.middleware.js";

export async function listMyNotifications(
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
      type: string;
      title: string;
      body: string | null;
      channel: string;
      status: string;
      related_entity_type: string | null;
      related_entity_id: string | null;
      read_at: Date | null;
      created_at: Date;
    }>(
      `
      SELECT
        id, type, title, body,
        channel::text AS channel,
        status::text AS status,
        related_entity_type,
        related_entity_id,
        read_at,
        created_at
      FROM notifications
      WHERE user_id = :userId
      ORDER BY created_at DESC
      LIMIT 50
      `,
      { replacements: { userId }, type: QueryTypes.SELECT }
    );

    const unreadCount = rows.filter((r) => r.status !== "READ" && !r.read_at).length;

    res.status(200).json({
      unreadCount,
      notifications: rows.map((r) => ({
        id: r.id,
        type: r.type,
        title: r.title,
        body: r.body ?? "",
        channel: r.channel,
        status: r.status,
        relatedEntityType: r.related_entity_type,
        relatedEntityId: r.related_entity_id,
        isRead: r.status === "READ" || r.read_at !== null,
        readAt: r.read_at,
        createdAt: r.created_at,
      })),
    });
  } catch (error) {
    console.error("List notifications error:", error);
    res.status(500).json({ message: "Failed to load notifications." });
  }
}

export async function markNotificationRead(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const userId = req.auth?.sub;
  const id = typeof req.params.id === "string" ? req.params.id : "";
  if (!userId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  try {
    const [updated] = await sequelize.query<{ id: string }>(
      `
      UPDATE notifications
      SET status = 'READ', read_at = COALESCE(read_at, NOW())
      WHERE id = :id AND user_id = :userId
      RETURNING id
      `,
      { replacements: { id, userId }, type: QueryTypes.SELECT }
    );

    if (!updated) {
      res.status(404).json({ message: "Notification not found." });
      return;
    }
    res.status(200).json({ id, isRead: true });
  } catch (error) {
    console.error("Mark notification read error:", error);
    res.status(500).json({ message: "Failed to update notification." });
  }
}

export async function markAllNotificationsRead(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const userId = req.auth?.sub;
  if (!userId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  try {
    await sequelize.query(
      `
      UPDATE notifications
      SET status = 'READ', read_at = COALESCE(read_at, NOW())
      WHERE user_id = :userId AND status <> 'READ'
      `,
      { replacements: { userId } }
    );
    res.status(200).json({ ok: true });
  } catch (error) {
    console.error("Mark all notifications read error:", error);
    res.status(500).json({ message: "Failed to mark notifications as read." });
  }
}
