"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import {
  ApiError,
  BookingApiItem,
  CHATS_SYNC_EVENT,
  canFarmerPayAdvance,
  canFarmerPayFinal,
  deleteBookingApi,
  fetchMyBookings,
  fetchMyChatRooms,
} from "@/lib/api";
import { ConfirmDeleteModal, TrashIcon } from "@/components/ConfirmDeleteModal";

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function FarmerBookingsView() {
  const t = useTranslations("farmerBookings");
  const tc = useTranslations("common");
  const [bookings, setBookings] = useState<BookingApiItem[]>([]);
  const [unreadByBookingId, setUnreadByBookingId] = useState<
    Record<string, number>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BookingApiItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  function describeHopStatus(
    paymentStatus: string | null | undefined,
    payoutStatus: string | null | undefined,
    rejectionReason: string | null | undefined,
    kind: "ADVANCE" | "FINAL"
  ): { label: string; tone: string } | null {
    if (!paymentStatus) return null;
    const kindLabel = kind === "ADVANCE" ? t("hop.advance") : t("hop.final");
    if (paymentStatus === "ADMIN_REJECTED") {
      return {
        label: t("hop.rejected", {
          kind: kindLabel,
          reason: rejectionReason ? `: ${rejectionReason}` : "",
        }),
        tone: "border-red-200 bg-red-50 text-red-800",
      };
    }
    if (paymentStatus === "AWAITING_ADMIN_REVIEW" || paymentStatus === "PENDING") {
      return {
        label: t("hop.awaitingAdmin", { kind: kindLabel }),
        tone: "border-amber-200 bg-amber-50 text-amber-900",
      };
    }
    if (paymentStatus === "ADMIN_CONFIRMED" || paymentStatus === "SUCCESS") {
      if (payoutStatus === "TECH_CONFIRMED" || paymentStatus === "SUCCESS") {
        return {
          label:
            kind === "ADVANCE" ? t("hop.advanceVerified") : t("hop.finalVerified"),
          tone: "border-emerald-200 bg-emerald-50 text-emerald-800",
        };
      }
      if (payoutStatus === "SENT_AWAITING_TECH_CONFIRM") {
        return {
          label: t("hop.sentAwaitingTech", { kind: kindLabel }),
          tone: "border-sky-200 bg-sky-50 text-sky-900",
        };
      }
      if (payoutStatus === "TECH_DISPUTED") {
        return {
          label: t("hop.disputed", { kind: kindLabel }),
          tone: "border-orange-200 bg-orange-50 text-orange-900",
        };
      }
      return {
        label: t("hop.adminConfirmedPending", { kind: kindLabel }),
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
          label: t("status.pendingTechnician"),
          badgeClass: "border-amber-300 bg-amber-50 text-amber-800",
        };
      case "ACCEPTED_AWAITING_ADVANCE":
        if (b.advancePaymentStatus === "AWAITING_ADMIN_REVIEW") {
          return {
            label: t("status.advanceAwaitingReview"),
            badgeClass: "border-amber-300 bg-amber-50 text-amber-800",
          };
        }
        if (b.advancePaymentStatus === "ADMIN_CONFIRMED") {
          return {
            label:
              b.advancePayoutStatus === "SENT_AWAITING_TECH_CONFIRM"
                ? t("status.awaitingTechConfirm")
                : t("status.adminConfirmedPendingTransfer"),
            badgeClass: "border-sky-300 bg-sky-50 text-sky-800",
          };
        }
        return {
          label:
            b.advancePaymentStatus === "ADMIN_REJECTED"
              ? t("status.advanceRejected")
              : t("status.acceptedPayAdvance"),
          badgeClass:
            b.advancePaymentStatus === "ADMIN_REJECTED"
              ? "border-red-200 bg-red-50 text-red-700"
              : "border-orange-300 bg-orange-50 text-orange-800",
        };
      case "CONFIRMED":
      case "IN_PROGRESS":
        return {
          label: t("status.confirmedInProgress"),
          badgeClass: "border-primary/30 bg-surface-tint text-primary",
        };
      case "COMPLETED":
        if (b.finalPaid) {
          return {
            label: t("status.completedSettled"),
            badgeClass: "border-emerald-300 bg-emerald-50 text-emerald-800",
          };
        }
        if (b.finalConfirmed) {
          return {
            label: t("status.finalConfirmedPending"),
            badgeClass: "border-sky-300 bg-sky-50 text-sky-800",
          };
        }
        if (b.finalPaymentStatus === "AWAITING_ADMIN_REVIEW") {
          return {
            label: t("status.finalAwaitingReview"),
            badgeClass: "border-amber-300 bg-amber-50 text-amber-800",
          };
        }
        return {
          label:
            b.finalPaymentStatus === "ADMIN_REJECTED"
              ? t("status.finalRejected")
              : t("status.completedPayFinal"),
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
            : t("loginError")
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [t]);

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

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteBookingApi(deleteTarget.id);
      setBookings((prev) => prev.filter((b) => b.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("deleteError"));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {t("title")}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {t("subtitle")}
          </p>
        </div>

        <Link
          href="/dashboard/farmer/book-technician"
          className="btn-agri btn-agri-primary px-5 py-2.5 text-sm font-semibold text-white"
        >
          {t("newBooking")}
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
            {tc("goToLogin")}
          </Link>
        </div>
      ) : bookings.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-surface-solid/85 p-10 text-center">
          <h2 className="text-lg font-bold text-foreground">{t("emptyTitle")}</h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-muted">
            {t("emptyDesc")}
          </p>
          <div className="mt-5">
            <Link
              href="/dashboard/farmer/book-technician"
              className="btn-agri btn-agri-primary inline-flex px-6 py-3 text-sm font-semibold text-white"
            >
              {t("bookTechnician")}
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
                      {booking.technicianDistrict} ·{" "}
                      {t("feeLabel", { amount: booking.consultationFeeSnapshot })}
                      {booking.images.length > 0 && (
                        <>
                          {" "}
                          ·{" "}
                          <span className="font-semibold text-primary">
                            {t("photosAttached", { count: booking.images.length })}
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
                        ? t("retryAdvance", { amount: booking.advanceAmount })
                        : t("payAdvance", { amount: booking.advanceAmount })}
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
                        <span>{t("openChat")}</span>
                        {unreadCount > 0 && (
                          <span
                            aria-label={t("unreadMessages", { count: unreadCount })}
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
                        ? t("retryFinal", { amount: booking.finalAmount })
                        : t("payFinal", { amount: booking.finalAmount })}
                    </Link>
                  )}

                  {booking.status === "COMPLETED" && booking.finalConfirmed && (
                    <>
                      {booking.reviewed && booking.review ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900">
                          <span aria-hidden="true">★</span>
                          {t("reviewedBadge", { rating: booking.review.rating })}
                        </span>
                      ) : (
                        <Link
                          href={`/dashboard/farmer/review?bookingId=${encodeURIComponent(
                            booking.id
                          )}`}
                          className="btn-agri btn-agri-outline border border-amber-400 bg-amber-50 px-5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                        >
                          ★ {t("leaveReview")}
                        </Link>
                      )}
                      <Link
                        href={`/dashboard/farmer/book-technician?technicianId=${encodeURIComponent(
                          booking.technicianId
                        )}`}
                        className="btn-agri btn-agri-primary px-5 py-2 text-xs font-semibold text-white"
                      >
                        {t("rebook")}
                      </Link>
                    </>
                  )}

                  {isTerminal && (
                    <Link
                      href="/dashboard/farmer/book-technician"
                      className="btn-agri btn-agri-outline border border-primary/35 bg-surface-solid px-5 py-2 text-xs font-semibold text-primary hover:bg-surface-tint"
                    >
                      {t("bookAnother")}
                    </Link>
                  )}

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(booking)}
                    aria-label={tc("delete")}
                    title={tc("delete")}
                    className="btn-agri ml-auto inline-flex items-center gap-1.5 border border-red-200 bg-surface-solid px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    <TrashIcon className="h-3.5 w-3.5" />
                    <span>{tc("delete")}</span>
                  </button>
                </div>

                {booking.reviewed && booking.review?.comment && (
                  <p className="mt-3 rounded-2xl border border-amber-200/80 bg-amber-50/50 px-3.5 py-2 text-xs text-foreground/85">
                    <span className="font-semibold text-amber-900">
                      {t("yourReviewLabel")}
                    </span>{" "}
                    {booking.review.comment}
                  </p>
                )}
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title={t("deleteTitle")}
        description={t("deleteDesc")}
        confirmLabel={tc("delete")}
        cancelLabel={tc("cancel")}
        deletingLabel={tc("deleting")}
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
