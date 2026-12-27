"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ReactNode, useEffect, useState } from "react";
import { LanguageSwitcher } from "./LanguageSwitcher";
import {
  ADMIN_DATA_UPDATED_EVENT,
  CHATS_SYNC_EVENT,
  NOTIFICATIONS_SYNC_EVENT,
  TECH_PROFILE_UPDATED_EVENT,
  fetchMyBookings,
  fetchMyChatRooms,
  fetchMyNotifications,
  fetchTechnicianPayouts,
  fetchTechnicianProfile,
  logoutRequest,
} from "@/lib/api";
import { clearAuthSession } from "@/lib/auth";
import type { TechnicianVerificationStatus } from "@/lib/technician";

export type TechnicianNavKey =
  | "verification"
  | "dashboard"
  | "requests"
  | "chat"
  | "notifications"
  | "profile";

export function TechnicianShell({
  activeKey,
  verificationStatusOverride,
  children,
}: {
  activeKey?: TechnicianNavKey;
  verificationStatusOverride?: TechnicianVerificationStatus;
  children: ReactNode;
}) {
  const t = useTranslations("technicianShell");
  const tc = useTranslations("common");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [storedStatus, setStoredStatus] =
    useState<TechnicianVerificationStatus>("NOT_SUBMITTED");
  const [unreadCount, setUnreadCount] = useState(0);
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
  const [pendingPayoutCount, setPendingPayoutCount] = useState(0);
  const [unreadChatsCount, setUnreadChatsCount] = useState(0);

  useEffect(() => {
    let active = true;
    const loadProfile = () => {
      fetchTechnicianProfile()
        .then((res) => {
          if (active) setStoredStatus(res.profile.verificationStatus);
        })
        .catch(() => {});
    };
    const loadNotifs = () => {
      fetchMyNotifications()
        .then((res) => {
          if (active) setUnreadCount(res.unreadCount);
        })
        .catch(() => {});
    };
    loadProfile();
    loadNotifs();
    window.addEventListener(TECH_PROFILE_UPDATED_EVENT, loadProfile);
    window.addEventListener(NOTIFICATIONS_SYNC_EVENT, loadNotifs);
    return () => {
      active = false;
      window.removeEventListener(TECH_PROFILE_UPDATED_EVENT, loadProfile);
      window.removeEventListener(NOTIFICATIONS_SYNC_EVENT, loadNotifs);
    };
  }, []);

  const effectiveStatus = verificationStatusOverride ?? storedStatus;
  const isApproved = effectiveStatus === "APPROVED";

  useEffect(() => {
    if (!isApproved) return;
    let active = true;
    const loadActionCounts = () => {
      fetchMyBookings()
        .then((res) => {
          if (!active) return;
          setPendingRequestsCount(
            res.bookings.filter((b) => b.status === "PENDING_TECHNICIAN").length
          );
        })
        .catch(() => {});
      fetchTechnicianPayouts()
        .then((res) => {
          if (active) setPendingPayoutCount(res.pendingCount);
        })
        .catch(() => {});
    };
    const loadChats = () => {
      fetchMyChatRooms()
        .then((res) => {
          if (!active) return;
          setUnreadChatsCount(
            res.totalUnreadCount ??
              res.rooms.reduce((sum, r) => sum + (r.unreadCount ?? 0), 0)
          );
        })
        .catch(() => {});
    };
    loadActionCounts();
    loadChats();
    const chatsTimer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        loadChats();
      }
    }, 10000);
    window.addEventListener(ADMIN_DATA_UPDATED_EVENT, loadActionCounts);
    window.addEventListener(NOTIFICATIONS_SYNC_EVENT, loadActionCounts);
    window.addEventListener(NOTIFICATIONS_SYNC_EVENT, loadChats);
    window.addEventListener(CHATS_SYNC_EVENT, loadChats);
    return () => {
      active = false;
      window.clearInterval(chatsTimer);
      window.removeEventListener(ADMIN_DATA_UPDATED_EVENT, loadActionCounts);
      window.removeEventListener(NOTIFICATIONS_SYNC_EVENT, loadActionCounts);
      window.removeEventListener(NOTIFICATIONS_SYNC_EVENT, loadChats);
      window.removeEventListener(CHATS_SYNC_EVENT, loadChats);
    };
  }, [isApproved]);

  const dashboardAlertCount = pendingRequestsCount + pendingPayoutCount;
  const totalAlerts =
    unreadCount + (isApproved ? dashboardAlertCount + unreadChatsCount : 0);

  async function handleLogout() {
    await logoutRequest();
    clearAuthSession();
    window.location.assign("/login");
  }

  const items: Array<{
    key: TechnicianNavKey;
    label: string;
    href: string;
    locked: boolean;
    icon: ReactNode;
  }> = [
    {
      key: "verification",
      label: t("verification"),
      href: "/dashboard/technician/verification",
      locked: false,
      icon: (
        <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      ),
    },
    {
      key: "dashboard",
      label: isApproved ? t("dashboard") : `${t("dashboard")} ${t("lockedSuffix")}`,
      href: "/dashboard/technician",
      locked: !isApproved,
      icon: (
        <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
        </svg>
      ),
    },
    {
      key: "requests",
      label: isApproved ? t("requests") : `${t("requests")} ${t("lockedSuffix")}`,
      href: "/dashboard/technician/requests",
      locked: !isApproved,
      icon: (
        <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
      ),
    },
    {
      key: "chat",
      label: isApproved ? t("chat") : `${t("chat")} ${t("lockedSuffix")}`,
      href: "/dashboard/technician/chat",
      locked: !isApproved,
      icon: (
        <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      ),
    },
    {
      key: "notifications",
      label: t("notifications"),
      href: "/dashboard/technician/notifications",
      locked: false,
      icon: (
        <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
          <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
      ),
    },
    {
      key: "profile",
      label: t("profile"),
      href: "/dashboard/technician/profile",
      locked: false,
      icon: (
        <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      ),
    },
  ];

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between gap-6">
      <nav aria-label={t("navLabel")} className="flex flex-col gap-1.5">
        {items.map((item) => {
          const active = activeKey === item.key;

          if (item.locked) {
            return (
              <span
                key={item.key}
                aria-disabled="true"
                title={t("lockedHint")}
                className="flex cursor-not-allowed items-center justify-between gap-2 rounded-full px-4 py-2.5 text-sm font-medium text-muted/60"
              >
                <span className="inline-flex items-center gap-3">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                <svg
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="3" y="11" width="18" height="11" rx="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
              </span>
            );
          }

          const badgeCount =
            item.key === "notifications"
              ? unreadCount
              : item.key === "chat"
                ? unreadChatsCount
                : item.key === "dashboard"
                  ? dashboardAlertCount
                  : item.key === "requests"
                    ? pendingRequestsCount
                    : 0;
          const badgeLabel =
            item.key === "notifications"
              ? `${badgeCount} unread notifications`
              : item.key === "chat"
                ? `${badgeCount} unread chat ${badgeCount === 1 ? "message" : "messages"}`
                : item.key === "requests"
                  ? `${badgeCount} pending booking ${badgeCount === 1 ? "request" : "requests"}`
                  : `${badgeCount} pending dashboard ${badgeCount === 1 ? "action" : "actions"}`;
          const showBadge = badgeCount > 0;
          return (
            <Link
              key={item.key}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`btn-agri flex items-center justify-between gap-2 px-4 py-2.5 text-sm font-semibold ${
                active
                  ? "btn-agri-primary text-white"
                  : "btn-agri-outline text-muted hover:bg-surface-tint hover:text-primary"
              }`}
            >
              <span className="inline-flex items-center gap-3">
                <span className="relative inline-flex">
                  {item.icon}
                  {showBadge && (
                    <span
                      aria-hidden="true"
                      className="absolute -right-1 -top-1 flex h-2 w-2"
                    >
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-harvest opacity-75" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-harvest" />
                    </span>
                  )}
                </span>
                <span>{item.label}</span>
              </span>
              {showBadge && (
                <span
                  aria-label={badgeLabel}
                  className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                    active
                      ? "bg-white/25 text-white"
                      : "bg-harvest text-white shadow-xs"
                  }`}
                >
                  {badgeCount}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-border pt-4">
        <button
          type="button"
          onClick={handleLogout}
          className="btn-agri btn-agri-outline flex w-full items-center gap-3 border border-border bg-surface-solid/80 px-4 py-2.5 text-sm font-semibold text-muted hover:border-red-200 hover:bg-red-50 hover:text-red-700"
        >
          <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
          <span>{tc("logout")}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="agri-contour-bg min-h-screen px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <div className="agri-card rounded-4xl p-4 sm:p-6">
          {/* Top Bar */}
          <div className="mb-6 flex items-center justify-between border-b border-border pb-4">
            <Link
              href="/"
              className="btn-agri inline-flex items-center gap-2.5 px-2 py-1 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-linear-to-br from-accent to-primary text-white shadow-sm">
                <svg
                  aria-hidden="true"
                  className="h-5 w-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 22V12" />
                  <path d="M12 12C12 7 7.5 4 3 4c0 4.5 3 8 9 8Z" />
                  <path d="M12 14c0-5 4.5-8 9-8 0 4.5-3 8-9 8Z" />
                </svg>
              </span>
              <span className="text-lg font-bold tracking-tight">
                Agri<span className="text-primary">Farm</span>
              </span>
            </Link>

            <div className="flex items-center gap-2.5">
              <LanguageSwitcher compact className="lg:hidden" />
              <LanguageSwitcher className="hidden lg:inline-flex" />
              <span className="hidden rounded-full border border-harvest/35 bg-amber-50 px-3.5 py-1 text-xs font-semibold text-amber-800 lg:inline-flex">
                {t("portalBadge")} · {isApproved ? t("verified") : effectiveStatus.replace("_", " ")}
              </span>

              <button
                type="button"
                onClick={() => setMobileOpen((prev) => !prev)}
                aria-expanded={mobileOpen}
                aria-label={t("toggleSidebar")}
                className="btn-agri btn-agri-outline relative inline-flex h-10 w-10 items-center justify-center border border-border bg-surface-solid text-foreground lg:hidden"
              >
                {totalAlerts > 0 && !mobileOpen && (
                  <span
                    aria-hidden="true"
                    className="absolute right-2 top-2 h-2 w-2 rounded-full bg-harvest ring-2 ring-surface-solid"
                  />
                )}
                {mobileOpen ? (
                  <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <path d="M18 6 6 18" />
                    <path d="m6 6 12 12" />
                  </svg>
                ) : (
                  <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                    <path d="M4 7h16" />
                    <path d="M4 12h16" />
                    <path d="M4 17h16" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          {mobileOpen && (
            <div className="animate-pop-in mb-6 rounded-2xl border border-border bg-surface-solid/95 p-4 lg:hidden">
              {sidebarContent}
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-[245px_1fr] lg:gap-8">
            <aside className="hidden min-h-135 rounded-3xl border border-border bg-surface-solid/65 p-4 lg:block">
              {sidebarContent}
            </aside>

            <main className="min-w-0 px-1 py-1 sm:px-2">{children}</main>
          </div>
        </div>
      </div>
    </div>
  );
}
