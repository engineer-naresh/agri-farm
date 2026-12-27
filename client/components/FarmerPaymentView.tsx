"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChangeEvent, useEffect, useRef, useState } from "react";
import {
  ApiError,
  BookingApiItem,
  PaymentProviderType,
  PlatformPaymentSettingsApiItem,
  fetchMyBookings,
  fetchPlatformPaymentSettings,
  getPlatformPaymentQrUrl,
  submitBookingPaymentApi,
} from "@/lib/api";
import { ProtectedImage } from "@/components/ProtectedImage";
import { normalizeImageForUpload } from "@/lib/image";

const PROVIDERS: Array<{
  id: PaymentProviderType;
  label: string;
  tagline: string;
  selectedClass: string;
}> = [
  {
    id: "ESEWA",
    label: "eSewa",
    tagline: "Send to admin eSewa",
    selectedClass:
      "border-[#4aa832] bg-[#eef9eb] text-[#286318] ring-4 ring-[#4aa832]/15",
  },
  {
    id: "KHALTI",
    label: "Khalti",
    tagline: "Send to admin Khalti",
    selectedClass:
      "border-[#5c2d91] bg-[#f4eefb] text-[#451d73] ring-4 ring-[#5c2d91]/15",
  },
  {
    id: "QR",
    label: "QR",
    tagline: "Scan admin QR",
    selectedClass:
      "border-primary bg-surface-tint text-primary ring-4 ring-primary/15",
  },
  {
    id: "BANK_TRANSFER",
    label: "Bank",
    tagline: "Bank / ConnectIPS",
    selectedClass:
      "border-sky-600 bg-sky-50 text-sky-900 ring-4 ring-sky-500/15",
  },
];

export function FarmerPaymentView() {
  const searchParams = useSearchParams();
  const bookingIdParam = searchParams.get("bookingId");
  const typeParam =
    searchParams.get("type") === "final" ? "FINAL" : "ADVANCE";
  const isFinal = typeParam === "FINAL";
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [booking, setBooking] = useState<BookingApiItem | null>(null);
  const [settings, setSettings] = useState<PlatformPaymentSettingsApiItem | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [provider, setProvider] = useState<PaymentProviderType>("ESEWA");
  const [referenceId, setReferenceId] = useState("");
  const [screenshot, setScreenshot] = useState<{
    name: string;
    dataUrl: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([fetchMyBookings(), fetchPlatformPaymentSettings()])
      .then(([bookingsRes, settingsRes]) => {
        if (!active) return;
        const match = bookingIdParam
          ? (bookingsRes.bookings.find((b) => b.id === bookingIdParam) ?? null)
          : (bookingsRes.bookings.find((b) =>
              isFinal
                ? b.status === "COMPLETED" && !b.finalConfirmed
                : b.status === "ACCEPTED_AWAITING_ADVANCE" && !b.advancePaid
            ) ?? null);
        setBooking(match);
        setSettings(settingsRes.settings);
        setProvider(settingsRes.settings.receivingMethod);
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

  async function handleFileSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    try {
      const normalized = await normalizeImageForUpload(file);
      setScreenshot(normalized);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not read screenshot file."
      );
    }
  }

  async function handleSubmit() {
    if (!booking) return;
    setError(null);

    if (!screenshot) {
      setError("Please upload your payment confirmation screenshot (PNG or JPEG).");
      return;
    }

    setIsProcessing(true);
    try {
      await submitBookingPaymentApi(booking.id, {
        paymentType: typeParam,
        provider,
        referenceId: referenceId.trim() || undefined,
        screenshot,
      });
      setSubmitted(true);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to submit payment proof."
      );
    } finally {
      setIsProcessing(false);
    }
  }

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
  const currentRejection = isFinal
    ? booking.finalPaymentStatus === "ADMIN_REJECTED"
      ? booking.finalRejectionReason
      : null
    : booking.advancePaymentStatus === "ADMIN_REJECTED"
      ? booking.advanceRejectionReason
      : null;

  if (submitted) {
    return (
      <div className="animate-pop-in mx-auto max-w-lg rounded-3xl border border-emerald-200 bg-emerald-50/75 p-8 text-center">
        <h1 className="text-xl font-extrabold text-foreground">
          Payment Screenshot Submitted
        </h1>
        <p className="mt-2 text-sm text-muted">
          Your <span className="font-semibold text-foreground">{provider}</span> proof for{" "}
          <span className="font-semibold text-foreground">Rs {payAmount}</span> is now{" "}
          <span className="font-semibold text-amber-800">AWAITING ADMIN REVIEW</span>.
        </p>
        <p className="mt-2 text-xs text-muted">
          {isFinal
            ? "Once admin confirms receipt, the admin transfers the technician's share (keeping the platform fee). Your chat remains open."
            : "Once admin confirms receipt and transfers it to the technician, the technician verifies receipt and your consultation chat unlocks."}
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
        <p className="mt-1 text-sm text-muted">
          Send funds to the single official AgriFarm admin account below, then upload your payment screenshot for verification.
        </p>
      </div>

      {currentRejection && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
          <span className="font-bold">Previous screenshot rejected:</span>{" "}
          {currentRejection}. Please upload a valid payment screenshot to retry.
        </div>
      )}

      {/* Single Admin Receiving Account */}
      <section className="rounded-3xl border border-primary/25 bg-surface-tint/45 p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 text-sm">
            <p className="text-xs font-bold uppercase tracking-wide text-primary">
              Official Admin Receiving Account
            </p>
            <p className="text-foreground">
              <span className="font-semibold text-muted">Method:</span>{" "}
              {settings?.receivingMethod ?? "QR"}
            </p>
            <p className="text-foreground">
              <span className="font-semibold text-muted">Account Name:</span>{" "}
              {settings?.accountName ?? "AgriFarm Admin Account"}
            </p>
            <p className="font-mono text-sm font-bold text-foreground">
              {settings?.accountNumber ?? "Configure in Admin Portal"}
            </p>
            {settings?.bankName && (
              <p className="text-xs text-muted">Bank: {settings.bankName}</p>
            )}
          </div>

          {settings?.hasQrImage && (
            <div className="shrink-0 overflow-hidden rounded-2xl border border-border bg-white p-2 shadow-xs">
              <ProtectedImage
                url={getPlatformPaymentQrUrl()}
                alt="Official AgriFarm admin payment QR"
                hasFile={true}
                className="h-32 w-32 object-contain"
                fallbackText="Admin QR"
              />
            </div>
          )}
        </div>
        <p className="mt-3 text-[11px] text-muted">
          For transparency and management, all payments go to this single admin account first—never send money directly to technicians.
        </p>
      </section>

      {/* Booking Summary */}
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

      {/* Method Used */}
      <div>
        <p className="mb-2 text-xs font-semibold text-muted">
          Select the payment method you used
        </p>
        <div role="radiogroup" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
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
                className={`btn-agri flex flex-col items-center justify-center rounded-2xl border-2 px-3 py-3.5 text-center ${
                  isSelected
                    ? item.selectedClass
                    : "btn-agri-outline border-border bg-surface-solid/85 text-foreground hover:border-accent/60"
                }`}
              >
                <span className="text-sm font-extrabold">{item.label}</span>
                <span className="mt-0.5 text-[10px] opacity-80">
                  {item.tagline}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Reference + Screenshot */}
      <div className="space-y-4 rounded-3xl border border-border bg-surface-solid/90 p-5">
        <div>
          <label
            htmlFor="payment-reference"
            className="mb-1.5 block text-xs font-semibold text-muted"
          >
            Transaction Reference / Remarks (optional)
          </label>
          <input
            id="payment-reference"
            type="text"
            value={referenceId}
            onChange={(e) => {
              setReferenceId(e.target.value);
              setError(null);
            }}
            placeholder="e.g. TXN-2026-88412"
            className="w-full rounded-2xl border border-border bg-background/80 px-4 py-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          />
        </div>

        <div>
          <p className="mb-1.5 text-xs font-semibold text-muted">
            Payment Success Screenshot <span className="text-red-600">*</span>
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/jpg,image/webp,.png,.jpg,.jpeg,.webp"
            onChange={handleFileSelected}
            className="sr-only"
          />

          <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-primary/25 bg-surface-tint/35 p-5 text-center">
            {screenshot ? (
              <div className="space-y-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={screenshot.dataUrl}
                  alt="Payment screenshot preview"
                  className="mx-auto max-h-56 rounded-2xl border border-border bg-white object-contain shadow-xs"
                />
                <p className="text-xs font-medium text-foreground">{screenshot.name}</p>
                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-agri btn-agri-outline border border-border bg-surface-solid px-4 py-1.5 text-xs font-semibold text-primary"
                  >
                    Replace
                  </button>
                  <button
                    type="button"
                    onClick={() => setScreenshot(null)}
                    className="text-xs font-semibold text-red-700 underline"
                  >
                    Remove
                  </button>
                </div>
              </div>
            ) : (
              <>
                <p className="text-sm font-semibold text-foreground">
                  Upload your payment screenshot
                </p>
                <p className="mt-1 text-xs text-muted">
                  PNG, JPEG, or WebP · any size, must not exceed 10 MB
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-agri btn-agri-outline mt-3 border border-border bg-surface-solid px-5 py-2 text-xs font-semibold text-primary hover:bg-surface-tint"
                >
                  Choose Screenshot
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700"
        >
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={handleSubmit}
        disabled={isProcessing}
        className="btn-agri btn-agri-primary flex w-full items-center justify-center px-6 py-4 text-sm font-semibold text-white disabled:opacity-70 sm:text-base"
      >
        {isProcessing
          ? "Submitting proof..."
          : `Submit Screenshot for Rs ${payAmount}`}
      </button>
    </div>
  );
}
