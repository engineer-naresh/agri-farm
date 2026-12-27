"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { ReactNode, useEffect, useState } from "react";
import { LanguageSwitcher } from "./LanguageSwitcher";
import {
  ADMIN_DATA_UPDATED_EVENT,
  CHATS_SYNC_EVENT,
  NOTIFICATIONS_SYNC_EVENT,
  countFarmerActionablePayments,
  fetchMyBookings,
  fetchMyChatRooms,
  fetchMyNotifications,
  logoutRequest,
} from "@/lib/api";
import { clearAuthSession } from "@/lib/auth";

export type FarmerNavKey =
  | "profile"
  | "dashboard"
  | "bookings"
  | "chats"
  | "history"
  | "notifications";

const NAV_ITEMS: Array<{
  key: FarmerNavKey;
  label: string;
  href: string;
  icon: ReactNode;
}> = [
  {
    key: "profile",
    label: "Profile",
    href: "/dashboard/farmer/profile",
    icon: (
      <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
      </svg>
    ),
  },
  {
    key: "dashboard",
    label: "Dashboard",
    href: "/dashboard/farmer",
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
    key: "bookings",
    label: "Bookings",
    href: "/dashboard/farmer/bookings",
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
    key: "chats",
    label: "Chats",
    href: "/dashboard/farmer/chats",
    icon: (
      <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    ),
  },
  {
    key: "history",
    label: "History",
    href: "/dashboard/farmer/history",
    icon: (
      <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
        <path d="M3 3v5h5" />
        <path d="M12 7v5l4 2" />
      </svg>
    ),
  },
  {
    key: "notifications",
    label: "Notifications",
    href: "/dashboard/farmer/notifications",
    icon: (
      <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
        <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
      </svg>
    ),
  },
];

export function FarmerShell({
  activeKey,
  children,
}: {
  activeKey?: FarmerNavKey;
  children: ReactNode;
}) {
  const t = useTranslations("farmerShell");
  const tc = useTranslations("common");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [actionablePaymentsCount, setActionablePaymentsCount] = useState(0);
  const [unreadChatsCount, setUnreadChatsCount] = useState(0);

  useEffect(() => {
    let active = true;
    const loadNotifs = () => {
      fetchMyNotifications()
        .then((res) => {
          if (active) setUnreadCount(res.unreadCount);
        })
        .catch(() => {});
    };
    const loadPayments = () => {
      fetchMyBookings()
        .then((res) => {
          if (active) {
            setActionablePaymentsCount(
              countFarmerActionablePayments(res.bookings)
            );
          }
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
    const loadAll = () => {
      loadNotifs();
      loadPayments();
      loadChats();
    };
    loadAll();
    const chatsTimer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        loadChats();
      }
    }, 10000);
    window.addEventListener(NOTIFICATIONS_SYNC_EVENT, loadAll);
    window.addEventListener(ADMIN_DATA_UPDATED_EVENT, loadPayments);
    window.addEventListener(CHATS_SYNC_EVENT, loadChats);
    return () => {
      active = false;
      window.clearInterval(chatsTimer);
      window.removeEventListener(NOTIFICATIONS_SYNC_EVENT, loadAll);
      window.removeEventListener(ADMIN_DATA_UPDATED_EVENT, loadPayments);
      window.removeEventListener(CHATS_SYNC_EVENT, loadChats);
    };
  }, []);

  function isItemActive(key: FarmerNavKey): boolean {
    return activeKey === key;
  }

  async function handleLogout() {
    await logoutRequest();
    clearAuthSession();
    window.location.assign("/login");
  }

  const totalAlerts = unreadCount + actionablePaymentsCount + unreadChatsCount;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between gap-6">
      <nav aria-label={t("navLabel")} className="flex flex-col gap-1.5">
        {NAV_ITEMS.map((item) => {
          const active = isItemActive(item.key);
          const badgeCount =
            item.key === "notifications"
              ? unreadCount
              : item.key === "chats"
                ? unreadChatsCount
                : item.key === "dashboard" || item.key === "bookings"
                  ? actionablePaymentsCount
                  : 0;
          const badgeLabel =
            item.key === "notifications"
              ? t("unreadNotifications", { count: badgeCount })
              : item.key === "chats"
                ? t("unreadChats", { count: badgeCount })
                : t("pendingPayments", { count: badgeCount });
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
                <span>{t(item.key)}</span>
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
        {/* Outer App Frame matching wireframe */}
        <div className="agri-card rounded-4xl p-4 sm:p-6">
          {/* Top Bar: AgriFarm Logo + Mobile Drawer Toggle */}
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
              <span className="hidden rounded-full border border-accent/30 bg-surface-tint px-3.5 py-1 text-xs font-semibold text-primary lg:inline-flex">
                {t("portalBadge")}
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

          {/* Mobile Drawer */}
          {mobileOpen && (
            <div className="animate-pop-in mb-6 rounded-2xl border border-border bg-surface-solid/95 p-4 lg:hidden">
              {sidebarContent}
            </div>
          )}

          {/* Body: Left Sidebar + Right Main Content */}
          <div className="grid gap-6 lg:grid-cols-[235px_1fr] lg:gap-8">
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
