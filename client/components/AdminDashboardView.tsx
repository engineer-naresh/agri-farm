"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import {
  getAdminServerSnapshot,
  getAdminStoreSnapshot,
  parseAdminStore,
  subscribeAdminStore,
} from "@/lib/admin";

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

export function AdminDashboardView() {
  const rawStore = useSyncExternalStore(
    subscribeAdminStore,
    getAdminStoreSnapshot,
    getAdminServerSnapshot
  );
  const store = parseAdminStore(rawStore);

  const farmersCount = store.users.filter((u) => u.role === "FARMER").length;
  const techniciansCount = store.users.filter(
    (u) => u.role === "TECHNICIAN"
  ).length;
  const bookingsCount = store.bookings.length;
  const amountCollected = store.payments
    .filter((p) => p.status === "SUCCESS")
    .reduce((sum, p) => sum + p.amount, 0);

  const pendingVerificationCount = store.technicians.filter(
    (t) => t.status === "PENDING"
  ).length;
  const pendingQrCount = store.payments.filter(
    (p) => p.provider === "QR" && p.status === "PENDING"
  ).length;

  // Bookings by status
  const bkPending = store.bookings.filter(
    (b) => b.status === "PENDING_TECHNICIAN"
  ).length;
  const bkAwaiting = store.bookings.filter(
    (b) => b.status === "ACCEPTED_AWAITING_ADVANCE"
  ).length;
  const bkActive = store.bookings.filter(
    (b) => b.status === "CONFIRMED" || b.status === "IN_PROGRESS"
  ).length;
  const bkCompleted = store.bookings.filter(
    (b) => b.status === "COMPLETED"
  ).length;
  const bkDisputed = store.bookings.filter(
    (b) => b.status === "DISPUTED"
  ).length;
  const bkClosed = store.bookings.filter(
    (b) =>
      b.status === "REJECTED" ||
      b.status === "CANCELLED" ||
      b.status === "EXPIRED"
  ).length;

  // Payments by status
  const payTotal = store.payments.length;
  const paySuccess = store.payments.filter((p) => p.status === "SUCCESS").length;
  const payPending = store.payments.filter((p) => p.status === "PENDING").length;
  const payFailed = store.payments.filter((p) => p.status === "FAILED").length;

  const summaryCards = [
    { label: "Farmers", value: String(farmersCount), dot: "bg-accent" },
    { label: "Technicians", value: String(techniciansCount), dot: "bg-primary" },
    { label: "Bookings", value: String(bookingsCount), dot: "bg-emerald-600" },
    {
      label: "Amount Collected",
      value: `Rs ${amountCollected}`,
      dot: "bg-harvest",
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          Admin Dashboard
        </h1>
        <p className="mt-1 text-sm text-muted">
          Platform overview, pending KYC approvals, QR verifications, and audit activity.
        </p>
      </div>

      {/* 4 Summary Cards */}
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

      {/* 2 Action Cards: Pending verification | QR to verify */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Link
          href="/dashboard/admin/verification"
          className="btn-agri group flex items-center justify-between rounded-3xl border-2 border-amber-300/70 bg-amber-50/70 p-5 text-left shadow-xs hover:border-amber-400 hover:bg-amber-50"
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-800">
              Action Required
            </p>
            <h2 className="mt-1 text-lg font-extrabold text-foreground">
              Pending verification
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Review technician profiles &amp; private KYC documents
            </p>
          </div>
          <span className="flex h-12 min-w-[48px] items-center justify-center rounded-full bg-harvest px-3 text-lg font-extrabold text-white shadow-sm">
            {pendingVerificationCount}
          </span>
        </Link>

        <Link
          href="/dashboard/admin/records?tab=payments"
          className="btn-agri group flex items-center justify-between rounded-3xl border-2 border-primary/30 bg-surface-tint/75 p-5 text-left shadow-xs hover:border-primary/60 hover:bg-surface-tint"
        >
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">
              Action Required
            </p>
            <h2 className="mt-1 text-lg font-extrabold text-foreground">
              QR to verify
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Confirm received funds before approving QR payments
            </p>
          </div>
          <span className="flex h-12 min-w-[48px] items-center justify-center rounded-full bg-primary px-3 text-lg font-extrabold text-white shadow-sm">
            {pendingQrCount}
          </span>
        </Link>
      </div>

      {/* 2 Charts Row: Bookings by status | Payments success/failed */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="rounded-3xl border border-border bg-surface-solid/95 p-5 shadow-xs sm:p-6">
          <h2 className="mb-4 text-base font-bold text-foreground">
            Bookings by Status
          </h2>
          <div className="space-y-3">
            <BarRow label="Pending" count={bkPending} total={bookingsCount} barClass="bg-amber-400" />
            <BarRow label="Awaiting 20% Advance" count={bkAwaiting} total={bookingsCount} barClass="bg-orange-400" />
            <BarRow label="Confirmed / Active" count={bkActive} total={bookingsCount} barClass="bg-accent" />
            <BarRow label="Completed" count={bkCompleted} total={bookingsCount} barClass="bg-primary" />
            <BarRow label="Disputed" count={bkDisputed} total={bookingsCount} barClass="bg-red-500" />
            <BarRow label="Rejected / Cancelled" count={bkClosed} total={bookingsCount} barClass="bg-slate-400" />
          </div>
        </section>

        <section className="rounded-3xl border border-border bg-surface-solid/95 p-5 shadow-xs sm:p-6">
          <h2 className="mb-4 text-base font-bold text-foreground">
            Payments Success / Failed
          </h2>
          <div className="space-y-4">
            <BarRow label="Success" count={paySuccess} total={payTotal} barClass="bg-emerald-600" />
            <BarRow label="Pending (QR Verification)" count={payPending} total={payTotal} barClass="bg-harvest" />
            <BarRow label="Failed" count={payFailed} total={payTotal} barClass="bg-red-500" />
          </div>

          <p className="mt-5 rounded-2xl border border-border bg-background/70 px-4 py-2.5 text-xs text-muted">
            Metrics represent server-side PostgreSQL aggregate totals in production.
          </p>
        </section>
      </div>

      {/* Recent Admin Actions (Audit Log) */}
      <section className="overflow-hidden rounded-3xl border border-border bg-surface-solid/95 shadow-xs">
        <div className="border-b border-border bg-surface-tint/45 px-5 py-3.5">
          <h2 className="text-base font-bold text-foreground">
            Recent Admin Actions
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs font-semibold uppercase tracking-wide text-muted">
                <th className="px-5 py-3">Admin</th>
                <th className="px-5 py-3">Action</th>
                <th className="px-5 py-3">Target</th>
                <th className="px-5 py-3 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {store.auditLogs.slice(0, 6).map((log) => (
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
                    {log.createdAt}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
