"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import {
  AiRequestApiItem,
  ApiError,
  BookingApiItem,
  deleteAiRequestApi,
  deleteBookingApi,
  fetchMyAiRequests,
  fetchMyBookings,
} from "@/lib/api";
import { ConfirmDeleteModal, TrashIcon } from "@/components/ConfirmDeleteModal";

type HistoryTab = "ai" | "consultations" | "payments";

interface HistoryRow {
  id: string;
  entityId: string;
  kind: "ai" | "booking" | "payment";
  date: string;
  crop: string;
  problem: string;
  statusLabel: string;
  statusClass: string;
  actionHref: string;
}

function formatDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}/${month}/${day}`;
}

export function FarmerHistoryView() {
  const t = useTranslations("farmerHistory");
  const tc = useTranslations("common");
  const tCrops = useTranslations("crops");
  const [activeTab, setActiveTab] = useState<HistoryTab>("ai");
  const [searchQuery, setSearchQuery] = useState("");
  const [diagnoses, setDiagnoses] = useState<AiRequestApiItem[]>([]);
  const [bookings, setBookings] = useState<BookingApiItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<HistoryRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const tabs: Array<{ key: HistoryTab; label: string }> = [
    { key: "ai", label: t("tabAi") },
    { key: "consultations", label: t("tabConsultations") },
    { key: "payments", label: t("tabPayments") },
  ];

  function statusPillForDiagnosis(status: string): {
    label: string;
    className: string;
  } {
    switch (status) {
      case "RESOLVED":
      case "APPROVED":
        return {
          label: t("status.approved"),
          className: "border-emerald-300 bg-emerald-50 text-emerald-800",
        };
      case "BOOKED":
        return {
          label: t("status.booked"),
          className: "border-primary/30 bg-surface-tint text-primary",
        };
      case "TECHNICIAN_RECOMMENDED":
        return {
          label: t("status.techRec"),
          className: "border-orange-300 bg-orange-50 text-orange-800",
        };
      case "FAILED":
        return {
          label: t("status.failed"),
          className: "border-red-200 bg-red-50 text-red-700",
        };
      default:
        return {
          label: t("status.aiReady"),
          className: "border-border bg-background text-muted",
        };
    }
  }

  function statusPillForBooking(status: string): {
    label: string;
    className: string;
  } {
    switch (status) {
      case "COMPLETED":
        return {
          label: t("status.completed"),
          className: "border-emerald-300 bg-emerald-50 text-emerald-800",
        };
      case "CONFIRMED":
      case "IN_PROGRESS":
        return {
          label: t("status.active"),
          className: "border-primary/30 bg-surface-tint text-primary",
        };
      case "ACCEPTED_AWAITING_ADVANCE":
        return {
          label: t("status.pay20"),
          className: "border-amber-300 bg-amber-50 text-amber-800",
        };
      case "REJECTED":
      case "CANCELLED":
        return {
          label: status === "REJECTED" ? t("status.rejected") : t("status.cancelled"),
          className: "border-red-200 bg-red-50 text-red-700",
        };
      default:
        return {
          label: t("status.pending"),
          className: "border-amber-300 bg-amber-50 text-amber-800",
        };
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([fetchMyAiRequests(), fetchMyBookings()])
      .then(([aiRes, bookRes]) => {
        if (!active) return;
        setDiagnoses(aiRes.requests);
        setBookings(bookRes.bookings);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof ApiError
            ? err.message
            : t("errLoad")
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [t]);

  let rows: HistoryRow[] = [];

  if (activeTab === "ai") {
    rows = diagnoses.map((d) => {
      const pill = statusPillForDiagnosis(d.status);
      return {
        id: d.id,
        entityId: d.id,
        kind: "ai",
        date: formatDate(d.approvedAt ?? d.createdAt),
        crop: tCrops.has(d.cropCode) ? tCrops(d.cropCode) : d.cropName,
        problem: d.description,
        statusLabel: pill.label,
        statusClass: pill.className,
        actionHref: `/dashboard/farmer/ai-response?id=${encodeURIComponent(d.id)}`,
      };
    });
  } else if (activeTab === "consultations") {
    rows = bookings.map((b) => {
      const pill = statusPillForBooking(b.status);
      return {
        id: b.id,
        entityId: b.id,
        kind: "booking",
        date: formatDate(b.createdAt),
        crop: b.technicianSpecialization || t("tabConsultations"),
        problem: b.farmerNote || b.technicianName,
        statusLabel: pill.label,
        statusClass: pill.className,
        actionHref: "/dashboard/farmer/bookings",
      };
    });
  } else {
    rows = bookings.flatMap((b) => {
      const items: HistoryRow[] = [];
      items.push({
        id: `${b.id}-adv`,
        entityId: b.id,
        kind: "payment",
        date: formatDate(b.createdAt),
        crop: b.technicianName,
        problem: t("advancePayment", { amount: b.advanceAmount }),
        statusLabel: b.advancePaid ? t("paid") : t("pending"),
        statusClass: b.advancePaid
          ? "border-emerald-300 bg-emerald-50 text-emerald-800"
          : "border-amber-300 bg-amber-50 text-amber-800",
        actionHref: "/dashboard/farmer/bookings",
      });
      if (b.status === "COMPLETED" || b.finalPaid) {
        items.push({
          id: `${b.id}-fin`,
          entityId: b.id,
          kind: "payment",
          date: formatDate(b.createdAt),
          crop: b.technicianName,
          problem: t("finalPayment", { amount: b.finalAmount }),
          statusLabel: b.finalPaid ? t("paid") : t("pending"),
          statusClass: b.finalPaid
            ? "border-emerald-300 bg-emerald-50 text-emerald-800"
            : "border-amber-300 bg-amber-50 text-amber-800",
          actionHref: "/dashboard/farmer/bookings",
        });
      }
      return items;
    });
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setError(null);
    setDeleting(true);
    try {
      if (deleteTarget.kind === "ai") {
        await deleteAiRequestApi(deleteTarget.entityId);
        setDiagnoses((prev) => prev.filter((d) => d.id !== deleteTarget.entityId));
      } else {
        await deleteBookingApi(deleteTarget.entityId);
        setBookings((prev) => prev.filter((b) => b.id !== deleteTarget.entityId));
      }
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("errDelete"));
    } finally {
      setDeleting(false);
    }
  }

  const trimmedQuery = searchQuery.trim().toLowerCase();
  const filteredRows = trimmedQuery
    ? rows.filter(
        (r) =>
          r.crop.toLowerCase().includes(trimmedQuery) ||
          r.problem.toLowerCase().includes(trimmedQuery) ||
          r.statusLabel.toLowerCase().includes(trimmedQuery) ||
          r.date.toLowerCase().includes(trimmedQuery)
      )
    : rows;

  const activeTabLabel =
    activeTab === "ai"
      ? t("tabAi")
      : activeTab === "consultations"
        ? t("tabConsultations")
        : t("tabPayments");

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
          href="/dashboard/farmer"
          className="btn-agri btn-agri-primary px-5 py-2.5 text-xs font-semibold text-white"
        >
          {t("newDiagnosis")}
        </Link>
      </div>

      {error && (
        <div className="rounded-3xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      <div className="mx-auto max-w-xl">
        <div className="relative">
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchLabel")}
            className="w-full rounded-full border border-border bg-surface-solid/95 py-3 pl-11 pr-4 text-sm text-foreground placeholder:text-muted/70 shadow-xs outline-none transition-all focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
          />
        </div>
      </div>

      <div
        role="tablist"
        aria-label={t("tabsLabel")}
        className="grid grid-cols-1 gap-3 sm:grid-cols-3"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.key)}
              className={`btn-agri px-5 py-3.5 text-sm font-semibold ${
                isActive
                  ? "btn-agri-primary text-white"
                  : "btn-agri-outline border border-border bg-surface-solid/85 text-foreground hover:border-accent hover:bg-surface-tint hover:text-primary"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="overflow-hidden rounded-3xl border border-border bg-surface-solid/90 shadow-xs">
        {loading ? (
          <div className="p-8 text-center text-sm text-muted">{t("loading")}</div>
        ) : filteredRows.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-semibold text-foreground">
              {t("emptyTitle", { tab: activeTabLabel })}
            </p>
            <p className="mt-1 text-xs text-muted">
              {trimmedQuery
                ? t("emptySearch")
                : activeTab === "ai"
                  ? t("emptyAi")
                  : activeTab === "consultations"
                    ? t("emptyConsultations")
                    : t("emptyPayments")}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-tint/60 text-xs font-semibold uppercase tracking-wide text-muted">
                  <th className="px-5 py-3.5">{t("colDate")}</th>
                  <th className="px-5 py-3.5">{t("colCrop")}</th>
                  <th className="px-5 py-3.5">{t("colProblem")}</th>
                  <th className="px-5 py-3.5">{t("colStatus")}</th>
                  <th className="px-5 py-3.5 text-right">{t("colAction")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {filteredRows.map((row) => (
                  <tr
                    key={row.id}
                    className="transition-colors hover:bg-surface-tint/35"
                  >
                    <td className="whitespace-nowrap px-5 py-4 font-mono text-xs text-muted">
                      {row.date}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 font-semibold text-foreground">
                      {row.crop}
                    </td>
                    <td className="max-w-[240px] truncate px-5 py-4 text-muted">
                      {row.problem}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <span
                        className={`inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-semibold ${row.statusClass}`}
                      >
                        {row.statusLabel}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Link
                          href={row.actionHref}
                          className="btn-agri btn-agri-outline inline-flex items-center border border-border bg-surface-solid px-4 py-1.5 text-xs font-semibold text-primary hover:border-primary/40 hover:bg-surface-tint"
                        >
                          {tc("view")}
                        </Link>
                        {row.kind !== "payment" && (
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
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title={
          deleteTarget?.kind === "ai"
            ? t("deleteAiTitle")
            : t("deleteBookingTitle")
        }
        description={
          deleteTarget?.kind === "ai"
            ? t("deleteAiDesc")
            : t("deleteBookingDesc")
        }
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
