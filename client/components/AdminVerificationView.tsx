"use client";

import { useState, useSyncExternalStore } from "react";
import { getAuthSession } from "@/lib/auth";
import {
  AdminTechStatus,
  createAuditEntry,
  getAdminServerSnapshot,
  getAdminStoreSnapshot,
  parseAdminStore,
  saveAdminStore,
  subscribeAdminStore,
} from "@/lib/admin";

const STATUS_TABS: Array<{ key: AdminTechStatus; label: string }> = [
  { key: "PENDING", label: "Pending" },
  { key: "APPROVED", label: "Approved" },
  { key: "REJECTED", label: "Rejected" },
  { key: "SUSPENDED", label: "Suspended" },
];

const STATUS_BADGE: Record<AdminTechStatus, string> = {
  PENDING: "border-amber-300 bg-amber-50 text-amber-800",
  APPROVED: "border-emerald-300 bg-emerald-50 text-emerald-800",
  REJECTED: "border-red-200 bg-red-50 text-red-700",
  SUSPENDED: "border-orange-300 bg-orange-50 text-orange-800",
};

export function AdminVerificationView() {
  const rawStore = useSyncExternalStore(
    subscribeAdminStore,
    getAdminStoreSnapshot,
    getAdminServerSnapshot
  );
  const store = parseAdminStore(rawStore);

  const [activeTab, setActiveTab] = useState<AdminTechStatus>("PENDING");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const list = store.technicians.filter((t) => t.status === activeTab);
  const selectedTech =
    list.find((t) => t.id === selectedId) ?? list[0] ?? null;

  function applyDecision(nextStatus: AdminTechStatus) {
    if (!selectedTech) return;
    setError(null);
    setFeedback(null);

    const trimmedReason = reason.trim();
    if (
      (nextStatus === "REJECTED" || nextStatus === "SUSPENDED") &&
      !trimmedReason
    ) {
      setError(
        `A reason is required to ${nextStatus === "REJECTED" ? "reject" : "suspend"} a technician.`
      );
      return;
    }

    const adminEmail = getAuthSession()?.email ?? "admin@gmail.com";
    const actionLabel =
      nextStatus === "APPROVED"
        ? "APPROVE_TECHNICIAN"
        : nextStatus === "REJECTED"
          ? "REJECT_TECHNICIAN"
          : "SUSPEND_TECHNICIAN";

    const updatedStore = {
      ...store,
      technicians: store.technicians.map((tech) =>
        tech.id === selectedTech.id
          ? {
              ...tech,
              status: nextStatus,
              lastReason: trimmedReason || "Approved by admin.",
            }
          : tech
      ),
      auditLogs: [
        createAuditEntry(
          adminEmail,
          actionLabel,
          selectedTech.name,
          trimmedReason || "Approved by admin."
        ),
        ...store.auditLogs,
      ],
    };

    saveAdminStore(updatedStore);
    setReason("");
    setSelectedId(null);
    setFeedback(
      `${selectedTech.name} moved to ${nextStatus}. Technician notified and action recorded in Admin Audit Log.`
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          Technician Verification
        </h1>
        <p className="mt-1 text-sm text-muted">
          Review applicant details and private KYC documents. Every action is logged in the audit trail.
        </p>
      </div>

      {/* 4 Status Tabs: Pending (default) | Approved | Rejected | Suspended */}
      <div
        role="tablist"
        aria-label="Technician verification status"
        className="flex flex-wrap gap-2.5"
      >
        {STATUS_TABS.map((tab) => {
          const count = store.technicians.filter(
            (t) => t.status === tab.key
          ).length;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                setActiveTab(tab.key);
                setSelectedId(null);
                setError(null);
                setFeedback(null);
                setReason("");
              }}
              className={`btn-agri inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold ${
                isActive
                  ? "btn-agri-primary text-white"
                  : "btn-agri-outline border border-border bg-surface-solid text-foreground hover:border-accent hover:bg-surface-tint hover:text-primary"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                  isActive
                    ? "bg-white/25 text-white"
                    : "bg-surface-tint text-primary"
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {feedback && (
        <p
          role="status"
          className="animate-pop-in rounded-2xl border border-accent/35 bg-surface-tint px-4 py-3 text-xs font-medium text-primary"
        >
          {feedback}
        </p>
      )}

      {/* 2-Column Split: Left Applicant List | Right Review Panel */}
      {list.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-surface-solid/85 p-10 text-center text-sm text-muted">
          No technicians in <span className="font-semibold text-foreground">{activeTab}</span> status.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[290px_1fr]">
          {/* Left Applicant List */}
          <div className="space-y-2.5">
            {list.map((tech) => {
              const isSelected = selectedTech?.id === tech.id;
              return (
                <button
                  key={tech.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(tech.id);
                    setError(null);
                    setFeedback(null);
                    setReason("");
                  }}
                  className={`w-full rounded-2xl border-2 p-4 text-left transition-all cursor-pointer active:scale-[0.985] ${
                    isSelected
                      ? "border-primary bg-surface-solid shadow-xs ring-4 ring-primary/10"
                      : "border-border bg-surface-solid/80 hover:border-accent/60 hover:bg-surface-solid"
                  }`}
                >
                  <p className="font-bold text-foreground">{tech.name}</p>
                  <p className="mt-0.5 text-xs font-medium text-primary">
                    {tech.specialization}
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {tech.district} · {tech.experienceYears} yrs ·{" "}
                    {tech.documents.length} docs
                  </p>
                </button>
              );
            })}
          </div>

          {/* Right Applicant Review Panel */}
          {selectedTech && (
            <section className="space-y-5 rounded-3xl border border-border bg-surface-solid/95 p-5 shadow-xs sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                <div>
                  <h2 className="text-xl font-extrabold text-foreground">
                    {selectedTech.name}
                  </h2>
                  <p className="text-xs text-muted">
                    {selectedTech.email} · Submitted {selectedTech.submittedAt}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${STATUS_BADGE[selectedTech.status]}`}
                >
                  {selectedTech.status}
                </span>
              </div>

              {/* Details Grid (no bio field per V1 OpenSpec) */}
              <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                <div className="rounded-2xl border border-border bg-background/60 p-3.5">
                  <dt className="text-xs font-semibold text-muted">Specialization</dt>
                  <dd className="mt-0.5 font-semibold text-foreground">
                    {selectedTech.specialization}
                  </dd>
                </div>
                <div className="rounded-2xl border border-border bg-background/60 p-3.5">
                  <dt className="text-xs font-semibold text-muted">Experience</dt>
                  <dd className="mt-0.5 font-semibold text-foreground">
                    {selectedTech.experienceYears} years
                  </dd>
                </div>
                <div className="rounded-2xl border border-border bg-background/60 p-3.5">
                  <dt className="text-xs font-semibold text-muted">Consultation Fee</dt>
                  <dd className="mt-0.5 font-semibold text-foreground">
                    Rs {selectedTech.consultationFee}
                  </dd>
                </div>
                <div className="rounded-2xl border border-border bg-background/60 p-3.5">
                  <dt className="text-xs font-semibold text-muted">Location</dt>
                  <dd className="mt-0.5 font-semibold text-foreground">
                    {selectedTech.district}, {selectedTech.province}
                  </dd>
                </div>
              </dl>

              {selectedTech.lastReason && (
                <div className="rounded-2xl border border-border bg-surface-tint/50 px-4 py-3 text-xs text-muted">
                  <span className="font-semibold text-foreground">Last Note:</span>{" "}
                  {selectedTech.lastReason}
                </div>
              )}

              {/* Private Documents */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-muted">
                    Private Verification Documents
                  </h3>
                  <span className="text-[11px] font-medium text-primary">
                    Admin only · Signed URLs
                  </span>
                </div>
                <ul className="space-y-2">
                  {selectedTech.documents.map((doc) => (
                    <li
                      key={doc.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-background/70 px-4 py-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-foreground">{doc.name}</p>
                        <p className="text-muted">
                          {doc.docType} · {doc.sizeLabel}
                        </p>
                      </div>
                      <span className="rounded-full border border-primary/25 bg-surface-tint px-3 py-1 font-semibold text-primary">
                        Private Preview
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Reason Input */}
              <div>
                <label
                  htmlFor="admin-decision-reason"
                  className="mb-1.5 block text-xs font-semibold text-muted"
                >
                  Reason (required for Reject and Suspend)
                </label>
                <textarea
                  id="admin-decision-reason"
                  rows={2}
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    setError(null);
                  }}
                  placeholder="Enter verification note or reason for rejection/suspension..."
                  className="w-full resize-none rounded-2xl border border-border bg-background/80 px-4 py-2.5 text-sm text-foreground outline-none focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
                />
              </div>

              {error && (
                <p
                  role="alert"
                  className="animate-pop-in rounded-2xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-medium text-red-700"
                >
                  {error}
                </p>
              )}

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                {selectedTech.status !== "APPROVED" && (
                  <button
                    type="button"
                    onClick={() => applyDecision("APPROVED")}
                    className="btn-agri btn-agri-primary px-6 py-2.5 text-sm font-semibold text-white"
                  >
                    Approve
                  </button>
                )}

                {selectedTech.status === "PENDING" && (
                  <button
                    type="button"
                    onClick={() => applyDecision("REJECTED")}
                    className="btn-agri btn-agri-outline border-2 border-red-200 bg-surface-solid px-6 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50"
                  >
                    Reject
                  </button>
                )}

                {selectedTech.status === "APPROVED" && (
                  <button
                    type="button"
                    onClick={() => applyDecision("SUSPENDED")}
                    className="btn-agri btn-agri-outline border-2 border-orange-300 bg-surface-solid px-6 py-2.5 text-sm font-semibold text-orange-800 hover:bg-orange-50"
                  >
                    Suspend
                  </button>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
