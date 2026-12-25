"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ClipboardEvent,
  FormEvent,
  KeyboardEvent,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  PENDING_SIGNUP_KEY,
  PendingSignupDraft,
  maskNepalPhone,
} from "@/lib/auth";
import { ApiError, resendOtpRequest, verifyOtpRequest } from "@/lib/api";

const OTP_LENGTH = 6;
const RESEND_COOLDOWN_SECONDS = 60;

function subscribeStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getPendingSignupSnapshot(): string | null {
  try {
    return window.sessionStorage.getItem(PENDING_SIGNUP_KEY);
  } catch {
    return null;
  }
}

function getServerSnapshot(): string | null {
  return null;
}

function parsePendingSignup(raw: string | null): PendingSignupDraft | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PendingSignupDraft;
  } catch {
    return null;
  }
}

export function OtpVerifyForm() {
  const router = useRouter();
  const rawSignup = useSyncExternalStore(
    subscribeStorage,
    getPendingSignupSnapshot,
    getServerSnapshot
  );
  const pendingSignup = parsePendingSignup(rawSignup);

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [digits, setDigits] = useState<string[]>(() => Array(OTP_LENGTH).fill(""));
  const [secondsLeft, setSecondsLeft] = useState(RESEND_COOLDOWN_SECONDS);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);

  useEffect(() => {
    return () => {
      setIsVerifying(false);
    };
  }, []);

  useEffect(() => {
    if (secondsLeft <= 0 || isVerifying) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [secondsLeft, isVerifying]);

  const code = digits.join("");
  const isComplete = code.length === OTP_LENGTH;
  const isTechnician = pendingSignup?.role === "TECHNICIAN";

  function focusIndex(index: number) {
    const target = inputRefs.current[index];
    if (target) {
      target.focus();
      target.select();
    }
  }

  function handleDigitChange(index: number, rawValue: string) {
    const cleaned = rawValue.replace(/\D/g, "");
    setError(null);
    setInfoMessage(null);

    if (!cleaned) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = "";
        return next;
      });
      return;
    }

    // Handle multi-digit mobile autofill or quick typing
    if (cleaned.length > 1) {
      const slice = cleaned.slice(0, OTP_LENGTH - index).split("");
      setDigits((prev) => {
        const next = [...prev];
        slice.forEach((char, offset) => {
          next[index + offset] = char;
        });
        return next;
      });
      const nextFocus = Math.min(index + slice.length, OTP_LENGTH - 1);
      focusIndex(nextFocus);
      return;
    }

    setDigits((prev) => {
      const next = [...prev];
      next[index] = cleaned;
      return next;
    });

    if (index < OTP_LENGTH - 1) {
      focusIndex(index + 1);
    }
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace") {
      if (digits[index]) {
        setDigits((prev) => {
          const next = [...prev];
          next[index] = "";
          return next;
        });
      } else if (index > 0) {
        focusIndex(index - 1);
        setDigits((prev) => {
          const next = [...prev];
          next[index - 1] = "";
          return next;
        });
      }
      event.preventDefault();
    } else if (event.key === "ArrowLeft" && index > 0) {
      focusIndex(index - 1);
    } else if (event.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      focusIndex(index + 1);
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    event.preventDefault();
    const pasted = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, OTP_LENGTH);
    if (!pasted) return;

    setError(null);
    setInfoMessage(null);
    const next = Array(OTP_LENGTH).fill("");
    pasted.split("").forEach((char, idx) => {
      next[idx] = char;
    });
    setDigits(next);
    focusIndex(Math.min(pasted.length, OTP_LENGTH - 1));
  }

  async function handleResend() {
    if (secondsLeft > 0 || !pendingSignup?.email) return;
    setError(null);
    setInfoMessage(null);
    try {
      await resendOtpRequest(pendingSignup.email);
      setDigits(Array(OTP_LENGTH).fill(""));
      setSecondsLeft(RESEND_COOLDOWN_SECONDS);
      setInfoMessage(
        "A new 6-digit verification code has been generated. Check the backend terminal in dev mode."
      );
      focusIndex(0);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to resend OTP.");
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setInfoMessage(null);

    if (!isComplete) {
      setError("Please enter all 6 digits of your verification code.");
      return;
    }
    if (!pendingSignup?.email) {
      setError("Signup session missing. Please sign up again.");
      return;
    }

    setIsVerifying(true);
    try {
      await verifyOtpRequest({ email: pendingSignup.email, code });
      setIsVerifying(false);
      router.push("/onboarding");
    } catch (err) {
      setIsVerifying(false);
      setError(err instanceof ApiError ? err.message : "Verification failed.");
    }
  }

  const formattedTimer = `00:${String(secondsLeft).padStart(2, "0")}`;

  return (
    <div className="flex flex-col justify-center">
      <div className="mb-6">
        <span className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-surface-tint px-3.5 py-1 text-xs font-semibold text-primary">
          <svg
            aria-hidden="true"
            className="h-3.5 w-3.5 text-accent"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
          {isTechnician ? "Technician Verification" : "Phone Verification"}
        </span>

        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          Verify your phone
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">
          Enter the 6-digit OTP code sent to{" "}
          <span className="font-semibold text-foreground">
            {pendingSignup ? maskNepalPhone(pendingSignup.phone) : "+977-98XXXXXX00"}
          </span>
          .
        </p>

        {pendingSignup?.email && (
          <p className="mt-1 text-xs text-muted">
            Account: <span className="font-semibold text-primary">{pendingSignup.email}</span>
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {/* 6-digit OTP boxes */}
        <div>
          <label className="mb-2.5 block text-xs font-semibold text-muted">
            6-digit verification code
          </label>
          <div className="grid grid-cols-6 gap-2 sm:gap-3">
            {digits.map((digit, index) => (
              <input
                key={index}
                ref={(el) => {
                  inputRefs.current[index] = el;
                }}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete={index === 0 ? "one-time-code" : "off"}
                maxLength={OTP_LENGTH}
                autoFocus={index === 0}
                value={digit}
                aria-label={`OTP digit ${index + 1}`}
                onChange={(e) => handleDigitChange(index, e.target.value)}
                onKeyDown={(e) => handleKeyDown(index, e)}
                onPaste={handlePaste}
                className={`h-12 w-full rounded-2xl border bg-surface-solid/95 text-center text-lg font-bold tracking-tight text-foreground outline-none transition-all sm:h-14 sm:text-xl ${
                  digit
                    ? "border-accent ring-1 ring-accent/25"
                    : "border-border"
                } focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/25`}
              />
            ))}
          </div>
        </div>

        {/* Resend Timer Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-muted">
            {secondsLeft > 0 ? (
              <>
                Code expires soon · Resend in{" "}
                <span className="font-mono font-semibold text-primary">
                  {formattedTimer}
                </span>
              </>
            ) : (
              "Didn't receive the code?"
            )}
          </span>
          <button
            type="button"
            onClick={handleResend}
            disabled={secondsLeft > 0}
            className="btn-agri px-3 py-1 text-xs font-semibold text-primary hover:bg-surface-tint disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent"
          >
            Resend OTP
          </button>
        </div>

        {error && (
          <p
            role="alert"
            className="animate-pop-in rounded-2xl border border-red-200 bg-red-50/95 px-4 py-2.5 text-xs font-medium text-red-700"
          >
            {error}
          </p>
        )}

        {infoMessage && (
          <p
            role="status"
            className="animate-pop-in rounded-2xl border border-accent/35 bg-surface-tint px-4 py-2.5 text-xs font-medium text-primary"
          >
            {infoMessage}
          </p>
        )}

        <button
          type="submit"
          disabled={!isComplete || isVerifying}
          className="btn-agri btn-agri-primary flex w-full items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <span>{isVerifying ? "Verifying..." : "Verify & Continue"}</span>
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

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-xs text-muted">
        <span>Wrong phone number?</span>
        <Link
          href={isTechnician ? "/signup?role=technician" : "/signup"}
          className="btn-agri px-3 py-1 font-semibold text-primary hover:bg-surface-tint"
        >
          Change Phone No
        </Link>
      </div>
    </div>
  );
}
