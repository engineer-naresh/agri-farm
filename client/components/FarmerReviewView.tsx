"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { FormEvent, useEffect, useState } from "react";
import {
  ApiError,
  BookingApiItem,
  BookingReviewApiItem,
  fetchMyBookings,
  submitBookingReviewApi,
} from "@/lib/api";

function formatDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function StarIcon({ filled, className = "h-8 w-8" }: { filled: boolean; className?: string }) {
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

export function FarmerReviewView() {
  const t = useTranslations("farmerReview");
  const tc = useTranslations("common");
  const searchParams = useSearchParams();
  const bookingIdParam = searchParams.get("bookingId");

  const [booking, setBooking] = useState<BookingApiItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedReview, setSubmittedReview] =
    useState<BookingReviewApiItem | null>(null);

  useEffect(() => {
    let active = true;
    fetchMyBookings()
      .then((res) => {
        if (!active) return;
        const match = bookingIdParam
          ? (res.bookings.find((b) => b.id === bookingIdParam) ?? null)
          : (res.bookings.find(
              (b) => b.status === "COMPLETED" && !b.reviewed
            ) ?? null);
        setBooking(match);
        if (match?.review) {
          setSubmittedReview(match.review);
        }
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(
          err instanceof ApiError ? err.message : t("errLoad")
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bookingIdParam, t]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!booking) return;
    setSubmitError(null);

    if (rating < 1 || rating > 5) {
      setSubmitError(t("errSelectRating"));
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitBookingReviewApi(booking.id, {
        rating,
        comment: comment.trim() || undefined,
      });
      setSubmittedReview({
        id: res.review.id,
        rating: res.review.rating,
        comment: res.review.comment,
        createdAt: res.review.createdAt,
      });
      setBooking({
        ...booking,
        reviewed: true,
        review: {
          id: res.review.id,
          rating: res.review.rating,
          comment: res.review.comment,
          createdAt: res.review.createdAt,
        },
      });
    } catch (err: unknown) {
      setSubmitError(
        err instanceof ApiError ? err.message : t("errSubmit")
      );
    } finally {
      setSubmitting(false);
    }
  }

  const activeStar = hoverRating || rating;
  const ratingWordKey =
    activeStar >= 1 && activeStar <= 5 ? String(activeStar) : null;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {t("title")}
          </h1>
          <p className="mt-1 text-sm text-muted">{t("subtitle")}</p>
        </div>

        <Link
          href="/dashboard/farmer/bookings"
          className="btn-agri btn-agri-outline border border-border bg-surface-solid px-4 py-2 text-xs font-semibold text-foreground hover:border-primary/40 hover:bg-surface-tint hover:text-primary"
        >
          {t("backToBookings")}
        </Link>
      </div>

      {loading ? (
        <div className="space-y-4">
          <div className="h-32 animate-pulse rounded-3xl bg-surface-tint" />
          <div className="h-56 animate-pulse rounded-3xl bg-surface-tint" />
        </div>
      ) : loadError ? (
        <div className="rounded-3xl border border-amber-300 bg-amber-50/80 p-8 text-center">
          <p className="text-sm font-semibold text-foreground">{loadError}</p>
          <Link
            href="/login"
            className="btn-agri btn-agri-primary mt-4 inline-flex px-6 py-2.5 text-sm font-semibold text-white"
          >
            {tc("goToLogin")}
          </Link>
        </div>
      ) : !booking ? (
        <div className="rounded-3xl border border-dashed border-border bg-surface-solid/90 p-10 text-center">
          <h2 className="text-lg font-bold text-foreground">
            {t("notFoundTitle")}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-muted">
            {t("notFoundDesc")}
          </p>
          <Link
            href="/dashboard/farmer/bookings"
            className="btn-agri btn-agri-primary mt-5 inline-flex px-6 py-2.5 text-sm font-semibold text-white"
          >
            {t("backToBookings")}
          </Link>
        </div>
      ) : (
        <>
          <section className="rounded-3xl border border-border bg-surface-solid/90 p-5 shadow-xs sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">
              {t("bookingSummary")}
            </p>
            <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-foreground">
                  {booking.technicianName}
                </h2>
                <p className="text-xs text-muted">
                  {booking.technicianSpecialization} ·{" "}
                  {booking.technicianDistrict} ·{" "}
                  {formatDate(booking.scheduledStartAt)} ·{" "}
                  {t("feeLabel", { amount: booking.consultationFeeSnapshot })}
                </p>
              </div>
              <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                {booking.status}
              </span>
            </div>
          </section>

          {booking.status !== "COMPLETED" ? (
            <section className="rounded-3xl border border-amber-300 bg-amber-50/80 p-8 text-center">
              <h2 className="text-base font-bold text-foreground">
                {t("notCompletedTitle")}
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-muted">
                {t("notCompletedDesc")}
              </p>
              <Link
                href="/dashboard/farmer/bookings"
                className="btn-agri btn-agri-primary mt-5 inline-flex px-6 py-2.5 text-sm font-semibold text-white"
              >
                {t("backToBookings")}
              </Link>
            </section>
          ) : submittedReview ? (
            <section className="rounded-3xl border border-emerald-200 bg-emerald-50/70 p-6 shadow-xs sm:p-8">
              <div className="text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                  <StarIcon filled className="h-6 w-6" />
                </div>
                <h2 className="mt-3 text-xl font-extrabold text-foreground">
                  {rating > 0 ? t("submittedTitle") : t("alreadyReviewedTitle")}
                </h2>
                <p className="mx-auto mt-1 max-w-md text-sm text-muted">
                  {rating > 0
                    ? t("submittedDesc", { name: booking.technicianName })
                    : t("alreadyReviewedDesc")}
                </p>
              </div>

              <div className="mt-6 rounded-2xl border border-emerald-200/80 bg-white/90 p-5">
                <div className="flex items-center justify-between gap-2">
                  <div
                    className="flex items-center gap-1 text-amber-500"
                    aria-label={`${submittedReview.rating}/5`}
                  >
                    {[1, 2, 3, 4, 5].map((star) => (
                      <StarIcon
                        key={star}
                        filled={star <= submittedReview.rating}
                        className="h-5 w-5"
                      />
                    ))}
                    <span className="ml-2 text-sm font-bold text-foreground">
                      {submittedReview.rating}/5
                    </span>
                  </div>
                  <span className="text-xs text-muted">
                    {t("reviewedOn", {
                      date: formatDate(submittedReview.createdAt),
                    })}
                  </span>
                </div>
                <p className="mt-3 text-sm text-foreground/90">
                  {submittedReview.comment
                    ? submittedReview.comment
                    : t("noComment")}
                </p>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <Link
                  href="/dashboard/farmer/bookings"
                  className="btn-agri btn-agri-outline border border-primary/35 bg-surface-solid px-5 py-2.5 text-sm font-semibold text-primary hover:bg-surface-tint"
                >
                  {t("backToBookings")}
                </Link>
                <Link
                  href={`/dashboard/farmer/book-technician?technicianId=${encodeURIComponent(
                    booking.technicianId
                  )}`}
                  className="btn-agri btn-agri-primary px-5 py-2.5 text-sm font-semibold text-white"
                >
                  {t("rebookTechnician")}
                </Link>
              </div>
            </section>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="space-y-6 rounded-3xl border border-border bg-surface-solid/95 p-6 shadow-xs sm:p-8"
            >
              <div>
                <label className="block text-sm font-bold text-foreground">
                  {t("ratingLabel")}
                </label>
                <p className="mt-0.5 text-xs text-muted">{t("ratingHint")}</p>

                <div
                  className="mt-4 flex flex-wrap items-center gap-2"
                  onMouseLeave={() => setHoverRating(0)}
                >
                  {[1, 2, 3, 4, 5].map((star) => {
                    const filled = star <= activeStar;
                    return (
                      <button
                        key={star}
                        type="button"
                        aria-label={t("starAria", { count: star })}
                        aria-pressed={rating === star}
                        onMouseEnter={() => setHoverRating(star)}
                        onFocus={() => setHoverRating(star)}
                        onBlur={() => setHoverRating(0)}
                        onClick={() => {
                          setRating(star);
                          setSubmitError(null);
                        }}
                        className={`rounded-2xl border p-2.5 transition-all focus:outline-none focus:ring-2 focus:ring-primary/30 ${
                          filled
                            ? "border-amber-300 bg-amber-50 text-amber-500 scale-105"
                            : "border-border bg-background text-muted/60 hover:border-amber-200 hover:text-amber-400"
                        }`}
                      >
                        <StarIcon filled={filled} className="h-7 w-7 sm:h-8 sm:w-8" />
                      </button>
                    );
                  })}

                  {ratingWordKey && (
                    <span className="ml-2 inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-900">
                      {activeStar}/5 · {t(`ratingWords.${ratingWordKey}`)}
                    </span>
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="review-comment"
                    className="block text-sm font-bold text-foreground"
                  >
                    {t("commentLabel")}
                  </label>
                  <span className="text-xs text-muted">
                    {t("charCount", { count: comment.length })}
                  </span>
                </div>
                <textarea
                  id="review-comment"
                  rows={4}
                  maxLength={1000}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder={t("commentPlaceholder")}
                  className="mt-2 w-full rounded-2xl border border-border bg-background px-4 py-3 text-sm text-foreground placeholder:text-muted/70 outline-none transition-all focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
                />
              </div>

              {submitError && (
                <p
                  role="alert"
                  className="rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700"
                >
                  {submitError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-3">
                <Link
                  href="/dashboard/farmer/bookings"
                  className="btn-agri btn-agri-outline border border-border bg-surface-solid px-5 py-2.5 text-sm font-semibold text-foreground hover:bg-surface-tint"
                >
                  {t("backToBookings")}
                </Link>
                <button
                  type="submit"
                  disabled={submitting || rating === 0}
                  className="btn-agri btn-agri-primary px-6 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting ? t("submitting") : t("submit")}
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </div>
  );
}
