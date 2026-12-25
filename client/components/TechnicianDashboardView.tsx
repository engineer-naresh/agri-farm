"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ApiError, BookingApiItem, fetchMyBookings } from "@/lib/api";

type DashboardTab = "requests" | "history";

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function getStatusPill(status: string): { label: string; className: string } {
  switch (status) {
    case "PENDING_TECHNICIAN":
      return { label: "Pending", className: "border-amber-300 bg-amber-50 text-amber-800" };
    case "ACCEPTED_AWAITING_ADVANCE":
      return { label: "Awaiting 20%", className: "border-orange-300 bg-orange-50 text-orange-800" };
    case "CONFIRMED":
    case "IN_PROGRESS":
      return { label: "Confirmed", className: "border-primary/30 bg-surface-tint text-primary" };
    case "COMPLETED":
      return { label: "Completed", className: "border-emerald-300 bg-emerald-50 text-emerald-800" };
    default:
      return { label: status, className: "border-red-200 bg-red-50 text-red-700" };
  }
}

export function TechnicianDashboardView({
  defaultTab = "requests",
}: {
  defaultTab?: DashboardTab;
}) {
  const [activeTab, setActiveTab] = useState<DashboardTab>(defaultTab);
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
            : "Please log in as a Technician to view bookings."
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const newRequests = bookings.filter((b) => b.status === "PENDING_TECHNICIAN").length;
  const solved = bookings.filter((b) => b.status === "COMPLETED").length;
  const earningsRs = bookings.reduce((sum, b) => {
    let total = 0;
    if (b.advancePaid) total += b.advanceAmount;
    if (b.finalPaid) total += b.finalAmount;
    return sum + total;
  }, 0);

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
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-3xl border border-border bg-surface-solid/90 p-5 shadow-xs">
          <span className="text-xs font-semibold text-muted">New Requests</span>
          <p className="mt-2 text-3xl font-extrabold text-foreground">{newRequests}</p>
        </div>
        <div className="rounded-3xl border border-border bg-surface-solid/90 p-5 shadow-xs">
          <span className="text-xs font-semibold text-muted">Problems Solved</span>
          <p className="mt-2 text-3xl font-extrabold text-foreground">{solved}</p>
        </div>
        <div className="rounded-3xl border border-border bg-surface-solid/90 p-5 shadow-xs">
          <span className="text-xs font-semibold text-muted">Earnings (Rs)</span>
          <p className="mt-2 text-3xl font-extrabold text-foreground">Rs {earningsRs}</p>
        </div>
      </div>

      <div role="tablist" className="flex flex-wrap gap-3">
        {(["requests", "history"] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            onClick={() => setActiveTab(tab)}
            className={`btn-agri px-7 py-2.5 text-sm font-semibold ${
              activeTab === tab
                ? "btn-agri-primary text-white"
                : "btn-agri-outline border border-border bg-surface-solid text-foreground hover:bg-surface-tint hover:text-primary"
            }`}
          >
            {tab === "requests" ? "Requests" : "History"}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-56 animate-pulse rounded-3xl bg-surface-tint" />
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
      ) : (
        <div className="overflow-hidden rounded-3xl border border-border bg-surface-solid/90 shadow-xs">
          {tableRows.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-muted">
              No {activeTab} in Supabase yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-tint/60 text-xs font-semibold uppercase tracking-wide text-muted">
                    <th className="px-5 py-3.5">Farmer</th>
                    <th className="px-5 py-3.5">Schedule</th>
                    <th className="px-5 py-3.5">Fee</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {tableRows.map((row) => {
                    const pill = getStatusPill(row.status);
                    const canChat =
                      row.status === "CONFIRMED" || row.status === "IN_PROGRESS";

                    return (
                      <tr key={row.id} className="hover:bg-surface-tint/35">
                        <td className="px-5 py-4">
                          <p className="font-semibold text-foreground">{row.farmerName}</p>
                          <p className="text-xs text-muted">{row.farmerDistrict}</p>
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
                          {canChat ? (
                            <Link
                              href={`/dashboard/technician/chat?bookingId=${encodeURIComponent(row.id)}`}
                              className="btn-agri btn-agri-primary inline-flex px-4 py-1.5 text-xs font-semibold text-white"
                            >
                              Open Chat
                            </Link>
                          ) : (
                            <Link
                              href={`/dashboard/technician/requests/${encodeURIComponent(row.id)}`}
                              className="btn-agri btn-agri-outline inline-flex border border-border bg-surface-solid px-4 py-1.5 text-xs font-semibold text-primary hover:bg-surface-tint"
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
