"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ApiError,
  BookingApiItem,
  acceptBookingApi,
  fetchMyBookings,
  rejectBookingApi,
} from "@/lib/api";

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function TechnicianRequestDetailView({
  requestId,
}: {
  requestId: string;
}) {
  const router = useRouter();
  const [booking, setBooking] = useState<BookingApiItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    fetchMyBookings()
      .then((res) => {
        if (!active) return;
        setBooking(res.bookings.find((b) => b.id === requestId) ?? null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof ApiError ? err.message : "Failed to load booking."
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [requestId]);

  async function handleAccept() {
    if (!booking) return;
    setBusy(true);
    setError(null);
    try {
      await acceptBookingApi(booking.id);
      setBooking({ ...booking, status: "ACCEPTED_AWAITING_ADVANCE" });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to accept.");
    } finally {
      setBusy(false);
    }
  }

  async function handleReject() {
    if (!booking) return;
    setBusy(true);
    setError(null);
    try {
      await rejectBookingApi(booking.id);
      router.push("/dashboard/technician");
    } catch (err) {
      setBusy(false);
      setError(err instanceof ApiError ? err.message : "Failed to reject.");
    }
  }

  if (loading) {
    return <div className="h-72 animate-pulse rounded-3xl bg-surface-tint" />;
  }

  if (!booking) {
    return (
      <div className="rounded-3xl border border-dashed border-border bg-surface-solid/85 p-10 text-center">
        <h1 className="text-xl font-bold text-foreground">
          Booking request not found
        </h1>
        <Link
          href="/dashboard/technician"
          className="btn-agri btn-agri-primary mt-5 inline-flex px-6 py-3 text-sm font-semibold text-white"
        >
          Back to Dashboard
        </Link>
      </div>
    );
  }

  const isPending = booking.status === "PENDING_TECHNICIAN";
  const isConfirmed =
    booking.status === "CONFIRMED" || booking.status === "IN_PROGRESS";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          Booking Request
        </h1>
        <Link
          href="/dashboard/technician"
          className="btn-agri btn-agri-outline border border-border bg-surface-solid px-4 py-2 text-xs font-semibold text-muted hover:text-primary"
        >
          ← Back to Dashboard
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="flex min-h-[260px] flex-col items-center justify-center rounded-3xl border border-border bg-surface-tint/55 p-6 text-center">
          <p className="text-sm font-bold text-foreground">Max 5 photos</p>
          <p className="mt-1 text-xs text-muted">
            (Image uploads wire in with Supabase Storage next)
          </p>
        </div>

        <div className="flex flex-col gap-4">
          <section className="rounded-3xl border border-border bg-surface-solid/95 p-6 shadow-xs">
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="inline font-bold text-foreground">Farmer: </dt>
                <dd className="inline text-muted">
                  {booking.farmerName}, {booking.farmerDistrict}
                </dd>
              </div>
              <div>
                <dt className="font-bold text-foreground">Description / Note:</dt>
                <dd className="mt-0.5 text-muted">
                  {booking.farmerNote || "No extra note provided."}
                </dd>
              </div>
              <div>
                <dt className="inline font-bold text-foreground">Schedule: </dt>
                <dd className="inline text-muted">
                  {formatDate(booking.scheduledStartAt)}
                </dd>
              </div>
              <div>
                <dt className="inline font-bold text-foreground">Fee: </dt>
                <dd className="inline font-bold text-foreground">
                  Rs {booking.consultationFeeSnapshot}
                </dd>
                <p className="mt-0.5 text-xs text-muted">
                  Advance 20%: Rs {booking.advanceAmount} · Final 80%: Rs{" "}
                  {booking.finalAmount}
                </p>
              </div>
            </dl>
          </section>

          {error && (
            <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          {isPending && (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={handleReject}
                className="btn-agri btn-agri-outline border-2 border-border bg-surface-solid px-5 py-3.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
              >
                Reject
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleAccept}
                className="btn-agri btn-agri-primary px-5 py-3.5 text-sm font-semibold text-white disabled:opacity-60"
              >
                Accept
              </button>
            </div>
          )}

          {booking.status === "ACCEPTED_AWAITING_ADVANCE" && (
            <p className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
              Accepted — waiting for the farmer to pay the 20% advance (Rs {booking.advanceAmount}). Chat opens automatically once paid.
            </p>
          )}

          {isConfirmed && (
            <Link
              href={`/dashboard/technician/chat?bookingId=${encodeURIComponent(
                booking.id
              )}`}
              className="btn-agri btn-agri-primary flex items-center justify-center px-6 py-3.5 text-sm font-semibold text-white"
            >
              Open Chat
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
