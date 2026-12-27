"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState, useSyncExternalStore } from "react";
import {
  PENDING_SIGNUP_KEY,
  PendingSignupDraft,
  clearPendingSignup,
  getDashboardPathForRole,
  saveAuthSession,
} from "@/lib/auth";
import { ApiError, onboardingRoleRequest } from "@/lib/api";

type OnboardingRole = "FARMER" | "TECHNICIAN";

function subscribeStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getSignupSnapshot(): string | null {
  try {
    return window.sessionStorage.getItem(PENDING_SIGNUP_KEY);
  } catch {
    return null;
  }
}

function getServerSnapshot(): string | null {
  return null;
}

function parseJson<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

const ROLE_OPTIONS: Array<{
  role: OnboardingRole;
  title: string;
  description: string;
  badge?: string;
  avatarBg: string;
  icon: React.ReactNode;
}> = [
  {
    role: "FARMER",
    title: "Farmer",
    description: "Describe problems, Book Technicians",
    badge: "Default",
    avatarBg: "bg-gradient-to-br from-[#2d854e] to-[#174a2d] text-[#f0f9ee]",
    icon: (
      <svg
        aria-hidden="true"
        className="h-12 w-12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 22V10" />
        <path d="M12 10C12 5.5 8 3 3.5 3 3.5 7.5 6.5 10.5 12 10Z" />
        <path d="M12 12c0-4.5 4-7 8.5-7 0 4.5-3 7.5-8.5 7Z" />
        <path d="M7 22h10" />
      </svg>
    ),
  },
  {
    role: "TECHNICIAN",
    title: "Technician",
    description: "Get Verified, Receive bookings, Give solutions",
    avatarBg: "bg-gradient-to-br from-[#c98e2c] to-[#8a5b14] text-[#fdf9f0]",
    icon: (
      <svg
        aria-hidden="true"
        className="h-12 w-12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        <path d="m9 12 2 2 4-4" />
      </svg>
    ),
  },
];

export function OnboardingRoleSelector() {
  const t = useTranslations("onboarding");
  const router = useRouter();
  const rawSignup = useSyncExternalStore(
    subscribeStorage,
    getSignupSnapshot,
    getServerSnapshot
  );

  const pendingSignup = parseJson<PendingSignupDraft>(rawSignup);

  const [manualRole, setManualRole] = useState<OnboardingRole | null>(null);
  const [isContinuing, setIsContinuing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      setIsContinuing(false);
    };
  }, []);

  const selectedRole: OnboardingRole =
    manualRole ?? pendingSignup?.role ?? "FARMER";

  async function handleContinue() {
    setError(null);
    setIsContinuing(true);
    try {
      const user = await onboardingRoleRequest(selectedRole);
      saveAuthSession({ email: user.email, role: user.role });
      clearPendingSignup();
      setIsContinuing(false);
      router.push(
        user.role === "FARMER"
          ? "/dashboard/farmer/profile"
          : user.role === "TECHNICIAN"
            ? "/dashboard/technician/verification"
            : getDashboardPathForRole(user.role)
      );
    } catch (err) {
      setIsContinuing(false);
      setError(
        err instanceof ApiError
          ? err.message
          : t("errSaveRole")
      );
    }
  }

  return (
    <div className="flex flex-col items-center">
      {/* Header */}
      <div className="mb-8 text-center">
        <span className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-surface-tint px-3.5 py-1 text-xs font-semibold text-primary">
          <span className="h-1.5 w-1.5 rounded-full bg-accent" />
          {t("stepBadge")}
        </span>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          {t("title")}
        </h1>
        <p className="mt-1.5 text-sm text-muted">
          {t("subtitle")}
          {pendingSignup?.email && (
            <>
              {" "}
              {t("signedInAs")}{" "}
              <span className="font-semibold text-primary">
                {pendingSignup.email}
              </span>
              .
            </>
          )}
        </p>
      </div>

      {/* Role Cards Grid */}
      <div
        role="radiogroup"
        aria-label={t("roleGroupLabel")}
        className="grid w-full max-w-3xl grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6"
      >
        {ROLE_OPTIONS.map((option) => {
          const isSelected = selectedRole === option.role;
          return (
            <button
              key={option.role}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => setManualRole(option.role)}
              className={`group relative flex flex-col items-center rounded-3xl border-2 px-6 py-9 text-center transition-all duration-200 cursor-pointer active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                isSelected
                  ? "border-primary bg-surface-solid shadow-[0_18px_40px_-20px_rgba(27,94,56,0.45)] ring-4 ring-primary/10"
                  : "border-border bg-surface-solid/75 hover:-translate-y-1 hover:border-accent/60 hover:bg-surface-solid hover:shadow-md"
              }`}
            >
              {/* Selected Check Mark */}
              <span
                aria-hidden="true"
                className={`absolute right-4 top-4 flex h-7 w-7 items-center justify-center rounded-full border transition-all ${
                  isSelected
                    ? "scale-100 border-primary bg-primary text-white"
                    : "scale-90 border-border bg-background text-transparent"
                }`}
              >
                <svg
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.75"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </span>

              {/* Circular Image / Icon */}
              <span
                className={`flex h-24 w-24 items-center justify-center rounded-full border-4 border-white shadow-md ring-2 transition-transform duration-200 group-hover:scale-105 ${
                  option.avatarBg
                } ${isSelected ? "ring-accent/40" : "ring-border"}`}
              >
                {option.icon}
              </span>

              <h2 className="mt-5 text-xl font-bold tracking-tight text-foreground">
                {option.role === "FARMER" ? t("farmerTitle") : t("technicianTitle")}
              </h2>
              <p className="mt-2 max-w-[230px] text-sm leading-relaxed text-muted">
                {option.role === "FARMER" ? t("farmerDesc") : t("technicianDesc")}
              </p>

              {option.badge && (
                <span className="mt-4 inline-flex items-center rounded-full border border-accent/30 bg-surface-tint px-3 py-0.5 text-[11px] font-semibold text-primary">
                  {t("farmerBadge")}
                </span>
              )}
              {option.role === "TECHNICIAN" && (
                <span className="mt-4 inline-flex items-center rounded-full border border-harvest/35 bg-amber-50 px-3 py-0.5 text-[11px] font-semibold text-amber-800">
                  {t("technicianBadge")}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Full-width Continue CTA bar matching wireframe */}
      <div className="mt-8 w-full max-w-3xl space-y-3">
        {error && (
          <p
            role="alert"
            className="animate-pop-in rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-center text-xs font-medium text-red-700"
          >
            {error}
          </p>
        )}
        <button
          type="button"
          onClick={handleContinue}
          disabled={isContinuing}
          className="btn-agri btn-agri-primary flex w-full items-center justify-between px-6 py-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-75 sm:px-8 sm:text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <span className="hidden sm:inline-block sm:w-20" aria-hidden="true" />
          <span className="inline-flex flex-1 items-center justify-center gap-2 sm:flex-none">
            <span>
              {isContinuing
                ? t("opening")
                : selectedRole === "FARMER"
                  ? t("continueAsFarmer")
                  : t("continueAsTechnician")}
            </span>
            <svg
              aria-hidden="true"
              className="h-4 w-4"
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
          </span>
          <span className="inline-flex items-center justify-center rounded-full border border-white/30 bg-white/15 px-3 py-0.5 text-xs font-semibold text-emerald-50 backdrop-blur-xs">
            {selectedRole === "FARMER" ? t("farmerBadge") : t("pendingKyc")}
          </span>
        </button>
      </div>
    </div>
  );
}
