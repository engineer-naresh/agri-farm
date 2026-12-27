"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import {
  ApiError,
  BookingApiItem,
  CHATS_SYNC_EVENT,
  IncomingConfirmedPaymentApiItem,
  TechnicianPayoutApiItem,
  confirmTechnicianPayoutApi,
  deleteBookingApi,
  disputeTechnicianPayoutApi,
  fetchMyBookings,
  fetchMyChatRooms,
  fetchTechnicianPayouts,
  getPaymentScreenshotUrl,
  getPayoutScreenshotUrl,
} from "@/lib/api";
import { ConfirmDeleteModal, TrashIcon } from "@/components/ConfirmDeleteModal";
import { ProtectedImage } from "@/components/ProtectedImage";

type DashboardTab = "requests" | "payouts" | "history" | "reviews";

function StarIcon({
  filled,
  className = "h-4 w-4",
}: {
  filled: boolean;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={className}
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function TechnicianDashboardView({
  defaultTab = "requests",
}: {
  defaultTab?: DashboardTab;
}) {
  const t = useTranslations("techDashboard");
  const tc = useTranslations("common");
  const router = useRouter();

  function getStatusPill(status: string): { label: string; className: string } {
    switch (status) {
      case "PENDING_TECHNICIAN":
        return { label: t("status.pending"), className: "border-amber-300 bg-amber-50 text-amber-800" };
      case "ACCEPTED_AWAITING_ADVANCE":
        return { label: t("status.awaitingAdvance"), className: "border-orange-300 bg-orange-50 text-orange-800" };
      case "CONFIRMED":
      case "IN_PROGRESS":
        return { label: t("status.confirmed"), className: "border-primary/30 bg-surface-tint text-primary" };
      case "COMPLETED":
        return { label: t("status.completed"), className: "border-emerald-300 bg-emerald-50 text-emerald-800" };
      default:
        return { label: status, className: "border-red-200 bg-red-50 text-red-700" };
    }
  }
  const [activeTab, setActiveTab] = useState<DashboardTab>(defaultTab);
  const [bookings, setBookings] = useState<BookingApiItem[]>([]);
  const [incomingPayments, setIncomingPayments] = useState<
    IncomingConfirmedPaymentApiItem[]
  >([]);
  const [payouts, setPayouts] = useState<TechnicianPayoutApiItem[]>([]);
  const [confirmedNetEarnings, setConfirmedNetEarnings] = useState(0);
  const [pendingPayoutCount, setPendingPayoutCount] = useState(0);
  const [unreadByBookingId, setUnreadByBookingId] = useState<
    Record<string, number>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const [previewProof, setPreviewProof] = useState<{
    title: string;
    subtitle: string;
    url: string;
  } | null>(null);
  const [disputeTarget, setDisputeTarget] = useState<TechnicianPayoutApiItem | null>(
    null
  );
  const [disputeReason, setDisputeReason] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BookingApiItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([fetchMyBookings(), fetchTechnicianPayouts()])
      .then(([bookingsRes, payoutsRes]) => {
        if (!active) return;
        setBookings(bookingsRes.bookings);
        setIncomingPayments(payoutsRes.incomingConfirmedPayments ?? []);
        setPayouts(payoutsRes.payouts);
        setConfirmedNetEarnings(payoutsRes.confirmedNetEarnings);
        setPendingPayoutCount(payoutsRes.pendingCount);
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
  }, [reloadKey, t]);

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
  }, [reloadKey]);

  async function handleConfirmPayout(payout: TechnicianPayoutApiItem) {
    setError(null);
    setFeedback(null);
    setBusyId(payout.id);
    try {
      const res = await confirmTechnicianPayoutApi(payout.id);
      setPreviewProof(null);
      if (res.chatUnlocked) {
        router.push(
          `/dashboard/technician/chat?bookingId=${encodeURIComponent(payout.bookingId)}`
        );
        return;
      }
      setFeedback(t("confirmedFinal", { amount: payout.amount }));
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("confirmFailed"));
    } finally {
      setBusyId(null);
    }
  }

  async function handleSubmitDispute() {
    if (!disputeTarget) return;
    if (!disputeReason.trim()) {
      setError(t("disputeReasonRequired"));
      return;
    }
    setError(null);
    setFeedback(null);
    setBusyId(disputeTarget.id);
    try {
      await disputeTechnicianPayoutApi(disputeTarget.id, disputeReason.trim());
      setFeedback(t("disputeSubmitted"));
      setDisputeTarget(null);
      setDisputeReason("");
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("disputeFailed"));
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDeleteBooking() {
    if (!deleteTarget) return;
    setError(null);
    setFeedback(null);
    setDeleting(true);
    try {
      await deleteBookingApi(deleteTarget.id);
      setBookings((prev) => prev.filter((b) => b.id !== deleteTarget.id));
      setDeleteTarget(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("deleteFailed"));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const newRequests = bookings.filter((b) => b.status === "PENDING_TECHNICIAN").length;
  const solved = bookings.filter((b) => b.status === "COMPLETED").length;

  const reviewedBookings = bookings
    .filter((b) => Boolean(b.reviewed && b.review))
    .sort((a, b) => {
      const aTime = new Date(a.review?.createdAt ?? a.createdAt).getTime();
      const bTime = new Date(b.review?.createdAt ?? b.createdAt).getTime();
      return bTime - aTime;
    });
  const reviewCount = reviewedBookings.length;
  const avgRating =
    reviewCount > 0
      ? (
          reviewedBookings.reduce(
            (sum, b) => sum + (b.review?.rating ?? 0),
            0
          ) / reviewCount
        ).toFixed(1)
      : null;

  const activeRows = bookings.filter(
    (b) =>
      b.status === "PENDING_TECHNICIAN" ||
      b.status === "ACCEPTED_AWAITING_ADVANCE" ||
      b.status === "CONFIRMED" ||
      b.status === "IN_PROGRESS"
  );
  const historyRows = bookings.filter(
    (b) => b.status === "COMPLETED" || b.status === "REJECTED" || b.status === "CANCELLED"
  );

  const tableRows = activeTab === "requests" ? activeRows : historyRows;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-3xl border border-border bg-surface-solid/90 p-5 shadow-xs">
          <span className="text-xs font-semibold text-muted">{t("statNewRequests")}</span>
          <p className="mt-2 text-3xl font-extrabold text-foreground">{newRequests}</p>
        </div>
        <div className="rounded-3xl border border-border bg-surface-solid/90 p-5 shadow-xs">
          <span className="text-xs font-semibold text-muted">{t("statSolved")}</span>
          <p className="mt-2 text-3xl font-extrabold text-foreground">{solved}</p>
        </div>
        <div className="rounded-3xl border border-border bg-surface-solid/90 p-5 shadow-xs">
          <span className="text-xs font-semibold text-muted">
            {t("statEarnings")}
          </span>
          <p className="mt-2 text-3xl font-extrabold text-foreground">
            Rs {confirmedNetEarnings}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveTab("reviews")}
          className="cursor-pointer rounded-3xl border border-border bg-surface-solid/90 p-5 text-left shadow-xs transition-colors hover:border-amber-300 hover:bg-amber-50/40"
        >
          <span className="text-xs font-semibold text-muted">
            {t("statRating")}
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <p className="inline-flex items-center gap-1.5 text-3xl font-extrabold text-foreground">
              <StarIcon filled className="h-6 w-6 text-amber-500" />
              <span>{avgRating ?? "—"}</span>
            </p>
            <span className="text-xs font-medium text-muted">
              {reviewCount > 0
                ? t("statReviewsCount", { count: reviewCount })
                : t("statReviewsEmpty")}
            </span>
          </div>
        </button>
      </div>

      <div role="tablist" className="flex flex-wrap gap-3">
        {(
          [
            {
              key: "requests",
              label: t("tabRequests"),
              badge: newRequests,
              badgeLabel: t("pendingRequestsBadge", { count: newRequests }),
              tone: "harvest",
            },
            {
              key: "payouts",
              label: t("tabPayouts"),
              badge: pendingPayoutCount,
              badgeLabel: t("pendingPayoutsBadge", { count: pendingPayoutCount }),
              tone: "harvest",
            },
            {
              key: "history",
              label: t("tabHistory"),
              badge: 0,
              badgeLabel: "",
              tone: "neutral",
            },
            {
              key: "reviews",
              label: t("tabReviews"),
              badge: reviewCount,
              badgeLabel: t("statReviewsCount", { count: reviewCount }),
              tone: "neutral",
            },
          ] as const
        ).map((tab) => {
          const isActive = activeTab === tab.key;
          const showBadge = tab.badge > 0;
          const isAlert = tab.tone === "harvest";
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.key)}
              className={`btn-agri relative inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold ${
                isActive
                  ? "btn-agri-primary text-white"
                  : "btn-agri-outline border border-border bg-surface-solid text-foreground hover:bg-surface-tint hover:text-primary"
              }`}
            >
              {showBadge && isAlert && (
                <span aria-hidden="true" className="relative flex h-2 w-2 shrink-0">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-harvest opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-harvest" />
                </span>
              )}
              <span>{tab.label}</span>
              {showBadge && (
                <span
                  aria-label={tab.badgeLabel}
                  className={`inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                    isActive
                      ? "bg-white/25 text-white"
                      : isAlert
                        ? "bg-harvest text-white shadow-xs"
                        : "bg-amber-100 text-amber-900"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {feedback && (
        <p role="status" className="rounded-2xl border border-accent/35 bg-surface-tint px-4 py-3 text-xs font-medium text-primary">
          {feedback}
        </p>
      )}

      {error && !loading && (
        <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </p>
      )}

      {loading ? (
        <div className="h-56 animate-pulse rounded-3xl bg-surface-tint" />
      ) : activeTab === "payouts" ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-amber-300 bg-amber-50/80 px-4 py-3 text-xs font-medium text-amber-900">
            {t("payoutNotePrefix")}
            <span className="font-bold">{t("payoutNoteConfirm")}</span>
            {t("payoutNoteSuffix")}
          </div>

          {incomingPayments.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-sm font-bold text-foreground">
                {t("pendingTransferHeading")}
              </h2>
              {incomingPayments.map((inc) => (
                <article
                  key={inc.paymentId}
                  className="rounded-3xl border border-sky-200 bg-sky-50/55 p-4 text-xs shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <p className="text-sm font-bold text-foreground">
                        {t("expectedAmount", { amount: inc.technicianPayoutAmount })}{" "}
                        <span className="font-normal text-muted">
                          · {inc.paymentType} · {inc.farmerName} ({inc.provider})
                        </span>
                      </p>
                      <p className="text-muted">
                        {t("pendingTransferDesc")}
                      </p>
                    </div>
                    {inc.hasScreenshot && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewProof({
                            title: t("farmerShotTitle", { amount: inc.grossAmount }),
                            subtitle: `${inc.farmerName} · ${inc.paymentType} · ${t("verifiedByAdmin")}`,
                            url: getPaymentScreenshotUrl(inc.paymentId),
                          })
                        }
                        className="btn-agri btn-agri-outline border border-primary/30 bg-surface-solid px-4 py-1.5 text-xs font-semibold text-primary"
                      >
                        {t("viewFarmerShot")}
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}

          {payouts.length === 0 && incomingPayments.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-border bg-surface-solid/90 px-6 py-12 text-center text-sm text-muted">
              {t("noPayouts")}
            </div>
          ) : (
            <div className="space-y-3">
              {payouts.map((payout) => (
                <article
                  key={payout.id}
                  className="rounded-3xl border border-border bg-surface-solid/95 p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-foreground">
                        Rs {payout.amount}{" "}
                        <span className="font-normal text-muted">
                          · {t("payoutFromAdmin", { type: payout.paymentType, method: payout.payoutMethod })}
                        </span>
                      </p>
                      <p className="text-xs text-muted">
                        {t("farmerPrefix")} {payout.farmerName} · {t("bookingPrefix")}{" "}
                        <span className="font-mono">{payout.bookingId.slice(0, 8)}</span>{" "}
                        · {formatDate(payout.sentAt)}
                      </p>
                      {payout.paymentType === "FINAL" && (
                        <p className="text-[11px] text-muted">
                          {t("finalSplit", {
                            gross: payout.grossAmount,
                            pct: payout.commissionPercent,
                            fee: payout.adminCommissionAmount,
                          })}{" "}
                          <span className="font-semibold text-foreground">
                            {t("netLabel", { net: payout.amount })}
                          </span>
                        </p>
                      )}
                      {payout.referenceId && (
                        <p className="font-mono text-[11px] text-muted">
                          Ref: {payout.referenceId}
                        </p>
                      )}
                      {payout.disputeReason && payout.status === "TECH_DISPUTED" && (
                        <p className="text-xs font-medium text-red-700">
                          {t("disputeNote")} {payout.disputeReason}
                        </p>
                      )}
                    </div>

                    <span
                      className={`inline-flex rounded-full border px-3 py-0.5 text-xs font-semibold ${
                        payout.status === "TECH_CONFIRMED"
                          ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                          : payout.status === "TECH_DISPUTED"
                            ? "border-red-200 bg-red-50 text-red-700"
                            : "border-amber-300 bg-amber-50 text-amber-800"
                      }`}
                    >
                      {payout.status === "TECH_CONFIRMED"
                        ? t("statusConfirmed")
                        : payout.status === "TECH_DISPUTED"
                          ? t("statusDisputed")
                          : t("statusVerifyReceipt")}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-2.5">
                    {payout.paymentHasScreenshot && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewProof({
                            title: t("farmerShotTitle", { amount: payout.grossAmount }),
                            subtitle: `${payout.farmerName} · ${payout.paymentType} · ${t("verifiedByAdmin")}`,
                            url: getPaymentScreenshotUrl(payout.paymentId),
                          })
                        }
                        className="btn-agri btn-agri-outline border border-border bg-surface-solid px-4 py-1.5 text-xs font-semibold text-foreground hover:bg-surface-tint"
                      >
                        {t("viewFarmerShot")}
                      </button>
                    )}
                    {payout.hasScreenshot && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewProof({
                            title: t("transferShotTitle", { amount: payout.amount }),
                            subtitle: `${payout.payoutMethod} · ${payout.paymentType}`,
                            url: getPayoutScreenshotUrl(payout.id),
                          })
                        }
                        className="btn-agri btn-agri-outline border border-primary/30 bg-surface-tint px-4 py-1.5 text-xs font-semibold text-primary"
                      >
                        {t("viewTransferShot")}
                      </button>
                    )}

                    {payout.status === "SENT_AWAITING_TECH_CONFIRM" && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === payout.id}
                          onClick={() => handleConfirmPayout(payout)}
                          className="btn-agri btn-agri-primary px-5 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                        >
                          {busyId === payout.id
                            ? t("confirming")
                            : payout.paymentType === "ADVANCE"
                              ? t("confirmUnlockChat")
                              : t("confirmReceived")}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === payout.id}
                          onClick={() => {
                            setDisputeTarget(payout);
                            setDisputeReason("");
                          }}
                          className="btn-agri border border-red-200 bg-surface-solid px-4 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                          {t("notReceived")}
                        </button>
                      </>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      ) : activeTab === "reviews" ? (
        reviewedBookings.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-border bg-surface-solid/90 px-6 py-12 text-center text-sm text-muted">
            {t("noReviews")}
          </div>
        ) : (
          <div className="space-y-3.5">
            {reviewedBookings.map((row) => {
              const review = row.review!;
              return (
                <article
                  key={review.id}
                  className="rounded-3xl border border-border bg-surface-solid/95 p-5 shadow-xs sm:p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-foreground">
                          {row.farmerName}
                        </p>
                        <span className="text-xs text-muted">
                          · {row.farmerDistrict} ·{" "}
                          {t("reviewBookingRef", { id: row.id.slice(0, 8) })}
                        </span>
                      </div>
                      <p className="text-xs text-muted">
                        {formatDate(review.createdAt)}
                      </p>
                    </div>

                    <div
                      className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-amber-500"
                      aria-label={t("reviewBadge", { rating: review.rating })}
                    >
                      {[1, 2, 3, 4, 5].map((star) => (
                        <StarIcon
                          key={star}
                          filled={star <= review.rating}
                          className="h-3.5 w-3.5"
                        />
                      ))}
                      <span className="ml-1 text-xs font-bold text-amber-900">
                        {t("reviewBadge", { rating: review.rating })}
                      </span>
                    </div>
                  </div>

                  <p className="mt-3 rounded-2xl border border-amber-200/70 bg-amber-50/40 px-4 py-3 text-sm text-foreground/90">
                    {review.comment ? review.comment : t("reviewNoComment")}
                  </p>

                  <div className="mt-3 flex justify-end">
                    <Link
                      href={`/dashboard/technician/requests/${encodeURIComponent(row.id)}`}
                      className="btn-agri btn-agri-outline border border-border bg-surface-solid px-4 py-1.5 text-xs font-semibold text-primary hover:bg-surface-tint"
                    >
                      {t("viewBooking")}
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : (
        <div className="overflow-hidden rounded-3xl border border-border bg-surface-solid/90 shadow-xs">
          {tableRows.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-muted">
              {t("emptyTable", {
                tab: activeTab === "requests" ? t("tabRequests") : t("tabHistory"),
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-tint/60 text-xs font-semibold uppercase tracking-wide text-muted">
                    <th className="px-5 py-3.5">{t("colFarmer")}</th>
                    <th className="px-5 py-3.5">{t("colSchedule")}</th>
                    <th className="px-5 py-3.5">{t("colFee")}</th>
                    <th className="px-5 py-3.5">{t("colStatus")}</th>
                    <th className="px-5 py-3.5 text-right">{t("colAction")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {tableRows.map((row) => {
                    const pill = getStatusPill(row.status);
                    const canChat =
                      row.status === "CONFIRMED" || row.status === "IN_PROGRESS";
                    const unreadCount = unreadByBookingId[row.id] ?? 0;

                    return (
                      <tr key={row.id} className="hover:bg-surface-tint/35">
                        <td className="px-5 py-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-semibold text-foreground">{row.farmerName}</p>
                            {row.reviewed && row.review && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                                <StarIcon filled className="h-3 w-3 text-amber-500" />
                                {t("reviewBadge", { rating: row.review.rating })}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-muted">
                            {row.farmerDistrict}
                            {row.images.length > 0 && (
                              <>
                                {" "}
                                ·{" "}
                                <span className="font-semibold text-primary">
                                  {t("photosCount", { count: row.images.length })}
                                </span>
                              </>
                            )}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-xs text-muted">
                          {formatDate(row.scheduledStartAt)}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-xs font-semibold text-foreground">
                          Rs {row.consultationFeeSnapshot}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4">
                          <span className={`inline-flex rounded-full border px-3 py-0.5 text-xs font-semibold ${pill.className}`}>
                            {pill.label}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            {canChat ? (
                              <Link
                                href={`/dashboard/technician/chat?bookingId=${encodeURIComponent(row.id)}`}
                                className="btn-agri btn-agri-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white"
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
                            ) : (
                              <Link
                                href={`/dashboard/technician/requests/${encodeURIComponent(row.id)}`}
                                className="btn-agri btn-agri-outline inline-flex border border-border bg-surface-solid px-4 py-1.5 text-xs font-semibold text-primary hover:bg-surface-tint"
                              >
                                {tc("view")}
                              </Link>
                            )}
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(row)}
                              aria-label={tc("delete")}
                              title={tc("delete")}
                              className="btn-agri inline-flex items-center gap-1 border border-red-200 bg-surface-solid px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                            >
                              <TrashIcon className="h-3.5 w-3.5" />
                              <span>{tc("delete")}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Screenshot Preview Modal */}
      {previewProof && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewProof(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/70 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-pop-in flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-border bg-surface-solid shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  {previewProof.title}
                </h2>
                <p className="text-xs text-muted">{previewProof.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewProof(null)}
                className="btn-agri btn-agri-primary px-4 py-1.5 text-xs font-semibold text-white"
              >
                {t("close")}
              </button>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-auto bg-background/70 p-4">
              <ProtectedImage
                url={previewProof.url}
                alt={previewProof.title}
                hasFile={true}
                className="max-h-[70vh] max-w-full rounded-2xl object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* Dispute Modal */}
      {disputeTarget && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setDisputeTarget(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/70 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-pop-in w-full max-w-md space-y-4 rounded-3xl border border-border bg-surface-solid p-6 shadow-2xl"
          >
            <h2 className="text-base font-bold text-foreground">
              {t("disputeModalTitle")}
            </h2>
            <p className="text-xs text-muted">
              {t("disputeModalDesc", {
                amount: disputeTarget.amount,
                type: disputeTarget.paymentType,
              })}
            </p>
            <textarea
              rows={3}
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value)}
              placeholder={t("disputePlaceholder")}
              className="w-full rounded-2xl border border-border bg-background/80 px-4 py-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDisputeTarget(null)}
                className="btn-agri btn-agri-outline border border-border px-4 py-2 text-xs font-semibold text-muted"
              >
                {t("cancel")}
              </button>
              <button
                type="button"
                disabled={busyId === disputeTarget.id}
                onClick={handleSubmitDispute}
                className="btn-agri bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {t("submitDispute")}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title={t("deleteBookingTitle")}
        description={t("deleteBookingDesc")}
        confirmLabel={tc("delete")}
        cancelLabel={tc("cancel")}
        deletingLabel={tc("deleting")}
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDeleteBooking}
      />
    </div>
  );
}
