"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ApiError,
  BookingApiItem,
  CHATS_SYNC_EVENT,
  canFarmerPayAdvance,
  canFarmerPayFinal,
  fetchMyBookings,
  fetchMyChatRooms,
} from "@/lib/api";

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function describeHopStatus(
  paymentStatus: string | null | undefined,
  payoutStatus: string | null | undefined,
  rejectionReason: string | null | undefined,
  kind: "ADVANCE" | "FINAL"
): { label: string; tone: string } | null {
  if (!paymentStatus) return null;
  if (paymentStatus === "ADMIN_REJECTED") {
    return {
      label: `${kind === "ADVANCE" ? "Advance" : "Final"} rejected${rejectionReason ? `: ${rejectionReason}` : ""}`,
      tone: "border-red-200 bg-red-50 text-red-800",
    };
  }
  if (paymentStatus === "AWAITING_ADMIN_REVIEW" || paymentStatus === "PENDING") {
    return {
      label: `${kind === "ADVANCE" ? "Advance" : "Final"} screenshot awaiting admin review`,
      tone: "border-amber-200 bg-amber-50 text-amber-900",
    };
  }
  if (paymentStatus === "ADMIN_CONFIRMED" || paymentStatus === "SUCCESS") {
    if (payoutStatus === "TECH_CONFIRMED" || paymentStatus === "SUCCESS") {
      return {
        label:
          kind === "ADVANCE"
            ? "Advance verified by technician — chat unlocked"
            : "Final settlement confirmed by technician",
        tone: "border-emerald-200 bg-emerald-50 text-emerald-800",
      };
    }
    if (payoutStatus === "SENT_AWAITING_TECH_CONFIRM") {
      return {
        label: `Admin transferred ${kind.toLowerCase()} — awaiting technician confirmation`,
        tone: "border-sky-200 bg-sky-50 text-sky-900",
      };
    }
    if (payoutStatus === "TECH_DISPUTED") {
      return {
        label: `Admin re-verifying ${kind.toLowerCase()} payout with technician`,
        tone: "border-orange-200 bg-orange-50 text-orange-900",
      };
    }
    return {
      label: `Admin confirmed ${kind.toLowerCase()} — transfer to technician pending`,
      tone: "border-sky-200 bg-sky-50 text-sky-900",
    };
  }
  return null;
}

function getStatusMeta(b: BookingApiItem): {
  label: string;
  badgeClass: string;
} {
  switch (b.status) {
    case "PENDING_TECHNICIAN":
      return {
        label: "Pending technician approval",
        badgeClass: "border-amber-300 bg-amber-50 text-amber-800",
      };
    case "ACCEPTED_AWAITING_ADVANCE":
      if (b.advancePaymentStatus === "AWAITING_ADMIN_REVIEW") {
        return {
          label: "Advance awaiting admin review",
          badgeClass: "border-amber-300 bg-amber-50 text-amber-800",
        };
      }
      if (b.advancePaymentStatus === "ADMIN_CONFIRMED") {
        return {
          label:
            b.advancePayoutStatus === "SENT_AWAITING_TECH_CONFIRM"
              ? "Awaiting technician confirmation"
              : "Admin confirmed · transfer pending",
          badgeClass: "border-sky-300 bg-sky-50 text-sky-800",
        };
      }
      return {
        label:
          b.advancePaymentStatus === "ADMIN_REJECTED"
            ? "Advance rejected — retry"
            : "Accepted · pay 20% advance",
        badgeClass:
          b.advancePaymentStatus === "ADMIN_REJECTED"
            ? "border-red-200 bg-red-50 text-red-700"
            : "border-orange-300 bg-orange-50 text-orange-800",
      };
    case "CONFIRMED":
    case "IN_PROGRESS":
      return {
        label: "Confirmed / In progress",
        badgeClass: "border-primary/30 bg-surface-tint text-primary",
      };
    case "COMPLETED":
      if (b.finalPaid) {
        return {
          label: "Completed · Fully settled",
          badgeClass: "border-emerald-300 bg-emerald-50 text-emerald-800",
        };
      }
      if (b.finalConfirmed) {
        return {
          label: "Final confirmed · payout in progress",
          badgeClass: "border-sky-300 bg-sky-50 text-sky-800",
        };
      }
      if (b.finalPaymentStatus === "AWAITING_ADMIN_REVIEW") {
        return {
          label: "Final awaiting admin review",
          badgeClass: "border-amber-300 bg-amber-50 text-amber-800",
        };
      }
      return {
        label:
          b.finalPaymentStatus === "ADMIN_REJECTED"
            ? "Final rejected — retry"
            : "Completed · pay 80% final",
        badgeClass:
          b.finalPaymentStatus === "ADMIN_REJECTED"
            ? "border-red-200 bg-red-50 text-red-700"
            : "border-amber-300 bg-amber-50 text-amber-800",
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
  const [unreadByBookingId, setUnreadByBookingId] = useState<
    Record<string, number>
  >({});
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

  useEffect(() => {
    let active = true;
    const loadUnread = () => {
      fetchMyChatRooms()
        .then((res) => {
          if (!active) return;
          const next: Record<string, number> = {};
          for (const room of res.rooms) {
            if ((room.unreadCount ?? 0) > 0) {
              next[room.bookingId] = room.unreadCount ?? 0;
            }
          }
          setUnreadByBookingId(next);
        })
        .catch(() => {});
    };

    loadUnread();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        loadUnread();
      }
    }, 10000);
    window.addEventListener(CHATS_SYNC_EVENT, loadUnread);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener(CHATS_SYNC_EVENT, loadUnread);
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
            Track bookings, screenshot verification, and technician payout confirmations.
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

            const canPayAdvance = canFarmerPayAdvance(booking);
            const canPayFinal = canFarmerPayFinal(booking);

            const hopNote =
              booking.status === "COMPLETED"
                ? describeHopStatus(
                    booking.finalPaymentStatus,
                    booking.finalPayoutStatus,
                    booking.finalRejectionReason,
                    "FINAL"
                  )
                : booking.status === "ACCEPTED_AWAITING_ADVANCE"
                  ? describeHopStatus(
                      booking.advancePaymentStatus,
                      booking.advancePayoutStatus,
                      booking.advanceRejectionReason,
                      "ADVANCE"
                    )
                  : null;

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
                      {booking.images.length > 0 && (
                        <>
                          {" "}
                          ·{" "}
                          <span className="font-semibold text-primary">
                            {booking.images.length}{" "}
                            {booking.images.length === 1 ? "photo" : "photos"} attached
                          </span>
                        </>
                      )}
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${meta.badgeClass}`}
                  >
                    {meta.label}
                  </span>
                </div>

                {hopNote && (
                  <p
                    className={`mt-3 rounded-2xl border px-3.5 py-2 text-xs font-medium ${hopNote.tone}`}
                  >
                    {hopNote.label}
                  </p>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  {canPayAdvance && (
                    <Link
                      href={`/dashboard/farmer/payment?bookingId=${encodeURIComponent(
                        booking.id
                      )}&type=advance`}
                      className="btn-agri btn-agri-primary px-6 py-2.5 text-xs font-semibold text-white"
                    >
                      {booking.advancePaymentStatus === "ADMIN_REJECTED"
                        ? `Retry 20% Advance (Rs ${booking.advanceAmount})`
                        : `Pay 20% Advance (Rs ${booking.advanceAmount})`}
                    </Link>
                  )}

                  {(booking.status === "CONFIRMED" ||
                    booking.status === "IN_PROGRESS") && (() => {
                    const unreadCount = unreadByBookingId[booking.id] ?? 0;
                    return (
                      <Link
                        href={`/dashboard/farmer/chats?bookingId=${encodeURIComponent(
                          booking.id
                        )}`}
                        className="btn-agri btn-agri-primary inline-flex items-center gap-1.5 px-6 py-2.5 text-xs font-semibold text-white"
                      >
                        {unreadCount > 0 && (
                          <span aria-hidden="true" className="relative flex h-2 w-2 shrink-0">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-harvest opacity-75" />
                            <span className="relative inline-flex h-2 w-2 rounded-full bg-harvest" />
                          </span>
                        )}
                        <span>Open Chat</span>
                        {unreadCount > 0 && (
                          <span
                            aria-label={`${unreadCount} unread ${unreadCount === 1 ? "message" : "messages"}`}
                            className="inline-flex min-w-[18px] items-center justify-center rounded-full bg-harvest px-1.5 py-0.5 text-[10px] font-bold leading-none text-white shadow-xs"
                          >
                            {unreadCount}
                          </span>
                        )}
                      </Link>
                    );
                  })()}

                  {canPayFinal && (
                    <Link
                      href={`/dashboard/farmer/payment?bookingId=${encodeURIComponent(
                        booking.id
                      )}&type=final`}
                      className="btn-agri btn-agri-primary px-6 py-2.5 text-xs font-semibold text-white"
                    >
                      {booking.finalPaymentStatus === "ADMIN_REJECTED"
                        ? `Retry 80% Final (Rs ${booking.finalAmount})`
                        : `Pay 80% Final (Rs ${booking.finalAmount})`}
                    </Link>
                  )}

                  {booking.status === "COMPLETED" && booking.finalConfirmed && (
                    <Link
                      href={`/dashboard/farmer/book-technician?technicianId=${encodeURIComponent(
                        booking.technicianId
                      )}`}
                      className="btn-agri btn-agri-primary px-5 py-2 text-xs font-semibold text-white"
                    >
                      Rebook Technician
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
