"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useEffect, useState, useSyncExternalStore } from "react";
import {
  PENDING_DIAGNOSIS_KEY,
  PendingDiagnosisDraft,
  getDashboardPathForRole,
  saveAuthSession,
  savePendingSignup,
} from "@/lib/auth";
import { ApiError, googleAuthRequest, registerRequest } from "@/lib/api";
import {
  GoogleAuthCancelledError,
  requestGoogleAuthCode,
} from "@/lib/google-auth";

const GMAIL_REGEX = /^[^\s@]+@gmail\.com$/i;
const NEPAL_PHONE_REGEX = /^\+977-?\d{10}$/;

function subscribePendingDraft(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getPendingDraftSnapshot(): string | null {
  try {
    return window.sessionStorage.getItem(PENDING_DIAGNOSIS_KEY);
  } catch {
    return null;
  }
}

function getPendingDraftServerSnapshot(): string | null {
  return null;
}

function parseDraft(raw: string | null): PendingDiagnosisDraft | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PendingDiagnosisDraft;
  } catch {
    return null;
  }
}

export function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isTechnician = searchParams.get("role") === "technician";
  const fromDiagnosis = searchParams.get("from") === "diagnosis";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [phone, setPhone] = useState("+977-");
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false);

  useEffect(() => {
    return () => {
      setIsSubmitting(false);
      setIsGoogleSubmitting(false);
    };
  }, []);
  const rawDraft = useSyncExternalStore(
    subscribePendingDraft,
    getPendingDraftSnapshot,
    getPendingDraftServerSnapshot
  );
  const pendingDraft = parseDraft(rawDraft);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setStatusMessage(null);

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      setError("Gmail address is required.");
      return;
    }
    if (!GMAIL_REGEX.test(normalizedEmail)) {
      setError("Only @gmail.com email addresses are allowed.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    const compactPhone = phone.replace(/\s+/g, "");
    if (!NEPAL_PHONE_REGEX.test(compactPhone)) {
      setError("Enter a valid Nepal phone number (+977-XXXXXXXXXX).");
      return;
    }

    const role = isTechnician ? "TECHNICIAN" : "FARMER";
    setIsSubmitting(true);
    try {
      await registerRequest({
        email: normalizedEmail,
        password,
        phone: compactPhone,
        role,
      });

      savePendingSignup({
        email: normalizedEmail,
        phone: compactPhone,
        role,
        sentAt: new Date().toISOString(),
      });

      setIsSubmitting(false);
      router.push("/verify-otp");
    } catch (err) {
      setIsSubmitting(false);
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Could not reach the backend server. Please try again.");
      }
    }
  }

  async function handleGoogleSignup() {
    if (isGoogleSubmitting || isSubmitting) return;
    setError(null);
    setStatusMessage(null);
    setIsGoogleSubmitting(true);

    const role = isTechnician ? "TECHNICIAN" : "FARMER";
    try {
      const code = await requestGoogleAuthCode();
      const { user, isNewUser } = await googleAuthRequest({ code, role });
      saveAuthSession({ email: user.email, role: user.role });

      if (isNewUser) {
        savePendingSignup({
          email: user.email,
          phone: user.phone ?? "",
          role: user.role === "TECHNICIAN" ? "TECHNICIAN" : "FARMER",
          sentAt: new Date().toISOString(),
        });
        setIsGoogleSubmitting(false);
        router.push("/onboarding");
        return;
      }

      setIsGoogleSubmitting(false);
      router.push(getDashboardPathForRole(user.role));
    } catch (err) {
      setIsGoogleSubmitting(false);
      if (err instanceof GoogleAuthCancelledError) {
        return;
      }
      if (err instanceof ApiError) {
        setError(err.message);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Could not continue with Google. Please try again.");
      }
    }
  }

  return (
    <div className="flex flex-col justify-center">
      <div className="mb-5">
        <span className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-surface-tint px-3.5 py-1 text-xs font-semibold text-primary">
          <span className="h-1.5 w-1.5 rounded-full bg-accent" />
          {isTechnician ? "Technician Onboarding" : "Join AgriFarm"}
        </span>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          Create account
        </h1>
        <p className="mt-1.5 text-sm text-muted">
          {isTechnician
            ? "Sign up with your Gmail address. Admin KYC verification follows onboarding."
            : "Use your Gmail account and Nepal phone number to get started."}
        </p>
      </div>

      {(fromDiagnosis || pendingDraft) && (
        <div
          role="status"
          className="animate-pop-in mb-4 rounded-2xl border border-accent/35 bg-surface-tint/85 px-4 py-3 text-xs text-foreground"
        >
          <p className="font-semibold text-primary">
            Diagnosis prompt saved
            {pendingDraft ? ` (${pendingDraft.imageCount} ${pendingDraft.imageCount === 1 ? "photo" : "photos"})` : ""}
          </p>
          {pendingDraft ? (
            <p className="mt-0.5 text-muted">
              {pendingDraft.categoryLabel} — &ldquo;{pendingDraft.description}&rdquo;
            </p>
          ) : (
            <p className="mt-0.5 text-muted">
              Finish signing up to view your AI guidance or book a verified technician.
            </p>
          )}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {/* Email */}
        <div>
          <label
            htmlFor="signup-email"
            className="mb-1.5 block text-xs font-semibold text-muted"
          >
            Email
          </label>
          <input
            id="signup-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setError(null);
            }}
            placeholder="name@gmail.com"
            className="w-full rounded-2xl border border-border bg-surface-solid/95 px-4 py-3 text-sm text-foreground placeholder:text-muted/65 outline-none transition-all focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
          />
          <p className="mt-1 text-[11px] text-muted">
            Required · Only <span className="font-semibold text-primary">@gmail.com</span> addresses are allowed.
          </p>
        </div>

        {/* Password */}
        <div>
          <label
            htmlFor="signup-password"
            className="mb-1.5 block text-xs font-semibold text-muted"
          >
            Password
          </label>
          <input
            id="signup-password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setError(null);
            }}
            placeholder="At least 8 characters"
            className="w-full rounded-2xl border border-border bg-surface-solid/95 px-4 py-3 text-sm text-foreground placeholder:text-muted/65 outline-none transition-all focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
          />
          <div className="mt-1.5 flex justify-end">
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-pressed={showPassword}
              className="btn-agri px-2.5 py-0.5 text-xs font-semibold text-primary hover:bg-surface-tint"
            >
              {showPassword ? "Hide Password" : "Show Password"}
            </button>
          </div>
        </div>

        {/* Phone No (OTP) */}
        <div>
          <label
            htmlFor="signup-phone"
            className="mb-1.5 block text-xs font-semibold text-muted"
          >
            Phone No (OTP)
          </label>
          <input
            id="signup-phone"
            type="tel"
            autoComplete="tel"
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              setError(null);
            }}
            placeholder="+977-XXXXXXXXXX"
            className="w-full rounded-2xl border border-border bg-surface-solid/95 px-4 py-3 text-sm text-foreground placeholder:text-muted/65 outline-none transition-all focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
          />
        </div>

        {error && (
          <p
            role="alert"
            className="animate-pop-in rounded-2xl border border-red-200 bg-red-50/95 px-4 py-2.5 text-xs font-medium text-red-700"
          >
            {error}
          </p>
        )}

        {statusMessage && (
          <p
            role="status"
            className="animate-pop-in rounded-2xl border border-accent/35 bg-surface-tint px-4 py-2.5 text-xs font-medium text-primary"
          >
            {statusMessage}
          </p>
        )}

        {/* Primary Sign Up button */}
        <button
          type="submit"
          disabled={isSubmitting}
          className="btn-agri btn-agri-primary flex w-full items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <span>{isSubmitting ? "Sending OTP..." : "Sign Up"}</span>
          <svg
            aria-hidden="true"
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M5 12h14" />
            <path d="m12 5 7 7-7 7" />
          </svg>
        </button>
      </form>

      {/* Or Divider */}
      <div className="my-4 flex items-center gap-3">
        <span className="h-px flex-1 bg-border" />
        <span className="text-xs font-semibold uppercase tracking-wider text-muted">
          Or
        </span>
        <span className="h-px flex-1 bg-border" />
      </div>

      {/* Continue with Google */}
      <button
        type="button"
        onClick={handleGoogleSignup}
        disabled={isGoogleSubmitting || isSubmitting}
        className="btn-agri btn-agri-outline flex w-full items-center justify-center gap-2.5 border border-border bg-surface-solid px-6 py-3 text-sm font-semibold text-foreground hover:border-primary/40 hover:bg-surface-tint/60 disabled:cursor-not-allowed disabled:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        <svg aria-hidden="true" className="h-4 w-4" viewBox="0 0 24 24">
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.09a6.97 6.97 0 0 1 0-4.18V7.07H2.18A10.97 10.97 0 0 0 1 12c0 1.77.42 3.45 1.18 4.93l3.66-2.84Z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53Z"
          />
        </svg>
        <span>
          {isGoogleSubmitting ? "Connecting to Google..." : "Continue with Google"}
        </span>
      </button>

      {/* Footer login link */}
      <p className="mt-5 text-center text-sm text-muted">
        Have an account?{" "}
        <Link
          href="/login"
          className="font-semibold text-primary underline-offset-4 hover:underline"
        >
          Login
        </Link>
      </p>
    </div>
  );
}
