"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError, BookingApiItem, fetchMyBookings } from "@/lib/api";

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function getStatusMeta(b: BookingApiItem): {
  label: string;
  badgeClass: string;
} {
  switch (b.status) {
    case "PENDING_TECHNICIAN":
      return {
        label: "Pending (Technician ko jawaf parkheko)",
        badgeClass: "border-amber-300 bg-amber-50 text-amber-800",
      };
    case "ACCEPTED_AWAITING_ADVANCE":
      return {
        label: "Accepted, advance pending",
        badgeClass: "border-orange-300 bg-orange-50 text-orange-800",
      };
    case "CONFIRMED":
    case "IN_PROGRESS":
      return {
        label: "Confirmed / In progress",
        badgeClass: "border-primary/30 bg-surface-tint text-primary",
      };
    case "COMPLETED":
      return b.finalPaid
        ? {
            label: "Completed · Paid",
            badgeClass: "border-emerald-300 bg-emerald-50 text-emerald-800",
          }
        : {
            label: "Completed / Final payment pending",
            badgeClass: "border-amber-300 bg-amber-50 text-amber-800",
          };
    case "REJECTED":
    case "EXPIRED":
    case "CANCELLED":
    default:
      return {
        label: b.status,
        badgeClass: "border-red-200 bg-red-50 text-red-700",
      };
  }
}

export function FarmerBookingsView() {
  const [bookings, setBookings] = useState<BookingApiItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchMyBookings()
      .then((res) => {
        if (!active) return;
        setBookings(res.bookings);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof ApiError
            ? err.message
            : "Please log in as a Farmer to view bookings."
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            My Bookings
          </h1>
          <p className="mt-1 text-sm text-muted">
            Live bookings synced from Supabase Postgres.
          </p>
        </div>

        <Link
          href="/dashboard/farmer/book-technician"
          className="btn-agri btn-agri-primary px-5 py-2.5 text-sm font-semibold text-white"
        >
          + New Booking
        </Link>
      </div>

      {loading ? (
        <div className="space-y-3">
          <div className="h-28 animate-pulse rounded-3xl bg-surface-tint" />
          <div className="h-28 animate-pulse rounded-3xl bg-surface-tint" />
        </div>
      ) : error ? (
        <div className="rounded-3xl border border-amber-300 bg-amber-50/80 p-8 text-center">
          <p className="text-sm font-semibold text-foreground">{error}</p>
          <Link
            href="/login"
            className="btn-agri btn-agri-primary mt-4 inline-flex px-6 py-2.5 text-sm font-semibold text-white"
          >
            Go to Login
          </Link>
        </div>
      ) : bookings.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-surface-solid/85 p-10 text-center">
          <h2 className="text-lg font-bold text-foreground">No bookings yet</h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-muted">
            Book a verified technician to start a live consultation chat.
          </p>
          <div className="mt-5">
            <Link
              href="/dashboard/farmer/book-technician"
              className="btn-agri btn-agri-primary inline-flex px-6 py-3 text-sm font-semibold text-white"
            >
              Book Technician
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const meta = getStatusMeta(booking);
            const isTerminal =
              booking.status === "REJECTED" ||
              booking.status === "EXPIRED" ||
              booking.status === "CANCELLED";

            return (
              <article
                key={booking.id}
                className="rounded-3xl border border-border bg-surface-solid/90 p-5 shadow-xs sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h2 className="text-base font-bold text-foreground">
                      {booking.technicianName}{" "}
                      <span className="font-normal text-muted">
                        · {formatDate(booking.scheduledStartAt)}
                      </span>
                    </h2>
                    <p className="text-xs text-muted">
                      {booking.technicianSpecialization} ·{" "}
                      {booking.technicianDistrict} · Fee Rs{" "}
                      {booking.consultationFeeSnapshot}
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${meta.badgeClass}`}
                  >
                    Status: {meta.label}
                  </span>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  {booking.status === "ACCEPTED_AWAITING_ADVANCE" && (
                    <Link
                      href={`/dashboard/farmer/payment?bookingId=${encodeURIComponent(
                        booking.id
                      )}&type=advance`}
                      className="btn-agri btn-agri-primary px-6 py-2.5 text-xs font-semibold text-white"
                    >
                      Pay 20% Advance (Rs {booking.advanceAmount})
                    </Link>
                  )}

                  {(booking.status === "CONFIRMED" ||
                    booking.status === "IN_PROGRESS") && (
                    <Link
                      href={`/dashboard/farmer/chats?bookingId=${encodeURIComponent(
                        booking.id
                      )}`}
                      className="btn-agri btn-agri-primary px-6 py-2.5 text-xs font-semibold text-white"
                    >
                      Open Chat
                    </Link>
                  )}

                  {booking.status === "COMPLETED" && !booking.finalPaid && (
                    <Link
                      href={`/dashboard/farmer/payment?bookingId=${encodeURIComponent(
                        booking.id
                      )}&type=final`}
                      className="btn-agri btn-agri-primary px-6 py-2.5 text-xs font-semibold text-white"
                    >
                      Pay 80% Final (Rs {booking.finalAmount})
                    </Link>
                  )}

                  {isTerminal && (
                    <Link
                      href="/dashboard/farmer/book-technician"
                      className="btn-agri btn-agri-outline border border-primary/35 bg-surface-solid px-5 py-2 text-xs font-semibold text-primary hover:bg-surface-tint"
                    >
                      Book Another Technician
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
