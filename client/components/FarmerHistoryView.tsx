"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import {
  BOOKINGS_KEY,
  DIAGNOSES_KEY,
  DiagnosisRecord,
} from "@/lib/farmer";

type HistoryTab = "ai" | "consultations" | "payments";

interface StoredBooking {
  id: string;
  cropLabel?: string;
  description?: string;
  status: string;
  createdAt?: string;
  advanceAmount?: number;
  finalAmount?: number;
  advancePaid?: boolean;
  finalPaid?: boolean;
}

interface HistoryRow {
  id: string;
  date: string;
  crop: string;
  problem: string;
  statusLabel: string;
  statusClass: string;
  actionHref: string;
}

function subscribeStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getDiagnosesSnapshot(): string {
  try {
    return window.localStorage.getItem(DIAGNOSES_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function getBookingsSnapshot(): string {
  try {
    return window.localStorage.getItem(BOOKINGS_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function getServerSnapshot(): string {
  return "[]";
}

function formatDate(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}/${month}/${day}`;
}

function extractShortCrop(label: string): string {
  const parts = label.split("—");
  return (parts[1] ?? label).trim();
}

function statusPillForDiagnosis(status: DiagnosisRecord["status"]): {
  label: string;
  className: string;
} {
  switch (status) {
    case "APPROVED":
      return {
        label: "Approved",
        className: "border-emerald-300 bg-emerald-50 text-emerald-800",
      };
    case "BOOKED":
      return {
        label: "Booked",
        className: "border-primary/30 bg-surface-tint text-primary",
      };
    case "TECHNICIAN_RECOMMENDED":
      return {
        label: "Tech Rec.",
        className: "border-orange-300 bg-orange-50 text-orange-800",
      };
    default:
      return {
        label: "AI Ready",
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
        label: "Completed",
        className: "border-emerald-300 bg-emerald-50 text-emerald-800",
      };
    case "CONFIRMED":
    case "IN_PROGRESS":
      return {
        label: "Active",
        className: "border-primary/30 bg-surface-tint text-primary",
      };
    case "ACCEPTED_AWAITING_ADVANCE":
      return {
        label: "Pay 20%",
        className: "border-amber-300 bg-amber-50 text-amber-800",
      };
    case "REJECTED":
    case "CANCELLED":
      return {
        label: status === "REJECTED" ? "Rejected" : "Cancelled",
        className: "border-red-200 bg-red-50 text-red-700",
      };
    default:
      return {
        label: "Pending",
        className: "border-amber-300 bg-amber-50 text-amber-800",
      };
  }
}

const TABS: Array<{ key: HistoryTab; label: string }> = [
  { key: "ai", label: "AI Answers" },
  { key: "consultations", label: "Consultations" },
  { key: "payments", label: "Payments" },
];

export function FarmerHistoryView() {
  const [activeTab, setActiveTab] = useState<HistoryTab>("ai");
  const [searchQuery, setSearchQuery] = useState("");

  const rawDiagnoses = useSyncExternalStore(
    subscribeStorage,
    getDiagnosesSnapshot,
    getServerSnapshot
  );
  const rawBookings = useSyncExternalStore(
    subscribeStorage,
    getBookingsSnapshot,
    getServerSnapshot
  );

  let diagnoses: DiagnosisRecord[] = [];
  let bookings: StoredBooking[] = [];
  try {
    const parsedD = JSON.parse(rawDiagnoses);
    if (Array.isArray(parsedD)) diagnoses = parsedD as DiagnosisRecord[];
  } catch {
    diagnoses = [];
  }
  try {
    const parsedB = JSON.parse(rawBookings);
    if (Array.isArray(parsedB)) bookings = parsedB as StoredBooking[];
  } catch {
    bookings = [];
  }

  let rows: HistoryRow[] = [];

  if (activeTab === "ai") {
    rows = diagnoses.map((d) => {
      const pill = statusPillForDiagnosis(d.status);
      return {
        id: d.id,
        date: formatDate(d.approvedAt ?? d.createdAt),
        crop: extractShortCrop(d.categoryLabel),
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
        date: formatDate(b.createdAt),
        crop: b.cropLabel ? extractShortCrop(b.cropLabel) : "Crop",
        problem: b.description ?? "Scheduled consultation",
        statusLabel: pill.label,
        statusClass: pill.className,
        actionHref: "/dashboard/farmer/bookings",
      };
    });
  } else {
    rows = bookings.flatMap((b) => {
      const items: HistoryRow[] = [];
      if (b.advanceAmount !== undefined) {
        items.push({
          id: `${b.id}-adv`,
          date: formatDate(b.createdAt),
          crop: b.cropLabel ? extractShortCrop(b.cropLabel) : "Booking",
          problem: `Advance (20%) · NPR ${b.advanceAmount}`,
          statusLabel: b.advancePaid ? "Paid" : "Pending",
          statusClass: b.advancePaid
            ? "border-emerald-300 bg-emerald-50 text-emerald-800"
            : "border-amber-300 bg-amber-50 text-amber-800",
          actionHref: "/dashboard/farmer/bookings",
        });
      }
      if (b.finalAmount !== undefined && (b.status === "COMPLETED" || b.finalPaid)) {
        items.push({
          id: `${b.id}-fin`,
          date: formatDate(b.createdAt),
          crop: b.cropLabel ? extractShortCrop(b.cropLabel) : "Booking",
          problem: `Final (80%) · NPR ${b.finalAmount}`,
          statusLabel: b.finalPaid ? "Paid" : "Pending",
          statusClass: b.finalPaid
            ? "border-emerald-300 bg-emerald-50 text-emerald-800"
            : "border-amber-300 bg-amber-50 text-amber-800",
          actionHref: "/dashboard/farmer/bookings",
        });
      }
      return items;
    });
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            History
          </h1>
          <p className="mt-1 text-sm text-muted">
            Review your saved AI answers, technician consultations, and payments.
          </p>
        </div>
        <Link
          href="/dashboard/farmer"
          className="btn-agri btn-agri-primary px-5 py-2.5 text-xs font-semibold text-white"
        >
          + New Diagnosis
        </Link>
      </div>

      {/* Centered Search Bar matching wireframe */}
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
            placeholder="Search by crop, problem, or status..."
            aria-label="Search history"
            className="w-full rounded-full border border-border bg-surface-solid/95 py-3 pl-11 pr-4 text-sm text-foreground placeholder:text-muted/70 shadow-xs outline-none transition-all focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
          />
        </div>
      </div>

      {/* 3 Category Tabs matching wireframe */}
      <div
        role="tablist"
        aria-label="History categories"
        className="grid grid-cols-1 gap-3 sm:grid-cols-3"
      >
        {TABS.map((tab) => {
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

      {/* Table matching wireframe columns: Date | Crop | Problem | Status | Action */}
      <div className="overflow-hidden rounded-3xl border border-border bg-surface-solid/90 shadow-xs">
        {filteredRows.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-semibold text-foreground">
              No {activeTab === "ai" ? "AI answers" : activeTab} found yet
            </p>
            <p className="mt-1 text-xs text-muted">
              {trimmedQuery
                ? "Try clearing your search filter."
                : activeTab === "ai"
                  ? "Upload crop or animal photos from your dashboard to see saved AI answers here."
                  : activeTab === "consultations"
                    ? "Book a verified technician after an AI diagnosis to track consultations here."
                    : "Advance (20%) and final (80%) payment records will appear here."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-tint/60 text-xs font-semibold uppercase tracking-wide text-muted">
                  <th className="px-5 py-3.5">Date</th>
                  <th className="px-5 py-3.5">Crop</th>
                  <th className="px-5 py-3.5">Problem</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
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
                      <Link
                        href={row.actionHref}
                        className="btn-agri btn-agri-outline inline-flex items-center border border-border bg-surface-solid px-4 py-1.5 text-xs font-semibold text-primary hover:border-primary/40 hover:bg-surface-tint"
                      >
                        View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
