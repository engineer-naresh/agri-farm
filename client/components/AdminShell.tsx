"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ReactNode, useEffect, useState } from "react";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { clearAuthSession, getDashboardPathForRole } from "@/lib/auth";
import {
  ADMIN_DATA_UPDATED_EVENT,
  ApiError,
  fetchAdminAnalytics,
  fetchMeRequest,
  logoutRequest,
} from "@/lib/api";

export type AdminNavKey =
  | "dashboard"
  | "verification"
  | "records"
  | "payment-settings";

export function AdminShell({
  activeKey,
  children,
}: {
  activeKey: AdminNavKey;
  children: ReactNode;
}) {
  const t = useTranslations("adminShell");
  const tc = useTranslations("common");
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [authState, setAuthState] = useState<
    "checking" | "authorized" | "offline"
  >("checking");
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [pendingTechCount, setPendingTechCount] = useState(0);
  const [pendingQrCount, setPendingQrCount] = useState(0);

  useEffect(() => {
    let active = true;
    fetchMeRequest()
      .then((user) => {
        if (!active) return;
        if (user.role !== "ADMIN") {
          router.replace(getDashboardPathForRole(user.role));
          return;
        }
        setAdminEmail(user.email);
        setAuthState("authorized");
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (
          err instanceof ApiError &&
          (err.status === 401 || err.status === 403)
        ) {
          clearAuthSession();
          router.replace("/login");
          return;
        }
        setAuthState("offline");
      });
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    if (authState !== "authorized") return;
    let active = true;

    const loadCounts = () => {
      fetchAdminAnalytics()
        .then((data) => {
          if (!active) return;
          setPendingTechCount(data.summary.pendingVerification);
          setPendingQrCount(
            data.summary.pendingPaymentReviews +
              data.summary.pendingPayoutTransfers +
              data.summary.disputedPayouts
          );
        })
        .catch(() => {
          // Badge refresh is best-effort
        });
    };

    loadCounts();
    window.addEventListener(ADMIN_DATA_UPDATED_EVENT, loadCounts);
    return () => {
      active = false;
      window.removeEventListener(ADMIN_DATA_UPDATED_EVENT, loadCounts);
    };
  }, [authState]);

  async function handleLogout() {
    await logoutRequest();
    clearAuthSession();
    window.location.assign("/login");
  }

  const navItems: Array<{
    key: AdminNavKey;
    label: string;
    href: string;
    badge: number;
    icon: ReactNode;
  }> = [
    {
      key: "dashboard",
      label: t("dashboard"),
      href: "/dashboard/admin",
      badge: 0,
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
      key: "verification",
      label: t("verification"),
      href: "/dashboard/admin/verification",
      badge: pendingTechCount,
      icon: (
        <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      ),
    },
    {
      key: "records",
      label: t("records"),
      href: "/dashboard/admin/records",
      badge: pendingQrCount,
      icon: (
        <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 6h16M4 12h16M4 18h10" />
        </svg>
      ),
    },
    {
      key: "payment-settings",
      label: t("paymentSettings"),
      href: "/dashboard/admin/payment-settings",
      badge: 0,
      icon: (
        <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <line x1="2" y1="10" x2="22" y2="10" />
        </svg>
      ),
    },
  ];

  const totalAlerts = pendingTechCount + pendingQrCount;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between gap-6">
      <nav aria-label={t("navLabel")} className="flex flex-col gap-1.5">
        {navItems.map((item) => {
          const active = activeKey === item.key;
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
              <span className="inline-flex min-w-0 items-center gap-3">
                <span className="shrink-0">{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge > 0 && (
                <span
                  aria-label={t("pending", { count: item.badge })}
                  className={`inline-flex min-w-[20px] shrink-0 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                    active ? "bg-white/25 text-white" : "bg-harvest text-white"
                  }`}
                >
                  {item.badge}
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
        <div className="agri-card rounded-[2rem] p-4 sm:p-6">
          <div className="mb-6 flex items-center justify-between border-b border-border pb-4">
            <Link
              href="/"
              className="btn-agri inline-flex items-center gap-2.5 px-2 py-1 text-foreground"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-accent to-primary text-white shadow-sm">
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
              <span className="hidden rounded-full border border-primary/25 bg-surface-tint px-3.5 py-1 text-xs font-semibold text-primary lg:inline-flex">
                {t("portalBadge")}{adminEmail ? ` · ${adminEmail}` : ""}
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

          <div className="grid gap-6 lg:grid-cols-[265px_1fr] lg:gap-8">
            <aside className="hidden min-h-[540px] rounded-3xl border border-border bg-surface-solid/65 p-4 lg:block">
              {sidebarContent}
            </aside>

            <main className="min-w-0 px-1 py-1 sm:px-2">
              {authState === "checking" ? (
                <div className="flex min-h-[320px] items-center justify-center rounded-3xl border border-border bg-surface-solid/80 p-8 text-sm font-medium text-muted">
                  {t("verifyingSession")}
                </div>
              ) : authState === "offline" ? (
                <div className="flex min-h-[320px] flex-col items-center justify-center rounded-3xl border border-amber-300 bg-amber-50/80 p-8 text-center">
                  <h2 className="text-lg font-bold text-foreground">
                    {t("backendRequiredTitle")}
                  </h2>
                  <p className="mt-1.5 max-w-md text-sm text-muted">
                    {t("backendRequiredBody")}
                  </p>
                  <Link
                    href="/login"
                    className="btn-agri btn-agri-primary mt-5 px-6 py-2.5 text-sm font-semibold text-white"
                  >
                    {tc("goToLogin")}
                  </Link>
                </div>
              ) : (
                children
              )}
            </main>
          </div>
        </div>
      </div>
    </div>
  );
}
