"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import {
  DEFAULT_TECH_REQUESTS,
  TECH_REQUESTS_KEY,
  TechBookingRequest,
  TechRequestStatus,
} from "@/lib/technician";

type DashboardTab = "requests" | "history" | "reviews";

function subscribeStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getRequestsSnapshot(): string {
  try {
    return (
      window.localStorage.getItem(TECH_REQUESTS_KEY) ??
      JSON.stringify(DEFAULT_TECH_REQUESTS)
    );
  } catch {
    return JSON.stringify(DEFAULT_TECH_REQUESTS);
  }
}

function getServerSnapshot(): string {
  return JSON.stringify(DEFAULT_TECH_REQUESTS);
}

function parseRequests(raw: string): TechBookingRequest[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0
      ? (parsed as TechBookingRequest[])
      : DEFAULT_TECH_REQUESTS;
  } catch {
    return DEFAULT_TECH_REQUESTS;
  }
}

function getStatusPill(status: TechRequestStatus): {
  label: string;
  className: string;
} {
  switch (status) {
    case "PENDING_TECHNICIAN":
      return {
        label: "Pending",
        className: "border-amber-300 bg-amber-50 text-amber-800",
      };
    case "ACCEPTED_AWAITING_ADVANCE":
      return {
        label: "Awaiting 20%",
        className: "border-orange-300 bg-orange-50 text-orange-800",
      };
    case "CONFIRMED":
    case "IN_PROGRESS":
      return {
        label: "Confirmed",
        className: "border-primary/30 bg-surface-tint text-primary",
      };
    case "COMPLETED":
      return {
        label: "Completed",
        className: "border-emerald-300 bg-emerald-50 text-emerald-800",
      };
    case "REJECTED":
    default:
      return {
        label: "Rejected",
        className: "border-red-200 bg-red-50 text-red-700",
      };
  }
}

export function TechnicianDashboardView({
  defaultTab = "requests",
}: {
  defaultTab?: DashboardTab;
}) {
  const [activeTab, setActiveTab] = useState<DashboardTab>(defaultTab);

  const rawRequests = useSyncExternalStore(
    subscribeStorage,
    getRequestsSnapshot,
    getServerSnapshot
  );
  const requests = parseRequests(rawRequests);

  const newRequestsCount = requests.filter(
    (r) => r.status === "PENDING_TECHNICIAN"
  ).length;
  const problemsSolvedCount = requests.filter(
    (r) => r.status === "COMPLETED" && r.outcomeNote.trim().length > 0
  ).length;
  const reviewedItems = requests.filter(
    (r) => typeof r.rating === "number" && r.rating > 0
  );
  const avgRating =
    reviewedItems.length > 0
      ? (
          reviewedItems.reduce((sum, item) => sum + (item.rating ?? 0), 0) /
          reviewedItems.length
        ).toFixed(1)
      : "—";
  const earningsRs = requests.reduce((sum, item) => {
    let earned = 0;
    if (item.advancePaid) earned += item.advanceAmount;
    if (item.finalPaid) earned += item.finalAmount;
    return sum + earned;
  }, 0);

  const activeRows = requests.filter(
    (r) =>
      r.status === "PENDING_TECHNICIAN" ||
      r.status === "ACCEPTED_AWAITING_ADVANCE" ||
      r.status === "CONFIRMED" ||
      r.status === "IN_PROGRESS"
  );
  const historyRows = requests.filter(
    (r) => r.status === "COMPLETED" || r.status === "REJECTED"
  );

  const statCards = [
    { label: "New Requests", value: String(newRequestsCount), dot: "bg-harvest" },
    { label: "Problems Solved", value: String(problemsSolvedCount), dot: "bg-accent" },
    {
      label: "Rating",
      value: avgRating === "—" ? "—" : `${avgRating} ★`,
      dot: "bg-amber-500",
    },
    { label: "Earnings (Rs)", value: `Rs ${earningsRs}`, dot: "bg-primary" },
  ];

  const tabs: Array<{ key: DashboardTab; label: string }> = [
    { key: "requests", label: "Requests" },
    { key: "history", label: "History" },
    { key: "reviews", label: "Reviews" },
  ];

  const tableRows = activeTab === "requests" ? activeRows : historyRows;

  return (
    <div className="space-y-6">
      {/* Top 4 Stat Cards matching wireframe */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((card) => (
          <div
            key={card.label}
            className="rounded-3xl border border-border bg-surface-solid/90 p-5 shadow-xs transition-all hover:-translate-y-0.5 hover:border-accent/45"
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

      {/* 3 Tabs matching wireframe: Requests | History | Reviews */}
      <div
        role="tablist"
        aria-label="Technician dashboard tabs"
        className="flex flex-wrap gap-3"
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
              className={`btn-agri px-7 py-2.5 text-sm font-semibold ${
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

      {/* Tab Content */}
      {activeTab === "reviews" ? (
        <div className="space-y-4">
          {reviewedItems.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-border bg-surface-solid/85 p-10 text-center text-sm text-muted">
              No farmer reviews yet. Completed consultations will appear here.
            </div>
          ) : (
            reviewedItems.map((item) => (
              <article
                key={item.id}
                className="rounded-3xl border border-border bg-surface-solid/90 p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-foreground">
                      {item.farmerName}
                    </h2>
                    <p className="text-xs text-muted">
                      {item.crop} · {item.farmerDistrict} · {item.scheduledDate}
                    </p>
                  </div>
                  <span
                    aria-label={`${item.rating} out of 5 stars`}
                    className="inline-flex items-center gap-1 rounded-full border border-harvest/30 bg-amber-50 px-3 py-0.5 text-xs font-bold text-amber-800"
                  >
                    {"★".repeat(item.rating ?? 0)}
                    <span className="ml-1">{item.rating}/5</span>
                  </span>
                </div>
                {item.reviewComment && (
                  <p className="mt-3 text-sm leading-relaxed text-muted">
                    &ldquo;{item.reviewComment}&rdquo;
                  </p>
                )}
              </article>
            ))
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-3xl border border-border bg-surface-solid/90 shadow-xs">
          {tableRows.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-muted">
              No {activeTab === "requests" ? "active booking requests" : "past consultations"} yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-tint/60 text-xs font-semibold uppercase tracking-wide text-muted">
                    <th className="px-5 py-3.5">Farmer</th>
                    <th className="px-5 py-3.5">Crop</th>
                    <th className="px-5 py-3.5">Schedule</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {tableRows.map((row) => {
                    const pill = getStatusPill(row.status);
                    const isConfirmedOrActive =
                      row.status === "CONFIRMED" || row.status === "IN_PROGRESS";

                    return (
                      <tr
                        key={row.id}
                        className="transition-colors hover:bg-surface-tint/35"
                      >
                        <td className="whitespace-nowrap px-5 py-4">
                          <p className="font-semibold text-foreground">
                            {row.farmerName}
                          </p>
                          <p className="text-xs text-muted">
                            {row.farmerDistrict}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 font-medium text-foreground">
                          {row.crop}
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-xs text-muted">
                          <p className="font-medium text-foreground">
                            {row.scheduledDate}
                          </p>
                          <p>{row.scheduledSlot}</p>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4">
                          <span
                            className={`inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-semibold ${pill.className}`}
                          >
                            {pill.label}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-5 py-4 text-right">
                          {isConfirmedOrActive ? (
                            <Link
                              href={`/dashboard/technician/chat?bookingId=${encodeURIComponent(
                                row.id
                              )}`}
                              className="btn-agri btn-agri-primary inline-flex items-center px-4 py-1.5 text-xs font-semibold text-white"
                            >
                              Open Chat
                            </Link>
                          ) : (
                            <Link
                              href={`/dashboard/technician/requests/${encodeURIComponent(
                                row.id
                              )}`}
                              className="btn-agri btn-agri-outline inline-flex items-center border border-border bg-surface-solid px-4 py-1.5 text-xs font-semibold text-primary hover:border-primary/40 hover:bg-surface-tint"
                            >
                              View
                            </Link>
                          )}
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
    </div>
  );
}
