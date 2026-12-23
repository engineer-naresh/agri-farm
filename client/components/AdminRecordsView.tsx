"use client";

import { useSearchParams } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { getAuthSession } from "@/lib/auth";
import {
  AdminUserRecord,
  createAuditEntry,
  getAdminServerSnapshot,
  getAdminStoreSnapshot,
  parseAdminStore,
  saveAdminStore,
  subscribeAdminStore,
} from "@/lib/admin";

type RecordsTab = "users" | "bookings" | "payments";
const PAGE_SIZE = 5;

export function AdminRecordsView() {
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const initialTab: RecordsTab =
    tabParam === "payments"
      ? "payments"
      : tabParam === "bookings"
        ? "bookings"
        : "users";

  const rawStore = useSyncExternalStore(
    subscribeAdminStore,
    getAdminStoreSnapshot,
    getAdminServerSnapshot
  );
  const store = parseAdminStore(rawStore);

  const [activeTab, setActiveTab] = useState<RecordsTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [selectedUser, setSelectedUser] = useState<AdminUserRecord | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  function switchTab(next: RecordsTab) {
    setActiveTab(next);
    setSearchQuery("");
    setStatusFilter("ALL");
    setPage(1);
    setSelectedUser(null);
    setFeedback(null);
  }

  function handleToggleUserActive(user: AdminUserRecord) {
    const adminEmail = getAuthSession()?.email ?? "admin@gmail.com";
    const nextActive = !user.isActive;
    saveAdminStore({
      ...store,
      users: store.users.map((u) =>
        u.id === user.id ? { ...u, isActive: nextActive } : u
      ),
      auditLogs: [
        createAuditEntry(
          adminEmail,
          nextActive ? "REACTIVATE_USER" : "DEACTIVATE_USER",
          user.name,
          null
        ),
        ...store.auditLogs,
      ],
    });
    if (selectedUser?.id === user.id) {
      setSelectedUser({ ...user, isActive: nextActive });
    }
    setFeedback(
      `${user.name} account ${nextActive ? "reactivated" : "deactivated"} and logged.`
    );
  }

  function handleResolveDispute(bookingId: string) {
    const target = store.bookings.find((b) => b.id === bookingId);
    if (!target) return;
    const adminEmail = getAuthSession()?.email ?? "admin@gmail.com";
    saveAdminStore({
      ...store,
      bookings: store.bookings.map((b) =>
        b.id === bookingId ? { ...b, status: "COMPLETED" } : b
      ),
      auditLogs: [
        createAuditEntry(
          adminEmail,
          "RESOLVE_DISPUTE",
          `${target.id} (${target.farmerName})`,
          "Dispute reviewed and resolved."
        ),
        ...store.auditLogs,
      ],
    });
    setFeedback(
      `Dispute on booking ${bookingId} marked resolved and recorded in Audit Log.`
    );
  }

  function handleVerifyQr(paymentId: string) {
    const payment = store.payments.find((p) => p.id === paymentId);
    if (!payment || payment.provider !== "QR" || payment.status !== "PENDING") {
      return;
    }
    const adminEmail = getAuthSession()?.email ?? "admin@gmail.com";

    saveAdminStore({
      ...store,
      payments: store.payments.map((p) =>
        p.id === paymentId ? { ...p, status: "SUCCESS" } : p
      ),
      bookings: store.bookings.map((b) =>
        b.id === payment.bookingId && payment.paymentType === "ADVANCE"
          ? { ...b, status: "CONFIRMED" }
          : b
      ),
      auditLogs: [
        createAuditEntry(
          adminEmail,
          "VERIFY_QR_PAYMENT",
          `${payment.id} · Rs ${payment.amount} (${payment.paymentType})`,
          `Confirmed funds arrived for ref ${payment.referenceId}.`
        ),
        ...store.auditLogs,
      ],
    });

    setFeedback(
      payment.paymentType === "ADVANCE"
        ? `QR payment ${payment.id} verified. Booking ${payment.bookingId} moved to CONFIRMED and chat is now open.`
        : `Final QR payment ${payment.id} verified as SUCCESS.`
    );
  }

  const q = searchQuery.trim().toLowerCase();

  // Filtered datasets
  const filteredUsers = store.users.filter((u) => {
    if (statusFilter === "ACTIVE" && !u.isActive) return false;
    if (statusFilter === "INACTIVE" && u.isActive) return false;
    if (!q) return true;
    return (
      u.name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q) ||
      u.district.toLowerCase().includes(q)
    );
  });

  const filteredBookings = store.bookings.filter((b) => {
    if (statusFilter !== "ALL" && b.status !== statusFilter) return false;
    if (!q) return true;
    return (
      b.id.toLowerCase().includes(q) ||
      b.farmerName.toLowerCase().includes(q) ||
      b.technicianName.toLowerCase().includes(q) ||
      b.crop.toLowerCase().includes(q)
    );
  });

  const filteredPayments = store.payments.filter((p) => {
    if (statusFilter !== "ALL" && p.status !== statusFilter) return false;
    if (!q) return true;
    return (
      p.id.toLowerCase().includes(q) ||
      p.bookingId.toLowerCase().includes(q) ||
      p.farmerName.toLowerCase().includes(q) ||
      p.provider.toLowerCase().includes(q) ||
      p.referenceId.toLowerCase().includes(q)
    );
  });

  const currentListLength =
    activeTab === "users"
      ? filteredUsers.length
      : activeTab === "bookings"
        ? filteredBookings.length
        : filteredPayments.length;

  const totalPages = Math.max(1, Math.ceil(currentListLength / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * PAGE_SIZE;

  const pagedUsers = filteredUsers.slice(startIdx, startIdx + PAGE_SIZE);
  const pagedBookings = filteredBookings.slice(startIdx, startIdx + PAGE_SIZE);
  const pagedPayments = filteredPayments.slice(startIdx, startIdx + PAGE_SIZE);

  const tabs: Array<{ key: RecordsTab; label: string }> = [
    { key: "users", label: "Users" },
    { key: "bookings", label: "Bookings" },
    { key: "payments", label: "Payments" },
  ];

  const filterOptions =
    activeTab === "users"
      ? [
          { value: "ALL", label: "All Statuses" },
          { value: "ACTIVE", label: "Active" },
          { value: "INACTIVE", label: "Inactive" },
        ]
      : activeTab === "bookings"
        ? [
            { value: "ALL", label: "All Statuses" },
            { value: "PENDING_TECHNICIAN", label: "Pending" },
            { value: "ACCEPTED_AWAITING_ADVANCE", label: "Awaiting 20%" },
            { value: "CONFIRMED", label: "Confirmed" },
            { value: "COMPLETED", label: "Completed" },
            { value: "DISPUTED", label: "Disputed" },
            { value: "REJECTED", label: "Rejected" },
          ]
        : [
            { value: "ALL", label: "All Statuses" },
            { value: "PENDING", label: "Pending" },
            { value: "SUCCESS", label: "Success" },
            { value: "FAILED", label: "Failed" },
          ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          Records
        </h1>
        <p className="mt-1 text-sm text-muted">
          Manage platform users, inspect bookings &amp; disputes, and verify manual QR payments.
        </p>
      </div>

      {/* 3 Tabs: Users | Bookings | Payments */}
      <div
        role="tablist"
        aria-label="Admin records tabs"
        className="flex flex-wrap gap-2.5"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => switchTab(tab.key)}
              className={`btn-agri px-6 py-2.5 text-sm font-semibold ${
                isActive
                  ? "btn-agri-primary text-white"
                  : "btn-agri-outline border border-border bg-surface-solid text-foreground hover:border-accent hover:bg-surface-tint hover:text-primary"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* QR Policy Banner */}
      {activeTab === "payments" && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50/80 px-4 py-3 text-xs font-medium text-amber-900">
          Before clicking <span className="font-bold">Verify QR</span>, confirm that funds actually arrived in the official account — a screenshot alone is never proof of payment.
        </div>
      )}

      {/* Search + Status Filter */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_200px]">
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setPage(1);
          }}
          placeholder={`Search ${activeTab}...`}
          aria-label={`Search ${activeTab}`}
          className="w-full rounded-full border border-border bg-surface-solid/95 px-4 py-2.5 text-sm text-foreground placeholder:text-muted/70 outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
        />

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by status"
          className="w-full rounded-full border border-border bg-surface-solid/95 px-4 py-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
        >
          {filterOptions.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {feedback && (
        <p
          role="status"
          className="animate-pop-in rounded-2xl border border-accent/35 bg-surface-tint px-4 py-3 text-xs font-medium text-primary"
        >
          {feedback}
        </p>
      )}

      {/* Selected User Detail Drawer */}
      {activeTab === "users" && selectedUser && (
        <div className="animate-pop-in flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-primary/25 bg-surface-tint/65 p-5 text-xs">
          <div className="space-y-1">
            <p className="text-sm font-bold text-foreground">
              {selectedUser.name}{" "}
              <span className="ml-1 rounded-full bg-surface-solid px-2.5 py-0.5 text-[10px] font-semibold text-primary">
                {selectedUser.role}
              </span>
            </p>
            <p className="text-muted">
              {selectedUser.email} · {selectedUser.phone} · {selectedUser.district}
            </p>
            <p className="text-muted">
              Joined: {selectedUser.joinedAt} · Account:{" "}
              <span className="font-semibold text-foreground">
                {selectedUser.isActive ? "Active" : "Inactive"}
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSelectedUser(null)}
            className="btn-agri btn-agri-outline border border-border bg-surface-solid px-4 py-1.5 font-semibold text-muted hover:text-primary"
          >
            Close
          </button>
        </div>
      )}

      {/* Tables */}
      <div className="overflow-hidden rounded-3xl border border-border bg-surface-solid/95 shadow-xs">
        <div className="overflow-x-auto">
          {activeTab === "users" && (
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-tint/55 text-xs font-semibold uppercase tracking-wide text-muted">
                  <th className="px-5 py-3.5">Name</th>
                  <th className="px-5 py-3.5">Role</th>
                  <th className="px-5 py-3.5">District</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {pagedUsers.map((user) => (
                  <tr key={user.id} className="hover:bg-surface-tint/30">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-foreground">{user.name}</p>
                      <p className="text-xs text-muted">{user.email}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs font-semibold text-primary">
                      {user.role}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-muted">
                      {user.district}
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex rounded-full border px-3 py-0.5 text-xs font-semibold ${
                          user.isActive
                            ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                            : "border-red-200 bg-red-50 text-red-700"
                        }`}
                      >
                        {user.isActive ? "Active" : "Inactive"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedUser(user)}
                          className="btn-agri btn-agri-outline border border-border bg-surface-solid px-3.5 py-1.5 text-xs font-semibold text-primary hover:bg-surface-tint"
                        >
                          View Details
                        </button>
                        {user.role !== "ADMIN" && (
                          <button
                            type="button"
                            onClick={() => handleToggleUserActive(user)}
                            className={`btn-agri border px-3.5 py-1.5 text-xs font-semibold ${
                              user.isActive
                                ? "border-red-200 bg-surface-solid text-red-700 hover:bg-red-50"
                                : "border-emerald-300 bg-emerald-50 text-emerald-800"
                            }`}
                          >
                            {user.isActive ? "Deactivate" : "Reactivate"}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === "bookings" && (
            <table className="w-full min-w-[660px] text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-tint/55 text-xs font-semibold uppercase tracking-wide text-muted">
                  <th className="px-5 py-3.5">Booking</th>
                  <th className="px-5 py-3.5">Farmer / Tech</th>
                  <th className="px-5 py-3.5">Crop &amp; Fee</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {pagedBookings.map((booking) => (
                  <tr key={booking.id} className="hover:bg-surface-tint/30">
                    <td className="px-5 py-3.5">
                      <p className="font-mono text-xs font-bold text-foreground">
                        {booking.id}
                      </p>
                      <p className="text-[11px] text-muted">
                        {booking.scheduledDate}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-xs">
                      <p className="font-semibold text-foreground">
                        {booking.farmerName}
                      </p>
                      <p className="text-muted">{booking.technicianName}</p>
                    </td>
                    <td className="px-5 py-3.5 text-xs">
                      <p className="font-semibold text-foreground">
                        {booking.crop}
                      </p>
                      <p className="text-muted">Rs {booking.totalFee}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex rounded-full border px-3 py-0.5 text-xs font-semibold ${
                          booking.status === "DISPUTED"
                            ? "border-red-300 bg-red-50 text-red-700"
                            : booking.status === "COMPLETED"
                              ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                              : "border-primary/25 bg-surface-tint text-primary"
                        }`}
                      >
                        {booking.status.replaceAll("_", " ")}
                      </span>
                      {booking.disputeNote && booking.status === "DISPUTED" && (
                        <p className="mt-1 max-w-[200px] text-[11px] text-red-700">
                          {booking.disputeNote}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right">
                      {booking.status === "DISPUTED" ? (
                        <button
                          type="button"
                          onClick={() => handleResolveDispute(booking.id)}
                          className="btn-agri btn-agri-primary px-4 py-1.5 text-xs font-semibold text-white"
                        >
                          Resolve
                        </button>
                      ) : (
                        <span className="text-xs text-muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === "payments" && (
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-tint/55 text-xs font-semibold uppercase tracking-wide text-muted">
                  <th className="px-5 py-3.5">Payment / Ref</th>
                  <th className="px-5 py-3.5">Farmer / Type</th>
                  <th className="px-5 py-3.5">Method / Amount</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {pagedPayments.map((payment) => (
                  <tr key={payment.id} className="hover:bg-surface-tint/30">
                    <td className="px-5 py-3.5">
                      <p className="font-mono text-xs font-bold text-foreground">
                        {payment.id}
                      </p>
                      <p className="font-mono text-[11px] text-muted">
                        {payment.referenceId}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-xs">
                      <p className="font-semibold text-foreground">
                        {payment.farmerName}
                      </p>
                      <p className="text-muted">
                        {payment.paymentType} · {payment.bookingId}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-xs">
                      <p className="font-bold text-foreground">
                        Rs {payment.amount}
                      </p>
                      <p className="text-muted">{payment.provider}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex rounded-full border px-3 py-0.5 text-xs font-semibold ${
                          payment.status === "SUCCESS"
                            ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                            : payment.status === "FAILED"
                              ? "border-red-200 bg-red-50 text-red-700"
                              : "border-amber-300 bg-amber-50 text-amber-800"
                        }`}
                      >
                        {payment.status}
                      </span>
                      {payment.status === "FAILED" && payment.failureReason && (
                        <p className="mt-1 max-w-[200px] text-[11px] text-red-700">
                          {payment.failureReason}
                        </p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right">
                      {payment.provider === "QR" &&
                      payment.status === "PENDING" ? (
                        <button
                          type="button"
                          onClick={() => handleVerifyQr(payment.id)}
                          className="btn-agri btn-agri-primary px-4 py-1.5 text-xs font-semibold text-white"
                        >
                          Verify QR
                        </button>
                      ) : (
                        <span className="text-xs text-muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Empty state */}
        {currentListLength === 0 && (
          <div className="px-6 py-10 text-center text-sm text-muted">
            No matching {activeTab} found.
          </div>
        )}

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-border bg-background/50 px-5 py-3 text-xs text-muted">
          <span>
            Page <span className="font-semibold text-foreground">{safePage}</span>{" "}
            of <span className="font-semibold text-foreground">{totalPages}</span>{" "}
            ({currentListLength} records)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="btn-agri btn-agri-outline border border-border bg-surface-solid px-3.5 py-1 font-semibold text-foreground disabled:opacity-45"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="btn-agri btn-agri-outline border border-border bg-surface-solid px-3.5 py-1 font-semibold text-foreground disabled:opacity-45"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
