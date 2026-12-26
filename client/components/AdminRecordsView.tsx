"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { ChangeEvent, useEffect, useRef, useState } from "react";
import {
  AdminBookingApiItem,
  AdminPaymentApiItem,
  AdminUserApiItem,
  ApiError,
  PaymentProviderType,
  confirmAdminPaymentApi,
  fetchAdminBookings,
  fetchAdminPayments,
  fetchAdminUsers,
  getAdminTechnicianPayoutQrUrl,
  getPaymentScreenshotUrl,
  getPayoutScreenshotUrl,
  rejectAdminPaymentApi,
  resolveAdminDispute,
  sendAdminPayoutApi,
  toggleAdminUserActive,
} from "@/lib/api";
import { PAYOUT_METHOD_OPTIONS } from "@/components/PayoutAccountFields";
import { ProtectedImage } from "@/components/ProtectedImage";
import { normalizeImageForUpload } from "@/lib/image";

type RecordsTab = "users" | "bookings" | "payments";
const PAGE_SIZE = 5;

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function AdminRecordsView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab");
  const activeTab: RecordsTab =
    tabParam === "payments"
      ? "payments"
      : tabParam === "bookings"
        ? "bookings"
        : "users";

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  const [users, setUsers] = useState<AdminUserApiItem[]>([]);
  const [bookings, setBookings] = useState<AdminBookingApiItem[]>([]);
  const [payments, setPayments] = useState<AdminPaymentApiItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedUser, setSelectedUser] = useState<AdminUserApiItem | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Two-hop payment modals
  const [viewScreenshot, setViewScreenshot] = useState<{
    title: string;
    subtitle: string;
    url: string;
  } | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AdminPaymentApiItem | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [payoutTarget, setPayoutTarget] = useState<AdminPaymentApiItem | null>(null);
  const [payoutMethod, setPayoutMethod] = useState<PaymentProviderType>("ESEWA");
  const [payoutRecipientName, setPayoutRecipientName] = useState("");
  const [payoutRecipientNumber, setPayoutRecipientNumber] = useState("");
  const [payoutRecipientBank, setPayoutRecipientBank] = useState("");
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [payoutRef, setPayoutRef] = useState("");
  const [payoutShot, setPayoutShot] = useState<{
    name: string;
    dataUrl: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const payoutFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    const params = {
      search: searchQuery.trim() || undefined,
      status: statusFilter,
      page,
      limit: PAGE_SIZE,
    };

    const req =
      activeTab === "users"
        ? fetchAdminUsers(params).then((r) => {
            if (!active) return;
            setUsers(r.users);
            setTotal(r.total);
          })
        : activeTab === "bookings"
          ? fetchAdminBookings(params).then((r) => {
              if (!active) return;
              setBookings(r.bookings);
              setTotal(r.total);
            })
          : fetchAdminPayments(params).then((r) => {
              if (!active) return;
              setPayments(r.payments);
              setTotal(r.total);
            });

    req
      .then(() => {
        if (!active) return;
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof ApiError ? err.message : "Failed to load records."
        );
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeTab, searchQuery, statusFilter, page, reloadKey]);

  function switchTab(next: RecordsTab) {
    setSearchQuery("");
    setStatusFilter("ALL");
    setPage(1);
    setSelectedUser(null);
    setFeedback(null);
    setError(null);
    setLoading(true);
    router.replace(
      next === "users"
        ? "/dashboard/admin/records"
        : `/dashboard/admin/records?tab=${next}`
    );
  }

  async function handleToggleUserActive(user: AdminUserApiItem) {
    setError(null);
    setFeedback(null);
    try {
      await toggleAdminUserActive(user.id, !user.isActive);
      if (selectedUser?.id === user.id) {
        setSelectedUser({ ...user, isActive: !user.isActive });
      }
      setFeedback(
        `${user.name} account ${!user.isActive ? "reactivated" : "deactivated"} in Supabase.`
      );
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Action failed.");
    }
  }

  async function handleResolveDispute(bookingId: string) {
    setError(null);
    setFeedback(null);
    try {
      await resolveAdminDispute(bookingId);
      setFeedback(`Dispute on booking ${bookingId.slice(0, 8)} resolved.`);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Action failed.");
    }
  }

  async function handleConfirmPayment(payment: AdminPaymentApiItem) {
    setError(null);
    setFeedback(null);
    setBusyId(payment.id);
    try {
      await confirmAdminPaymentApi(payment.id);
      setFeedback(
        payment.paymentType === "FINAL"
          ? `Confirmed Rs ${payment.amount} final payment. Chat is now locked. Transfer Rs ${payment.technicianPayoutAmount} to ${payment.technicianName} (admin keeps Rs ${payment.adminCommissionAmount}).`
          : `Confirmed Rs ${payment.amount} advance payment. Next: transfer Rs ${payment.technicianPayoutAmount} to ${payment.technicianName} so they can confirm and unlock chat.`
      );
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Confirmation failed.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleRejectPayment() {
    if (!rejectTarget) return;
    if (!rejectReason.trim()) {
      setError("A rejection reason is required.");
      return;
    }
    setError(null);
    setFeedback(null);
    setBusyId(rejectTarget.id);
    try {
      await rejectAdminPaymentApi(rejectTarget.id, rejectReason.trim());
      setFeedback("Payment screenshot rejected. Farmer has been notified to retry.");
      setRejectTarget(null);
      setRejectReason("");
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Rejection failed.");
    } finally {
      setBusyId(null);
    }
  }

  function openPayoutModal(payment: AdminPaymentApiItem) {
    setPayoutTarget(payment);
    setPayoutMethod(payment.technicianPayoutAccount.method ?? "ESEWA");
    setPayoutRecipientName(payment.technicianPayoutAccount.accountName ?? "");
    setPayoutRecipientNumber(payment.technicianPayoutAccount.accountNumber ?? "");
    setPayoutRecipientBank(payment.technicianPayoutAccount.bankName ?? "");
    setCopiedAccount(false);
    setPayoutRef("");
    setPayoutShot(null);
    setError(null);
  }

  async function handleCopyAccountNumber() {
    if (!payoutRecipientNumber.trim()) return;
    try {
      await navigator.clipboard.writeText(payoutRecipientNumber.trim());
      setCopiedAccount(true);
      window.setTimeout(() => setCopiedAccount(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  }

  async function handlePayoutFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    try {
      const normalized = await normalizeImageForUpload(file);
      setPayoutShot(normalized);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not read payout screenshot."
      );
    }
  }

  async function handleSendPayout() {
    if (!payoutTarget) return;
    if (!payoutShot) {
      setError("Upload the payout transfer screenshot (PNG or JPEG) first.");
      return;
    }
    setError(null);
    setFeedback(null);
    setBusyId(payoutTarget.id);
    try {
      await sendAdminPayoutApi(payoutTarget.id, {
        payoutMethod,
        referenceId: payoutRef.trim() || undefined,
        recipientAccountName: payoutRecipientName.trim() || undefined,
        recipientAccountNumber: payoutRecipientNumber.trim() || undefined,
        recipientBankName: payoutRecipientBank.trim() || undefined,
        screenshot: payoutShot,
      });
      setFeedback(
        `Sent payout proof of Rs ${payoutTarget.technicianPayoutAmount} to ${payoutTarget.technicianName}. Waiting for technician confirmation.`
      );
      setPayoutTarget(null);
      setPayoutShot(null);
      setPayoutRef("");
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to record payout.");
    } finally {
      setBusyId(null);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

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
            { value: "PENDING", label: "Awaiting Review" },
            { value: "CONFIRMED", label: "Admin Confirmed" },
            { value: "REJECTED", label: "Rejected / Failed" },
          ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          Records
        </h1>
        <p className="mt-1 text-sm text-muted">
          Live paginated Supabase records for users, bookings, disputes, and two-hop payment/payout verification.
        </p>
      </div>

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

      {activeTab === "payments" && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50/80 px-4 py-3 text-xs font-medium text-amber-900">
          Always confirm funds actually arrived in the single admin account before clicking <span className="font-bold">Confirm</span>. Screenshots are review evidence only. On <span className="font-bold">FINAL</span> payments, admin keeps 20% and transfers 80% to the technician.
        </div>
      )}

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

      {error && (
        <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {error}
        </p>
      )}

      {feedback && (
        <p role="status" className="animate-pop-in rounded-2xl border border-accent/35 bg-surface-tint px-4 py-3 text-xs font-medium text-primary">
          {feedback}
        </p>
      )}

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
              Joined: {formatDate(selectedUser.joinedAt)} · Account:{" "}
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

      <div className="overflow-hidden rounded-3xl border border-border bg-surface-solid/95 shadow-xs">
        {loading ? (
          <div className="p-10 text-center text-sm text-muted">
            Loading {activeTab}...
          </div>
        ) : (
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
                  {users.map((user) => (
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
                  {bookings.map((booking) => (
                    <tr key={booking.id} className="hover:bg-surface-tint/30">
                      <td className="px-5 py-3.5">
                        <p className="font-mono text-xs font-bold text-foreground">
                          {booking.id.slice(0, 8)}
                        </p>
                        <p className="text-[11px] text-muted">
                          {formatDate(booking.scheduledDate)}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-xs">
                        <p className="font-semibold text-foreground">{booking.farmerName}</p>
                        <p className="text-muted">{booking.technicianName}</p>
                      </td>
                      <td className="px-5 py-3.5 text-xs">
                        <p className="font-semibold text-foreground">{booking.crop}</p>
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
                          <span className="text-xs text-muted">&mdash;</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === "payments" && (
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-tint/55 text-xs font-semibold uppercase tracking-wide text-muted">
                    <th className="px-5 py-3.5">Farmer / Tech</th>
                    <th className="px-5 py-3.5">Split &amp; Method</th>
                    <th className="px-5 py-3.5">Hop 1 (F &rarr; A)</th>
                    <th className="px-5 py-3.5">Hop 2 (A &rarr; T)</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {payments.map((payment) => {
                    const needsReview =
                      payment.status === "AWAITING_ADMIN_REVIEW" ||
                      payment.status === "PENDING";
                    const confirmed =
                      payment.status === "ADMIN_CONFIRMED" ||
                      payment.status === "SUCCESS";
                    const canSendPayout =
                      confirmed &&
                      (!payment.latestPayout ||
                        payment.latestPayout.status === "TECH_DISPUTED");

                    return (
                      <tr key={payment.id} className="align-top hover:bg-surface-tint/30">
                        <td className="px-5 py-3.5 text-xs">
                          <p className="font-semibold text-foreground">{payment.farmerName}</p>
                          <p className="text-muted">&rarr; {payment.technicianName}</p>
                          <p className="font-mono text-[10px] text-muted">
                            {payment.paymentType} · {payment.bookingId.slice(0, 8)}
                          </p>
                        </td>
                        <td className="px-5 py-3.5 text-xs">
                          <p className="font-bold text-foreground">
                            Rs {payment.amount}{" "}
                            <span className="font-normal text-muted">({payment.provider})</span>
                          </p>
                          <p className="text-[11px] text-muted">
                            Tech: Rs {payment.technicianPayoutAmount}
                            {payment.adminCommissionAmount > 0 && (
                              <> · Fee: Rs {payment.adminCommissionAmount} ({payment.commissionPercent}%)</>
                            )}
                          </p>
                          {payment.transactionId && (
                            <p className="font-mono text-[10px] text-muted">
                              Ref: {payment.transactionId}
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-xs">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              confirmed
                                ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                                : payment.status === "ADMIN_REJECTED" ||
                                    payment.status === "FAILED"
                                  ? "border-red-200 bg-red-50 text-red-700"
                                  : "border-amber-300 bg-amber-50 text-amber-800"
                            }`}
                          >
                            {payment.status.replaceAll("_", " ")}
                          </span>
                          {payment.hasScreenshot && (
                            <button
                              type="button"
                              onClick={() =>
                                setViewScreenshot({
                                  title: `Farmer Screenshot · Rs ${payment.amount}`,
                                  subtitle: `${payment.farmerName} · ${payment.provider} · ${payment.paymentType}`,
                                  url: getPaymentScreenshotUrl(payment.id),
                                })
                              }
                              className="mt-1.5 block text-[11px] font-semibold text-primary underline"
                            >
                              View Farmer Proof
                            </button>
                          )}
                          {payment.failureReason &&
                            (payment.status === "ADMIN_REJECTED" ||
                              payment.status === "FAILED") && (
                              <p className="mt-1 max-w-[180px] text-[10px] text-red-700">
                                {payment.failureReason}
                              </p>
                            )}
                        </td>
                        <td className="px-5 py-3.5 text-xs">
                          {payment.latestPayout ? (
                            <div className="space-y-1">
                              <span
                                className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                                  payment.latestPayout.status === "TECH_CONFIRMED"
                                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                                    : payment.latestPayout.status === "TECH_DISPUTED"
                                      ? "border-red-200 bg-red-50 text-red-700"
                                      : "border-sky-300 bg-sky-50 text-sky-900"
                                }`}
                              >
                                {payment.latestPayout.status.replaceAll("_", " ")}
                              </span>
                              {payment.latestPayout.hasScreenshot && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setViewScreenshot({
                                      title: `Payout Proof · Rs ${payment.technicianPayoutAmount}`,
                                      subtitle: `${payment.technicianName} · ${payment.latestPayout?.payoutMethod}`,
                                      url: getPayoutScreenshotUrl(payment.latestPayout!.id),
                                    })
                                  }
                                  className="block text-[11px] font-semibold text-primary underline"
                                >
                                  View Payout Proof
                                </button>
                              )}
                              {payment.latestPayout.disputeReason &&
                                payment.latestPayout.status === "TECH_DISPUTED" && (
                                  <p className="max-w-[180px] text-[10px] text-red-700">
                                    {payment.latestPayout.disputeReason}
                                  </p>
                                )}
                            </div>
                          ) : (
                            <span className="text-[11px] text-muted">
                              {confirmed ? "Ready to transfer" : "Waiting Hop 1"}
                            </span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-right">
                          <div className="inline-flex flex-col items-end gap-1.5">
                            {needsReview && (
                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  disabled={busyId === payment.id}
                                  onClick={() => handleConfirmPayment(payment)}
                                  className="btn-agri btn-agri-primary px-3 py-1 text-xs font-semibold text-white disabled:opacity-60"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  disabled={busyId === payment.id}
                                  onClick={() => {
                                    setRejectTarget(payment);
                                    setRejectReason("");
                                  }}
                                  className="btn-agri border border-red-200 bg-surface-solid px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                                >
                                  Reject
                                </button>
                              </div>
                            )}

                            {canSendPayout && (
                              <button
                                type="button"
                                onClick={() => openPayoutModal(payment)}
                                className="btn-agri btn-agri-primary px-3.5 py-1.5 text-xs font-semibold text-white"
                              >
                                {payment.latestPayout?.status === "TECH_DISPUTED"
                                  ? "Re-send Payout"
                                  : `Send Payout (Rs ${payment.technicianPayoutAmount})`}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        )}

        {!loading && total === 0 && (
          <div className="px-6 py-10 text-center text-sm text-muted">
            No matching {activeTab} in Supabase yet.
          </div>
        )}

        <div className="flex items-center justify-between border-t border-border bg-background/50 px-5 py-3 text-xs text-muted">
          <span>
            Page <span className="font-semibold text-foreground">{safePage}</span>{" "}
            of <span className="font-semibold text-foreground">{totalPages}</span>{" "}
            ({total} records)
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

      {/* Screenshot Preview Modal */}
      {viewScreenshot && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setViewScreenshot(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/70 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-pop-in flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-border bg-surface-solid shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <div>
                <h2 className="text-sm font-bold text-foreground">
                  {viewScreenshot.title}
                </h2>
                <p className="text-xs text-muted">{viewScreenshot.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setViewScreenshot(null)}
                className="btn-agri btn-agri-primary px-4 py-1.5 text-xs font-semibold text-white"
              >
                Close
              </button>
            </div>
            <div className="flex flex-1 items-center justify-center overflow-auto bg-background/70 p-4">
              <ProtectedImage
                url={viewScreenshot.url}
                alt={viewScreenshot.title}
                hasFile={true}
                className="max-h-[70vh] max-w-full rounded-2xl object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* Reject Hop 1 Modal */}
      {rejectTarget && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setRejectTarget(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/70 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-pop-in w-full max-w-md space-y-4 rounded-3xl border border-border bg-surface-solid p-6 shadow-2xl"
          >
            <h2 className="text-base font-bold text-foreground">
              Reject Payment Screenshot
            </h2>
            <p className="text-xs text-muted">
              Provide a reason for rejecting {rejectTarget.farmerName}&apos;s Rs {rejectTarget.amount} screenshot. They can upload a new proof.
            </p>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Blurry screenshot or amount not received in admin account."
              className="w-full rounded-2xl border border-border bg-background/80 px-4 py-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="btn-agri btn-agri-outline border border-border px-4 py-2 text-xs font-semibold text-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === rejectTarget.id}
                onClick={handleRejectPayment}
                className="btn-agri bg-red-600 px-5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                Reject Payment
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Send Payout (Hop 2) Modal */}
      {payoutTarget && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPayoutTarget(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/70 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-pop-in max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto rounded-3xl border border-border bg-surface-solid p-6 shadow-2xl"
          >
            <div>
              <h2 className="text-base font-bold text-foreground">
                Transfer Payout to {payoutTarget.technicianName}
              </h2>
              <p className="mt-1 text-xs text-muted">
                {payoutTarget.paymentType === "FINAL"
                  ? `Gross Rs ${payoutTarget.amount} − ${payoutTarget.commissionPercent}% admin fee (Rs ${payoutTarget.adminCommissionAmount}) = Transfer Rs ${payoutTarget.technicianPayoutAmount}`
                  : `Advance 100% goes to technician: Transfer Rs ${payoutTarget.technicianPayoutAmount}`}
              </p>
            </div>

            <div className="space-y-3 rounded-2xl border border-primary/20 bg-surface-tint/45 p-4 text-xs">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-bold text-primary">
                    Booked Technician Payout Account (Autofilled)
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted">
                    Transfer Rs {payoutTarget.technicianPayoutAmount} to this account before uploading proof below.
                  </p>
                </div>
                {payoutTarget.technicianPayoutAccount.hasQr && (
                  <ProtectedImage
                    url={getAdminTechnicianPayoutQrUrl(payoutTarget.technicianId)}
                    alt="Technician payout QR"
                    hasFile={true}
                    className="h-20 w-20 shrink-0 rounded-xl border border-border bg-white object-contain p-1"
                    fallbackText="QR"
                  />
                )}
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted">
                    Account Holder Name
                  </label>
                  <input
                    type="text"
                    value={payoutRecipientName}
                    onChange={(e) => setPayoutRecipientName(e.target.value)}
                    className="w-full rounded-xl border border-border bg-surface-solid px-3 py-2 text-xs font-medium text-foreground outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted">
                    Technician Account / Wallet Number
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={payoutRecipientNumber}
                      onChange={(e) => setPayoutRecipientNumber(e.target.value)}
                      className="w-full rounded-xl border border-border bg-surface-solid px-3 py-2 font-mono text-xs font-bold text-foreground outline-none focus:border-primary"
                    />
                    <button
                      type="button"
                      onClick={handleCopyAccountNumber}
                      className="btn-agri shrink-0 rounded-xl border border-primary/30 bg-surface-solid px-3 py-2 text-[11px] font-semibold text-primary hover:bg-surface-tint"
                    >
                      {copiedAccount ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
                {payoutMethod === "BANK_TRANSFER" && (
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-muted">
                      Bank Name
                    </label>
                    <input
                      type="text"
                      value={payoutRecipientBank}
                      onChange={(e) => setPayoutRecipientBank(e.target.value)}
                      className="w-full rounded-xl border border-border bg-surface-solid px-3 py-2 text-xs font-medium text-foreground outline-none focus:border-primary"
                    />
                  </div>
                )}
              </div>
            </div>

            {payoutTarget.hasScreenshot && (
              <div className="rounded-2xl border border-border bg-background/65 p-3">
                <p className="mb-2 text-[11px] font-bold text-foreground">
                  Farmer&apos;s Payment Screenshot (also shared with technician)
                </p>
                <ProtectedImage
                  url={getPaymentScreenshotUrl(payoutTarget.id)}
                  alt="Farmer payment proof"
                  hasFile={true}
                  className="mx-auto max-h-40 rounded-xl border border-border bg-white object-contain"
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted">
                  Method Used
                </label>
                <select
                  value={payoutMethod}
                  onChange={(e) => setPayoutMethod(e.target.value as PaymentProviderType)}
                  className="w-full rounded-2xl border border-border bg-background/80 px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-primary"
                >
                  {PAYOUT_METHOD_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-muted">
                  Transfer Reference (optional)
                </label>
                <input
                  type="text"
                  value={payoutRef}
                  onChange={(e) => setPayoutRef(e.target.value)}
                  placeholder="e.g. TXN-PAYOUT-123"
                  className="w-full rounded-2xl border border-border bg-background/80 px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-primary"
                />
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-muted">
                Transfer Screenshot <span className="text-red-600">*</span>
              </p>
              <input
                ref={payoutFileRef}
                type="file"
                accept="image/png,image/jpeg,image/jpg,image/webp,.png,.jpg,.jpeg,.webp"
                onChange={handlePayoutFileChange}
                className="sr-only"
              />
              <div className="rounded-2xl border-2 border-dashed border-primary/25 bg-surface-tint/30 p-4 text-center">
                {payoutShot ? (
                  <div className="space-y-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={payoutShot.dataUrl}
                      alt="Payout transfer preview"
                      className="mx-auto max-h-40 rounded-xl border border-border bg-white object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => payoutFileRef.current?.click()}
                      className="text-xs font-semibold text-primary underline"
                    >
                      Replace screenshot
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => payoutFileRef.current?.click()}
                    className="btn-agri btn-agri-outline border border-border bg-surface-solid px-4 py-2 text-xs font-semibold text-primary"
                  >
                    Upload Transfer Screenshot
                  </button>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPayoutTarget(null)}
                className="btn-agri btn-agri-outline border border-border px-4 py-2 text-xs font-semibold text-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busyId === payoutTarget.id}
                onClick={handleSendPayout}
                className="btn-agri btn-agri-primary px-5 py-2 text-xs font-semibold text-white disabled:opacity-60"
              >
                {busyId === payoutTarget.id ? "Sending..." : "Submit Payout Proof"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
