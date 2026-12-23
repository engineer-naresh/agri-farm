"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";

import {
  FARMER_NOTIFICATIONS_READ_KEY,
  getReadNotificationsSnapshot,
  parseReadNotificationIds,
  saveReadNotificationIds,
  subscribeNotifications,
} from "@/lib/notifications";

interface NotificationItem {
  id: string;
  title: string;
  channel: "IN_APP · EMAIL" | "IN_APP";
  timeLabel: string;
  actionLabel: string;
  actionHref: string;
  tone: "primary" | "amber" | "danger";
}

const DEFAULT_NOTIFICATIONS: NotificationItem[] = [
  {
    id: "notif_advance",
    title: "Technician le accept request garyo. 20% advance tirnus.",
    channel: "IN_APP · EMAIL",
    timeLabel: "2 mins ago",
    actionLabel: "Pay now",
    actionHref: "/dashboard/farmer/payment?type=advance",
    tone: "amber",
  },
  {
    id: "notif_chat",
    title: "New Message Arrived.",
    channel: "IN_APP",
    timeLabel: "14 mins ago",
    actionLabel: "Open Chat",
    actionHref: "/dashboard/farmer/chats",
    tone: "primary",
  },
  {
    id: "notif_final",
    title: "Final 80% payment request aayeko cha, tirnus.",
    channel: "IN_APP · EMAIL",
    timeLabel: "1 hour ago",
    actionLabel: "Pay now",
    actionHref: "/dashboard/farmer/payment?type=final",
    tone: "amber",
  },
  {
    id: "notif_rejected",
    title: "Booking Rejected bhayo.",
    channel: "IN_APP · EMAIL",
    timeLabel: "Yesterday",
    actionLabel: "Book a new technician",
    actionHref: "/dashboard/farmer/book-technician",
    tone: "danger",
  },
];

function getReadSnapshot(): string {
  return getReadNotificationsSnapshot(FARMER_NOTIFICATIONS_READ_KEY);
}

function getServerSnapshot(): string {
  return "[]";
}

const TONE_DOT: Record<NotificationItem["tone"], string> = {
  primary: "bg-accent",
  amber: "bg-harvest",
  danger: "bg-red-500",
};

export function FarmerNotificationsView() {
  const rawReadIds = useSyncExternalStore(
    subscribeNotifications,
    getReadSnapshot,
    getServerSnapshot
  );
  const [localReadIds, setLocalReadIds] = useState<string[] | null>(null);

  const persistedReadIds = parseReadNotificationIds(rawReadIds);

  const readIds = new Set(localReadIds ?? persistedReadIds);
  const unreadCount = DEFAULT_NOTIFICATIONS.filter(
    (n) => !readIds.has(n.id)
  ).length;

  function markAsRead(id: string) {
    const next = Array.from(new Set([...readIds, id]));
    setLocalReadIds(next);
    saveReadNotificationIds(FARMER_NOTIFICATIONS_READ_KEY, next);
  }

  function handleMarkAllRead() {
    const allIds = DEFAULT_NOTIFICATIONS.map((n) => n.id);
    setLocalReadIds(allIds);
    saveReadNotificationIds(FARMER_NOTIFICATIONS_READ_KEY, allIds);
  }

  return (
    <div className="space-y-6">
      {/* Header matching wireframe: Notifications | Mark all read */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
              Notifications
            </h1>
            {unreadCount > 0 && (
              <span className="inline-flex items-center rounded-full bg-primary px-2.5 py-0.5 text-xs font-bold text-white">
                {unreadCount} new
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-muted">
            Updates from your bookings, advance/final payments, and technician messages.
          </p>
        </div>

        <button
          type="button"
          onClick={handleMarkAllRead}
          disabled={unreadCount === 0}
          className="btn-agri btn-agri-outline border border-border bg-surface-solid px-5 py-2 text-xs font-semibold text-foreground hover:border-primary/40 hover:bg-surface-tint hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
        >
          Mark all read
        </button>
      </div>

      {/* Notification Cards matching wireframe */}
      <div className="space-y-3.5">
        {DEFAULT_NOTIFICATIONS.map((item) => {
          const isRead = readIds.has(item.id);
          return (
            <article
              key={item.id}
              className={`rounded-3xl border p-5 shadow-xs transition-all ${
                isRead
                  ? "border-border bg-surface-solid/70"
                  : "border-primary/25 bg-surface-tint/65 hover:border-accent/60"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                      isRead ? "bg-border" : TONE_DOT[item.tone]
                    }`}
                  />
                  <div>
                    <p
                      className={`text-sm leading-relaxed sm:text-base ${
                        isRead
                          ? "font-medium text-muted"
                          : "font-semibold text-foreground"
                      }`}
                    >
                      {item.title}
                    </p>
                    <p className="mt-1 text-[11px] text-muted">
                      {item.channel} · {item.timeLabel}
                    </p>
                  </div>
                </div>

                {!isRead && (
                  <button
                    type="button"
                    onClick={() => markAsRead(item.id)}
                    className="btn-agri px-2.5 py-1 text-[11px] font-medium text-muted hover:bg-surface-solid hover:text-primary"
                  >
                    Mark read
                  </button>
                )}
              </div>

              <div className="mt-3.5 pl-5">
                <Link
                  href={item.actionHref}
                  onClick={() => markAsRead(item.id)}
                  className="btn-agri btn-agri-outline inline-flex items-center gap-1.5 border border-primary/30 bg-surface-solid px-4 py-1.5 text-xs font-semibold text-primary hover:border-primary hover:bg-surface-tint"
                >
                  <span>{item.actionLabel}</span>
                  <svg
                    aria-hidden="true"
                    className="h-3.5 w-3.5"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.25"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M5 12h14" />
                    <path d="m12 5 7 7-7 7" />
                  </svg>
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
