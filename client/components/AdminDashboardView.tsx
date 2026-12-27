"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import {
  ADMIN_DATA_UPDATED_EVENT,
  AdminAnalyticsResponse,
  AdminPaymentApiItem,
  ApiError,
  fetchAdminAnalytics,
  fetchAdminPayments,
  getPaymentScreenshotUrl,
} from "@/lib/api";
import { ProtectedImage } from "@/components/ProtectedImage";

function BarRow({
  label,
  count,
  total,
  barClass,
}: {
  label: string;
  count: number;
  total: number;
  barClass: string;
}) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-foreground">{label}</span>
        <span className="font-mono font-semibold text-muted">
          {count} ({pct}%)
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-tint/80">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

function formatTimestamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function AdminDashboardView() {
  const t = useTranslations("adminDashboard");
  const [data, setData] = useState<AdminAnalyticsResponse | null>(null);
  const [recentPayments, setRecentPayments] = useState<AdminPaymentApiItem[]>([]);
  const [previewShot, setPreviewShot] = useState<AdminPaymentApiItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const load = () => {
      Promise.all([
        fetchAdminAnalytics(),
        fetchAdminPayments({ status: "ALL", page: 1, limit: 5 }),
      ])
        .then(([res, paymentsRes]) => {
          if (!active) return;
          setData(res);
          setRecentPayments(paymentsRes.payments);
          setError(null);
        })
        .catch((err: unknown) => {
          if (!active) return;
          setError(
            err instanceof ApiError
              ? err.message
              : t("errLoad")
          );
        });
    };

    load();
    window.addEventListener(ADMIN_DATA_UPDATED_EVENT, load);
    return () => {
      active = false;
      window.removeEventListener(ADMIN_DATA_UPDATED_EVENT, load);
    };
  }, [t]);

  if (error) {
    return (
      <div className="rounded-3xl border border-red-200 bg-red-50 p-6 text-sm font-medium text-red-700">
        {error}
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 animate-pulse rounded-3xl bg-surface-tint" />
          ))}
        </div>
        <div className="h-56 animate-pulse rounded-3xl bg-surface-tint" />
      </div>
    );
  }

  const bookingCount = (statuses: string[]) =>
    data.bookingsByStatus
      .filter((r) => statuses.includes(r.status))
      .reduce((sum, r) => sum + r.count, 0);

  const paymentCount = (status: string) =>
    data.paymentsByStatus.find((r) => r.status === status)?.count ?? 0;

  const totalPayments = data.paymentsByStatus.reduce((s, r) => s + r.count, 0);
  const bookingsTotal = data.summary.bookings;

  const summaryCards = [
    { label: t("statFarmers"), value: String(data.summary.farmers), dot: "bg-accent" },
    { label: t("statTechnicians"), value: String(data.summary.technicians), dot: "bg-primary" },
    { label: t("statBookings"), value: String(data.summary.bookings), dot: "bg-emerald-600" },
    {
      label: t("statGrossCollected"),
      value: `Rs ${data.summary.grossCollected}`,
      dot: "bg-harvest",
    },
    {
      label: t("statCommission"),
      value: `Rs ${data.summary.adminCommissionRetained}`,
      dot: "bg-primary",
    },
    {
      label: t("statPayoutsConfirmed"),
      value: `Rs ${data.summary.technicianPayoutsConfirmed}`,
      dot: "bg-emerald-600",
    },
    {
      label: t("statDisputedPayouts"),
      value: String(data.summary.disputedPayouts),
      dot: "bg-red-500",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-muted">
          {t("subtitle")}
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryCards.map((card) => (
          <div
            key={card.label}
            className="rounded-3xl border border-border bg-surface-solid/90 p-5 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-muted">
                {card.label}
              </span>
              <span className={`h-2.5 w-2.5 rounded-full ${card.dot}`} />
            </div>
            <p className="mt-3 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
              {card.value}
            </p>
          </div>
        ))}
      </div>

      {/* 2 Action Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Link
          href="/dashboard/admin/verification"
          className="btn-agri group flex items-center justify-between rounded-3xl border-2 border-amber-300/70 bg-amber-50/70 p-5 text-left shadow-xs hover:border-amber-400 hover:bg-amber-50"
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
              {t("actionRequired")}
            </p>
            <h2 className="mt-1 text-lg font-extrabold text-foreground">
              {t("pendingVerificationTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              {t("pendingVerificationDesc")}
            </p>
          </div>
          <span className="flex h-12 min-w-[48px] items-center justify-center rounded-full bg-harvest px-3 text-lg font-extrabold text-white shadow-sm">
            {data.summary.pendingVerification}
          </span>
        </Link>

        <Link
          href="/dashboard/admin/records?tab=payments"
          className="btn-agri group flex items-center justify-between rounded-3xl border-2 border-primary/30 bg-surface-tint/75 p-5 text-left shadow-xs hover:border-primary/60 hover:bg-surface-tint"
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">
              {t("actionRequired")}
            </p>
            <h2 className="mt-1 text-lg font-extrabold text-foreground">
              {t("paymentsPayoutsTitle")}
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              {t("paymentsPayoutsDesc", {
                review: data.summary.pendingPaymentReviews,
                transfer: data.summary.pendingPayoutTransfers,
                disputed: data.summary.disputedPayouts,
              })}
            </p>
          </div>
          <span className="flex h-12 min-w-[48px] items-center justify-center rounded-full bg-primary px-3 text-lg font-extrabold text-white shadow-sm">
            {data.summary.pendingPaymentReviews + data.summary.pendingPayoutTransfers + data.summary.disputedPayouts}
          </span>
        </Link>
      </div>

      {/* 2 Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-3xl border border-border bg-surface-solid/95 p-5 shadow-xs sm:p-6">
          <h2 className="mb-4 text-base font-bold text-foreground">
            {t("bookingsByStatus")}
          </h2>
          <div className="space-y-3">
            <BarRow label={t("statusPending")} count={bookingCount(["PENDING_TECHNICIAN"])} total={bookingsTotal} barClass="bg-amber-400" />
            <BarRow label={t("statusAwaitingAdvance")} count={bookingCount(["ACCEPTED_AWAITING_ADVANCE"])} total={bookingsTotal} barClass="bg-orange-400" />
            <BarRow label={t("statusConfirmed")} count={bookingCount(["CONFIRMED", "IN_PROGRESS"])} total={bookingsTotal} barClass="bg-accent" />
            <BarRow label={t("statusCompleted")} count={bookingCount(["COMPLETED"])} total={bookingsTotal} barClass="bg-primary" />
            <BarRow label={t("statusDisputed")} count={bookingCount(["DISPUTED"])} total={bookingsTotal} barClass="bg-red-500" />
            <BarRow label={t("statusRejected")} count={bookingCount(["REJECTED", "CANCELLED", "EXPIRED"])} total={bookingsTotal} barClass="bg-slate-400" />
          </div>
        </section>

        <section className="rounded-3xl border border-border bg-surface-solid/95 p-5 shadow-xs sm:p-6">
          <h2 className="mb-4 text-base font-bold text-foreground">
            {t("paymentsChartTitle")}
          </h2>
          <div className="space-y-4">
            <BarRow label={t("payConfirmed")} count={paymentCount("ADMIN_CONFIRMED") + paymentCount("SUCCESS")} total={totalPayments} barClass="bg-emerald-600" />
            <BarRow label={t("payAwaiting")} count={paymentCount("AWAITING_ADMIN_REVIEW") + paymentCount("PENDING")} total={totalPayments} barClass="bg-harvest" />
            <BarRow label={t("payRejected")} count={paymentCount("ADMIN_REJECTED") + paymentCount("FAILED")} total={totalPayments} barClass="bg-red-500" />
          </div>
        </section>
      </div>

      {/* Recent Payment Proofs Queue */}
      <section className="overflow-hidden rounded-3xl border border-border bg-surface-solid/95 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-tint/45 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-foreground">
              {t("recentPaymentsTitle")}
            </h2>
            <p className="text-xs text-muted">
              {t("recentPaymentsSubtitle")}
            </p>
          </div>
          <Link
            href="/dashboard/admin/records?tab=payments"
            className="btn-agri btn-agri-outline border border-primary/30 bg-surface-solid px-4 py-1.5 text-xs font-semibold text-primary hover:bg-surface-tint"
          >
            {t("manageAllPayments")}
          </Link>
        </div>

        {recentPayments.length === 0 ? (
          <div className="px-6 py-8 text-center text-xs text-muted">
            {t("noPaymentsYet")}
          </div>
        ) : (
          <div className="divide-y divide-border/70">
            {recentPayments.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs"
              >
                <div className="space-y-0.5">
                  <p className="font-semibold text-foreground">
                    {p.farmerName} &rarr; {p.technicianName}{" "}
                    <span className="font-normal text-muted">
                      ({p.paymentType} · {p.provider})
                    </span>
                  </p>
                  <p className="text-muted">
                    Rs {p.amount} · {t("techGets", { amount: p.technicianPayoutAmount })}
                    {p.adminCommissionAmount > 0
                      ? ` · ${t("adminFee", { amount: p.adminCommissionAmount })}`
                      : ""}
                    {p.technicianPayoutAccount.accountNumber
                      ? ` · A/C: ${p.technicianPayoutAccount.accountNumber}`
                      : ""}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      p.status === "ADMIN_CONFIRMED" || p.status === "SUCCESS"
                        ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                        : p.status === "ADMIN_REJECTED" || p.status === "FAILED"
                          ? "border-red-200 bg-red-50 text-red-700"
                          : "border-amber-300 bg-amber-50 text-amber-800"
                    }`}
                  >
                    {p.status.replaceAll("_", " ")}
                  </span>
                  {p.hasScreenshot ? (
                    <button
                      type="button"
                      onClick={() => setPreviewShot(p)}
                      className="btn-agri btn-agri-outline border border-primary/30 bg-surface-tint px-3 py-1 font-semibold text-primary"
                    >
                      {t("viewScreenshot")}
                    </button>
                  ) : (
                    <span className="text-[11px] text-muted">{t("noScreenshot")}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {previewShot && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewShot(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/70 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-pop-in flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-border bg-surface-solid shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  {t("modalTitle", { amount: previewShot.amount })}
                </h2>
                <p className="text-xs text-muted">
                  {previewShot.farmerName} &rarr; {previewShot.technicianName} · {previewShot.provider}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href="/dashboard/admin/records?tab=payments"
                  className="btn-agri btn-agri-outline border border-primary/30 bg-surface-tint px-3.5 py-1.5 text-xs font-semibold text-primary"
                >
                  {t("openInPayments")}
                </Link>
                <button
                  type="button"
                  onClick={() => setPreviewShot(null)}
                  className="btn-agri btn-agri-primary px-4 py-1.5 text-xs font-semibold text-white"
                >
                  {t("close")}
                </button>
              </div>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-auto bg-background/70 p-4">
              <ProtectedImage
                url={getPaymentScreenshotUrl(previewShot.id)}
                alt={t("modalTitle", { amount: previewShot.amount })}
                hasFile={previewShot.hasScreenshot}
                className="max-h-[70vh] max-w-full rounded-2xl object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* Recent Admin Actions */}
      <section className="overflow-hidden rounded-3xl border border-border bg-surface-solid/95 shadow-xs">
        <div className="border-b border-border bg-surface-tint/45 px-5 py-3.5">
          <h2 className="text-base font-bold text-foreground">
            {t("recentActionsTitle")}
          </h2>
        </div>

        {data.auditLogs.length === 0 ? (
          <div className="px-6 py-8 text-center text-xs text-muted">
            {t("noActionsYet")}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-semibold uppercase tracking-wide text-muted">
                  <th className="px-5 py-3">{t("colAdmin")}</th>
                  <th className="px-5 py-3">{t("colAction")}</th>
                  <th className="px-5 py-3">{t("colTarget")}</th>
                  <th className="px-5 py-3 text-right">{t("colTime")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {data.auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-surface-tint/30">
                    <td className="whitespace-nowrap px-5 py-3.5 text-xs font-medium text-muted">
                      {log.adminEmail}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <span className="inline-flex rounded-full border border-primary/25 bg-surface-tint px-2.5 py-0.5 text-[11px] font-semibold text-primary">
                        {log.action.replaceAll("_", " ")}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-sm font-semibold text-foreground">
                      {log.target}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right font-mono text-xs text-muted">
                      {formatTimestamp(log.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
