"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import {
  AUTH_SESSION_KEY,
  PENDING_DIAGNOSIS_KEY,
  PendingDiagnosisDraft,
  UserRole,
  clearAuthSession,
  getAuthSession,
} from "@/lib/auth";

function subscribeStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getAuthSnapshot(): string | null {
  try {
    return window.localStorage.getItem(AUTH_SESSION_KEY);
  } catch {
    return null;
  }
}

function getDiagnosisSnapshot(): string | null {
  try {
    return window.sessionStorage.getItem(PENDING_DIAGNOSIS_KEY);
  } catch {
    return null;
  }
}

function getServerSnapshot(): string | null {
  return null;
}

const ROLE_COPY: Record<
  UserRole,
  { badge: string; title: string; subtitle: string; badgeClass: string }
> = {
  FARMER: {
    badge: "Farmer Dashboard",
    title: "Welcome back, Farmer",
    subtitle:
      "Submit crop or animal photos for AI guidance, browse approved technicians, and manage your consultations and payments.",
    badgeClass: "border-accent/30 bg-surface-tint text-primary",
  },
  TECHNICIAN: {
    badge: "Technician Dashboard · Pending KYC",
    title: "Welcome back, Technician",
    subtitle:
      "Complete your profile and KYC verification to appear in farmer searches, accept bookings, chat, and track completed cases.",
    badgeClass: "border-harvest/35 bg-amber-50 text-amber-800",
  },
  ADMIN: {
    badge: "Admin Dashboard",
    title: "Platform Operations",
    subtitle:
      "Review pending technician KYC submissions, manage approvals/suspensions, verify QR payments, and monitor platform analytics.",
    badgeClass: "border-primary/30 bg-surface-tint text-primary",
  },
};

export function RoleDashboardView({ expectedRole }: { expectedRole: UserRole }) {
  const rawAuth = useSyncExternalStore(
    subscribeStorage,
    getAuthSnapshot,
    getServerSnapshot
  );
  const rawDiagnosis = useSyncExternalStore(
    subscribeStorage,
    getDiagnosisSnapshot,
    getServerSnapshot
  );

  const session = rawAuth ? getAuthSession() : null;
  let pendingDiagnosis: PendingDiagnosisDraft | null = null;
  if (rawDiagnosis) {
    try {
      pendingDiagnosis = JSON.parse(rawDiagnosis) as PendingDiagnosisDraft;
    } catch {
      pendingDiagnosis = null;
    }
  }

  const copy = ROLE_COPY[expectedRole];

  function handleLogout() {
    clearAuthSession();
    window.location.assign("/login");
  }

  return (
    <div className="agri-contour-bg min-h-screen px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl">
        {/* Top Bar */}
        <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="btn-agri inline-flex shrink-0 items-center gap-2 whitespace-nowrap px-1.5 py-1 text-foreground sm:gap-2.5 sm:px-2"
          >
            <span className="flex h-9 w-9 shrink-0 aspect-square items-center justify-center rounded-full bg-gradient-to-br from-accent to-primary text-white shadow-sm">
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
            <Link
              href="/"
              className="btn-agri btn-agri-outline border border-border bg-surface-solid/90 px-4 py-2 text-xs font-semibold text-foreground hover:bg-surface-tint hover:text-primary"
            >
              Home
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="btn-agri btn-agri-outline border border-border bg-surface-solid/90 px-4 py-2 text-xs font-semibold text-muted hover:border-red-200 hover:bg-red-50 hover:text-red-700"
            >
              Logout
            </button>
          </div>
        </header>

        {/* Main Card */}
        <div className="agri-card rounded-[2rem] p-6 sm:p-10">
          <span
            className={`inline-flex items-center rounded-full border px-3.5 py-1 text-xs font-semibold ${copy.badgeClass}`}
          >
            {copy.badge}
          </span>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {copy.title}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
            {copy.subtitle}
          </p>

          {session ? (
            <p className="mt-3 text-xs text-muted">
              Signed in as{" "}
              <span className="font-semibold text-primary">{session.email}</span>{" "}
              ({session.role})
            </p>
          ) : (
            <p className="mt-3 text-xs text-muted">
              Preview view — sign in on{" "}
              <Link href="/login" className="font-semibold text-primary underline">
                /login
              </Link>{" "}
              to test role-based routing.
            </p>
          )}

          {expectedRole === "FARMER" && pendingDiagnosis && (
            <div className="animate-pop-in mt-6 rounded-2xl border border-accent/35 bg-surface-tint p-4 text-sm">
              <p className="font-semibold text-primary">
                Saved Diagnosis Prompt ({pendingDiagnosis.imageCount}{" "}
                {pendingDiagnosis.imageCount === 1 ? "photo" : "photos"})
              </p>
              <p className="mt-1 text-xs text-muted">
                {pendingDiagnosis.categoryLabel} — &ldquo;{pendingDiagnosis.description}&rdquo;
              </p>
            </div>
          )}

          <div className="mt-8 rounded-2xl border border-dashed border-border bg-background/60 p-5 text-xs text-muted">
            Dashboard modules for <span className="font-semibold text-foreground">{expectedRole}</span> will be populated next when backend APIs are connected.
          </div>
        </div>
      </div>
    </div>
  );
}
