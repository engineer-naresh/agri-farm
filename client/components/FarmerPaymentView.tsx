"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ApiError,
  BookingApiItem,
  fetchMyBookings,
  payBookingApi,
} from "@/lib/api";

type PaymentProvider = "ESEWA" | "KHALTI" | "QR";

const PROVIDERS: Array<{
  id: PaymentProvider;
  label: string;
  tagline: string;
  selectedClass: string;
}> = [
  {
    id: "ESEWA",
    label: "eSewa",
    tagline: "Instant verification",
    selectedClass:
      "border-[#4aa832] bg-[#eef9eb] text-[#286318] ring-4 ring-[#4aa832]/15",
  },
  {
    id: "KHALTI",
    label: "Khalti",
    tagline: "Digital wallet",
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
    searchParams.get("type") === "final" ? "FINAL" : "ADVANCE";
  const isFinal = typeParam === "FINAL";

  const [booking, setBooking] = useState<BookingApiItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [provider, setProvider] = useState<PaymentProvider>("ESEWA");
  const [qrReference, setQrReference] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [qrSubmitted, setQrSubmitted] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    let active = true;
    fetchMyBookings()
      .then((res) => {
        if (!active) return;
        const match = bookingIdParam
          ? (res.bookings.find((b) => b.id === bookingIdParam) ?? null)
          : (res.bookings.find((b) =>
              isFinal
                ? b.status === "COMPLETED" && !b.finalPaid
                : b.status === "ACCEPTED_AWAITING_ADVANCE" && !b.advancePaid
            ) ?? null);
        setBooking(match);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof ApiError
            ? err.message
            : "Please log in as a Farmer to pay."
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bookingIdParam, isFinal]);

  if (loading) {
    return <div className="h-72 animate-pulse rounded-3xl bg-surface-tint" />;
  }

  if (!booking) {
    return (
      <div className="rounded-3xl border border-dashed border-border bg-surface-solid/85 p-10 text-center">
        <h1 className="text-xl font-bold text-foreground">
          No booking found for payment
        </h1>
        <p className="mt-2 text-sm text-muted">
          {error ?? "Choose an accepted or completed booking from My Bookings."}
        </p>
        <Link
          href="/dashboard/farmer/bookings"
          className="btn-agri btn-agri-primary mt-5 inline-flex px-6 py-3 text-sm font-semibold text-white"
        >
          Go to My Bookings
        </Link>
      </div>
    );
  }

  const payAmount = isFinal ? booking.finalAmount : booking.advanceAmount;
  const percentLabel = isFinal ? "80%" : "20%";
  const selectedProviderLabel =
    PROVIDERS.find((p) => p.id === provider)?.label ?? "eSewa";

  async function handlePay() {
    if (!booking) return;
    setError(null);

    if (provider === "QR" && !qrReference.trim()) {
      setError("Please enter your QR transaction reference code.");
      return;
    }

    setIsProcessing(true);
    try {
      const res = await payBookingApi(booking.id, {
        paymentType: typeParam,
        provider,
        referenceId: provider === "QR" ? qrReference.trim() : undefined,
      });

      if (res.provider === "QR") {
        setQrSubmitted(true);
        return;
      }

      if (isFinal) {
        router.push("/dashboard/farmer/bookings");
      } else {
        router.push(
          `/dashboard/farmer/chats?bookingId=${encodeURIComponent(booking.id)}`
        );
      }
    } catch (err) {
      setIsProcessing(false);
      setError(
        err instanceof ApiError ? err.message : "Payment failed. Try again."
      );
    }
  }

  if (qrSubmitted) {
    return (
      <div className="animate-pop-in mx-auto max-w-lg rounded-3xl border border-amber-200 bg-amber-50/75 p-8 text-center">
        <h1 className="text-xl font-extrabold text-foreground">
          QR Reference Submitted
        </h1>
        <p className="mt-2 text-sm text-muted">
          Reference <span className="font-mono font-semibold text-foreground">{qrReference.trim()}</span> is saved in Supabase as <span className="font-semibold text-amber-800">PENDING</span>. An admin can now verify it on <span className="font-semibold">/dashboard/admin/records?tab=payments</span>.
        </p>
        <Link
          href="/dashboard/farmer/bookings"
          className="btn-agri btn-agri-primary mt-6 inline-flex px-6 py-3 text-sm font-semibold text-white"
        >
          Back to My Bookings
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <span className="inline-flex items-center rounded-full border border-accent/30 bg-surface-tint px-3 py-0.5 text-xs font-semibold text-primary">
          {isFinal ? "Final Settlement (80%)" : "Advance Installment (20%)"}
        </span>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          {isFinal ? "Final Payment" : "Advance Payment"}
        </h1>
      </div>

      <section className="rounded-3xl border border-border bg-surface-solid/95 p-5 shadow-xs sm:p-6">
        <p className="font-mono text-xs font-semibold text-muted">
          Booking: <span className="text-foreground">{booking.id.slice(0, 8)}</span>
        </p>
        <p className="mt-3 text-sm text-foreground">
          <span className="font-semibold text-muted">Technician:</span>{" "}
          {booking.technicianName}
        </p>
        <p className="mt-1 text-sm text-foreground">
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
      </section>

      <div role="radiogroup" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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
                  : "btn-agri-outline border-border bg-surface-solid/85 text-foreground hover:border-accent/60"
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

      {provider === "QR" && (
        <div className="rounded-3xl border border-border bg-surface-solid/90 p-5">
          <label
            htmlFor="qr-reference"
            className="mb-1.5 block text-xs font-semibold text-muted"
          >
            Transaction Reference Code (manual admin verification required)
          </label>
          <input
            id="qr-reference"
            type="text"
            value={qrReference}
            onChange={(e) => {
              setQrReference(e.target.value);
              setError(null);
            }}
            placeholder="e.g. QR-2026-88412"
            className="w-full rounded-2xl border border-border bg-background/80 px-4 py-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={handlePay}
        disabled={isProcessing}
        className="btn-agri btn-agri-primary flex w-full items-center justify-center px-6 py-4 text-sm font-semibold text-white disabled:opacity-70 sm:text-base"
      >
        {isProcessing
          ? "Processing..."
          : provider === "QR"
            ? "Submit QR Reference"
            : `Pay with ${selectedProviderLabel}`}
      </button>
    </div>
  );
}
