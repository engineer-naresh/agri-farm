"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import {
  ApiError,
  NotificationApiItem,
  fetchMyNotifications,
  markAllNotificationsReadApi,
  markNotificationReadApi,
} from "@/lib/api";

function getActionForTechNotification(item: NotificationApiItem): {
  label: string;
  href: string;
  toneClass: string;
} {
  if (item.type === "NEW_BOOKING" && item.relatedEntityId) {
    return {
      label: "View Request",
      href: `/dashboard/technician/requests/${encodeURIComponent(item.relatedEntityId)}`,
      toneClass: "bg-harvest",
    };
  }
  if (item.type === "REVIEW_RECEIVED" && item.relatedEntityId) {
    return {
      label: "View Review",
      href: `/dashboard/technician/requests/${encodeURIComponent(item.relatedEntityId)}`,
      toneClass: "bg-amber-500",
    };
  }
  if (item.type.includes("APPROVE")) {
    return {
      label: "Go to Dashboard",
      href: "/dashboard/technician",
      toneClass: "bg-emerald-500",
    };
  }
  if (item.type.includes("PAYMENT")) {
    return {
      label: "Open Chats",
      href: "/dashboard/technician/chat",
      toneClass: "bg-accent",
    };
  }
  return {
    label: "View Dashboard",
    href: "/dashboard/technician",
    toneClass: "bg-accent",
  };
}

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function TechnicianNotificationsView() {
  const t = useTranslations("techNotifications");
  const [items, setItems] = useState<NotificationApiItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchMyNotifications()
      .then((res) => {
        if (!active) return;
        setItems(res.notifications);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof ApiError
            ? err.message
            : t("errLoad")
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [t]);

  const unreadCount = items.filter((n) => !n.isRead).length;

  async function markAsRead(id: string) {
    setItems((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
    await markNotificationReadApi(id).catch(() => {});
  }

  async function handleMarkAllRead() {
    setItems((prev) => prev.map((n) => ({ ...n, isRead: true })));
    await markAllNotificationsReadApi().catch(() => {});
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
              {t("title")}
            </h1>
            {unreadCount > 0 && (
              <span className="inline-flex items-center rounded-full bg-primary px-2.5 py-0.5 text-xs font-bold text-white">
                {t("newBadge", { count: unreadCount })}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-muted">
            {t("subtitle")}
          </p>
        </div>

        <button
          type="button"
          onClick={handleMarkAllRead}
          disabled={unreadCount === 0}
          className="btn-agri btn-agri-outline border border-border bg-surface-solid px-5 py-2 text-xs font-semibold text-foreground hover:border-primary/40 hover:bg-surface-tint hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
        >
          {t("markAllRead")}
        </button>
      </div>

      {error && (
        <div className="rounded-3xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3">
          <div className="h-24 animate-pulse rounded-3xl bg-surface-tint" />
          <div className="h-24 animate-pulse rounded-3xl bg-surface-tint" />
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-surface-solid/80 p-10 text-center">
          <p className="text-sm font-semibold text-foreground">
            {t("emptyTitle")}
          </p>
          <p className="mt-1 text-xs text-muted">
            {t("emptyDesc")}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {items.map((item) => {
            const action = getActionForTechNotification(item);
            const actionLabel =
              item.type === "NEW_BOOKING" && item.relatedEntityId
                ? t("actionViewRequest")
                : item.type === "REVIEW_RECEIVED" && item.relatedEntityId
                  ? t("actionViewReview")
                  : item.type.includes("APPROVE")
                    ? t("actionGoDashboard")
                    : item.type.includes("PAYMENT")
                      ? t("actionOpenChats")
                      : t("actionViewDashboard");
            return (
              <article
                key={item.id}
                className={`rounded-3xl border p-5 shadow-xs transition-all ${
                  item.isRead
                    ? "border-border bg-surface-solid/70"
                    : "border-primary/25 bg-surface-tint/65 hover:border-accent/60"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                        item.isRead ? "bg-border" : action.toneClass
                      }`}
                    />
                    <div>
                      <p
                        className={`text-sm leading-relaxed sm:text-base ${
                          item.isRead
                            ? "font-medium text-muted"
                            : "font-semibold text-foreground"
                        }`}
                      >
                        {item.title}
                      </p>
                      {item.body && (
                        <p className="mt-0.5 text-xs text-muted">{item.body}</p>
                      )}
                      <p className="mt-1 text-[11px] text-muted">
                        {item.channel} · {formatTimestamp(item.createdAt)}
                      </p>
                    </div>
                  </div>

                  {!item.isRead && (
                    <button
                      type="button"
                      onClick={() => markAsRead(item.id)}
                      className="btn-agri px-2.5 py-1 text-[11px] font-medium text-muted hover:bg-surface-solid hover:text-primary"
                    >
                      {t("markRead")}
                    </button>
                  )}
                </div>

                <div className="mt-3.5 pl-5">
                  <Link
                    href={action.href}
                    onClick={() => markAsRead(item.id)}
                    className="btn-agri btn-agri-outline inline-flex items-center gap-1.5 border border-primary/30 bg-surface-solid px-4 py-1.5 text-xs font-semibold text-primary hover:border-primary hover:bg-surface-tint"
                  >
                    <span>{actionLabel}</span>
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
      )}
    </div>
  );
}
