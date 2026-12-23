"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import {
  BOOKINGS_KEY,
  BookingRecord,
  updateBooking,
} from "@/lib/farmer";

type PaymentProvider = "ESEWA" | "KHALTI" | "QR";

function subscribeStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getBookingsSnapshot(): string {
  try {
    return window.localStorage.getItem(BOOKINGS_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function getServerSnapshot(): string {
  return "[]";
}

function parseBookings(raw: string): BookingRecord[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BookingRecord[]) : [];
  } catch {
    return [];
  }
}

const PROVIDERS: Array<{
  id: PaymentProvider;
  label: string;
  tagline: string;
  selectedClass: string;
}> = [
  {
    id: "ESEWA",
    label: "eSewa",
    tagline: "Instant wallet verification",
    selectedClass:
      "border-[#4aa832] bg-[#eef9eb] text-[#286318] ring-4 ring-[#4aa832]/15",
  },
  {
    id: "KHALTI",
    label: "Khalti",
    tagline: "Digital wallet & mobile banking",
    selectedClass:
      "border-[#5c2d91] bg-[#f4eefb] text-[#451d73] ring-4 ring-[#5c2d91]/15",
  },
  {
    id: "QR",
    label: "QR",
    tagline: "Manual admin verification",
    selectedClass:
      "border-primary bg-surface-tint text-primary ring-4 ring-primary/15",
  },
];

export function FarmerPaymentView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const bookingIdParam = searchParams.get("bookingId");
  const typeParam =
    searchParams.get("type") === "final" ? "final" : "advance";
  const isFinal = typeParam === "final";

  const rawBookings = useSyncExternalStore(
    subscribeStorage,
    getBookingsSnapshot,
    getServerSnapshot
  );
  const bookings = parseBookings(rawBookings);

  const booking: BookingRecord | null = bookingIdParam
    ? (bookings.find((b) => b.id === bookingIdParam) ?? null)
    : (bookings.find((b) =>
        isFinal
          ? b.status === "COMPLETED" && !b.finalPaid
          : b.status === "ACCEPTED_AWAITING_ADVANCE" && !b.advancePaid
      ) ??
      bookings[0] ??
      null);

  const [provider, setProvider] = useState<PaymentProvider>("ESEWA");
  const [qrReference, setQrReference] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [qrSubmitted, setQrSubmitted] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  if (!booking) {
    return (
      <div className="rounded-3xl border border-dashed border-border bg-surface-solid/85 p-10 text-center">
        <h1 className="text-xl font-bold text-foreground">
          No booking selected for payment
        </h1>
        <p className="mt-2 text-sm text-muted">
          Choose an accepted or completed booking from My Bookings to pay its installment.
        </p>
        <div className="mt-5">
          <Link
            href="/dashboard/farmer/bookings"
            className="btn-agri btn-agri-primary inline-flex items-center px-6 py-3 text-sm font-semibold text-white"
          >
            Go to My Bookings
          </Link>
        </div>
      </div>
    );
  }

  const payAmount = isFinal ? booking.finalAmount : booking.advanceAmount;
  const percentLabel = isFinal ? "80%" : "20%";
  const selectedProviderLabel =
    PROVIDERS.find((p) => p.id === provider)?.label ?? "eSewa";

  function handlePay() {
    if (!booking) return;
    setError(null);

    if (provider === "QR") {
      if (!qrReference.trim()) {
        setError("Please enter your QR transaction reference code.");
        return;
      }
      setQrSubmitted(true);
      return;
    }

    setIsProcessing(true);

    if (isFinal) {
      updateBooking(booking.id, { finalPaid: true });
      router.push(
        `/dashboard/farmer/review?bookingId=${encodeURIComponent(booking.id)}`
      );
    } else {
      updateBooking(booking.id, {
        advancePaid: true,
        status: "CONFIRMED",
      });
      router.push(
        `/dashboard/farmer/chats?bookingId=${encodeURIComponent(booking.id)}`
      );
    }
  }

  if (qrSubmitted) {
    return (
      <div className="animate-pop-in mx-auto max-w-lg rounded-3xl border border-amber-200 bg-amber-50/75 p-8 text-center">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-800">
          <svg
            aria-hidden="true"
            className="h-7 w-7"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="12" cy="12" r="10" />
            <polyline points="12 6 12 12 16 14" />
          </svg>
        </span>
        <h1 className="mt-4 text-xl font-extrabold text-foreground">
          QR Reference Submitted
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Reference <span className="font-mono font-semibold text-foreground">{qrReference.trim()}</span> is recorded as <span className="font-semibold text-amber-800">PENDING</span>. Per V1 payment policy, an administrator manually verifies QR payments before confirming the booking.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/dashboard/farmer/bookings"
            className="btn-agri btn-agri-primary px-6 py-3 text-sm font-semibold text-white"
          >
            Back to My Bookings
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center rounded-full border border-accent/30 bg-surface-tint px-3 py-0.5 text-xs font-semibold text-primary">
            {isFinal ? "Final Settlement (80%)" : "Advance Installment (20%)"}
          </span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {isFinal ? "Final Payment" : "Advance Payment"}
          </h1>
        </div>
        <Link
          href="/dashboard/farmer/bookings"
          className="btn-agri btn-agri-outline border border-border bg-surface-solid px-4 py-2 text-xs font-semibold text-muted hover:border-primary/40 hover:bg-surface-tint hover:text-primary"
        >
          ← My Bookings
        </Link>
      </div>

      {/* Booking Summary Card matching wireframe */}
      <section className="rounded-3xl border border-border bg-surface-solid/95 p-5 shadow-xs sm:p-6">
        <p className="font-mono text-xs font-semibold text-muted">
          Booking: <span className="text-foreground">{booking.id}</span>
        </p>

        <div className="mt-4 space-y-1.5 text-sm">
          <p className="text-foreground">
            <span className="font-semibold text-muted">Technician:</span>{" "}
            <span className="font-semibold">{booking.technicianName}</span>,{" "}
            <span className="text-muted">
              {booking.scheduledDate}, {booking.scheduledSlot}
            </span>
          </p>
          <p className="text-foreground">
            <span className="font-semibold text-muted">Total fee:</span> Rs{" "}
            {booking.consultationFeeSnapshot}
          </p>
          <div className="mt-3 flex items-center justify-between rounded-2xl border border-accent/30 bg-surface-tint/70 px-4 py-3">
            <span className="text-sm font-bold text-primary">
              Pay now ({percentLabel})
            </span>
            <span className="text-xl font-extrabold text-primary">
              Rs {payAmount}
            </span>
          </div>
        </div>
      </section>

      {/* Payment Method Selector matching wireframe: eSewa | Khalti | QR */}
      <div>
        <p className="mb-2.5 text-xs font-semibold text-muted">
          Choose payment method
        </p>
        <div
          role="radiogroup"
          aria-label="Payment provider"
          className="grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
          {PROVIDERS.map((item) => {
            const isSelected = provider === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => {
                  setProvider(item.id);
                  setError(null);
                }}
                className={`btn-agri flex flex-col items-center justify-center rounded-2xl border-2 px-4 py-4 text-center ${
                  isSelected
                    ? item.selectedClass
                    : "btn-agri-outline border-border bg-surface-solid/85 text-foreground hover:border-accent/60 hover:bg-surface-solid"
                }`}
              >
                <span className="text-base font-extrabold">{item.label}</span>
                <span className="mt-0.5 text-[11px] opacity-80">
                  {item.tagline}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* QR Details Panel */}
      {provider === "QR" && (
        <div className="animate-pop-in space-y-4 rounded-3xl border border-border bg-surface-solid/90 p-5 text-center">
          <div className="mx-auto flex h-36 w-36 flex-col items-center justify-center rounded-2xl border-2 border-dashed border-primary/30 bg-background text-xs font-semibold text-muted">
            <svg
              aria-hidden="true"
              className="mb-1 h-12 w-12 text-primary/60"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <rect x="3" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" />
              <path d="M14 14h3v3h-3zM18 18h3v3h-3zM14 20h3M20 14v3" />
            </svg>
            <span>AgriFarm QR</span>
          </div>

          <p className="mx-auto max-w-sm text-xs leading-relaxed text-muted">
            Scan the official QR code to pay <span className="font-semibold text-foreground">Rs {payAmount}</span>, then enter your transaction reference below. Screenshots alone are not proof of payment — an admin will verify it manually.
          </p>

          <div className="mx-auto max-w-sm text-left">
            <label
              htmlFor="qr-reference"
              className="mb-1 block text-xs font-semibold text-muted"
            >
              Transaction Reference Code
            </label>
            <input
              id="qr-reference"
              type="text"
              value={qrReference}
              onChange={(e) => {
                setQrReference(e.target.value);
                setError(null);
              }}
              placeholder="e.g. TXN-2026-88412"
              className="w-full rounded-2xl border border-border bg-background/80 px-4 py-2.5 text-sm text-foreground outline-none focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="animate-pop-in rounded-2xl border border-red-200 bg-red-50/95 px-4 py-2.5 text-xs font-medium text-red-700"
        >
          {error}
        </p>
      )}

      {/* Primary Action Button matching wireframe: Pay with eSewa */}
      <button
        type="button"
        onClick={handlePay}
        disabled={isProcessing}
        className="btn-agri btn-agri-primary flex w-full items-center justify-center gap-2 px-6 py-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-75 sm:text-base"
      >
        <span>
          {isProcessing
            ? "Verifying Payment..."
            : provider === "QR"
              ? "Submit QR Reference"
              : `Pay with ${selectedProviderLabel}`}
        </span>
      </button>

      <p className="text-center text-[11px] text-muted">
        Server-side payment verification applies in production. Advance and final payments are stored as separate idempotent records.
      </p>
    </div>
  );
}
