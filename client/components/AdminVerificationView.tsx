"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import {
  AdminTechApiItem,
  ApiError,
  fetchAdminTechnicians,
  fetchProtectedDocumentBlob,
  getAdminTechnicianDocumentUrl,
  updateAdminTechnicianStatus,
} from "@/lib/api";

type AdminTechStatus = "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";

const STATUS_BADGE: Record<AdminTechStatus, string> = {
  PENDING: "border-amber-300 bg-amber-50 text-amber-800",
  APPROVED: "border-emerald-300 bg-emerald-50 text-emerald-800",
  REJECTED: "border-red-200 bg-red-50 text-red-700",
  SUSPENDED: "border-orange-300 bg-orange-50 text-orange-800",
};

function formatBytes(bytes: number | null): string {
  if (!bytes) return "—";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AdminVerificationView() {
  const t = useTranslations("adminVerification");
  const [activeTab, setActiveTab] = useState<AdminTechStatus>("PENDING");

  const statusTabs: Array<{ key: AdminTechStatus; label: string }> = [
    { key: "PENDING", label: t("tabPending") },
    { key: "APPROVED", label: t("tabApproved") },
    { key: "REJECTED", label: t("tabRejected") },
    { key: "SUSPENDED", label: t("tabSuspended") },
  ];
  const [technicians, setTechnicians] = useState<AdminTechApiItem[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({
    PENDING: 0,
    APPROVED: 0,
    REJECTED: 0,
    SUSPENDED: 0,
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [previewDoc, setPreviewDoc] = useState<{
    name: string;
    mimeType: string;
    blobUrl: string;
    directUrl: string;
  } | null>(null);
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    if (!previewDoc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closePreview();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewDoc]);

  function closePreview() {
    setPreviewDoc((prev) => {
      if (prev) URL.revokeObjectURL(prev.blobUrl);
      return null;
    });
  }

  async function handleViewDocument(
    techId: string,
    doc: AdminTechApiItem["documents"][number]
  ) {
    setPreviewError(null);
    setPreviewLoadingId(doc.id);
    const directUrl = getAdminTechnicianDocumentUrl(techId, doc.id);
    try {
      const { blobUrl, contentType } = await fetchProtectedDocumentBlob(directUrl);
      setPreviewDoc((prev) => {
        if (prev) URL.revokeObjectURL(prev.blobUrl);
        return {
          name: doc.name,
          mimeType: contentType || doc.mimeType,
          blobUrl,
          directUrl,
        };
      });
    } catch (err: unknown) {
      setPreviewError(
        err instanceof ApiError
          ? err.message
          : t("errPreview")
      );
    } finally {
      setPreviewLoadingId(null);
    }
  }

  useEffect(() => {
    let active = true;
    fetchAdminTechnicians(activeTab)
      .then((res) => {
        if (!active) return;
        setTechnicians(res.technicians);
        setCounts(res.counts);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof ApiError ? err.message : t("errLoad")
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [activeTab, reloadKey, t]);

  const selectedTech =
    technicians.find((t) => t.id === selectedId) ?? technicians[0] ?? null;

  async function applyDecision(
    nextStatus: "APPROVED" | "REJECTED" | "SUSPENDED"
  ) {
    if (!selectedTech) return;
    setError(null);
    setFeedback(null);

    const trimmedReason = reason.trim();
    if (
      (nextStatus === "REJECTED" || nextStatus === "SUSPENDED") &&
      !trimmedReason
    ) {
      setError(
        t("errReasonRequired", {
          action: nextStatus === "REJECTED" ? t("reject") : t("suspend"),
        })
      );
      return;
    }

    try {
      await updateAdminTechnicianStatus(
        selectedTech.id,
        nextStatus,
        trimmedReason
      );
      setReason("");
      setSelectedId(null);
      setFeedback(
        t("decisionFeedback", {
          name: selectedTech.name,
          status:
            nextStatus === "APPROVED"
              ? t("tabApproved")
              : nextStatus === "REJECTED"
                ? t("tabRejected")
                : t("tabSuspended"),
        })
      );
      setLoading(true);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : t("errUpdate")
      );
    }
  }

  const activeTabLabel =
    statusTabs.find((st) => st.key === activeTab)?.label ?? activeTab;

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

      {/* 4 Status Tabs */}
      <div
        role="tablist"
        aria-label={t("tabsLabel")}
        className="flex flex-wrap gap-2.5"
      >
        {statusTabs.map((tab) => {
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
                setLoading(true);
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
                {counts[tab.key] ?? 0}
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

      {loading ? (
        <div className="h-64 animate-pulse rounded-3xl bg-surface-tint" />
      ) : technicians.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-surface-solid/85 p-10 text-center text-sm text-muted">
          {t("emptyState", { status: activeTabLabel })}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[290px_1fr]">
          <div className="space-y-2.5">
            {technicians.map((tech) => {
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
                    {tech.district || "—"} · {tech.experienceYears} {t("yrs")} ·{" "}
                    {tech.documents.length} {t("docs")}
                  </p>
                </button>
              );
            })}
          </div>

          {selectedTech && (
            <section className="space-y-5 rounded-3xl border border-border bg-surface-solid/95 p-5 shadow-xs sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                <div>
                  <h2 className="text-xl font-extrabold text-foreground">
                    {selectedTech.name}
                  </h2>
                  <p className="text-xs text-muted">{selectedTech.email}</p>
                </div>
                <span
                  className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-bold ${STATUS_BADGE[selectedTech.status]}`}
                >
                  {selectedTech.status}
                </span>
              </div>

              <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                <div className="rounded-2xl border border-border bg-background/60 p-3.5">
                  <dt className="text-xs font-semibold text-muted">{t("labelSpec")}</dt>
                  <dd className="mt-0.5 font-semibold text-foreground">
                    {selectedTech.specialization}
                  </dd>
                </div>
                <div className="rounded-2xl border border-border bg-background/60 p-3.5">
                  <dt className="text-xs font-semibold text-muted">{t("labelExp")}</dt>
                  <dd className="mt-0.5 font-semibold text-foreground">
                    {t("expYears", { count: selectedTech.experienceYears })}
                  </dd>
                </div>
                <div className="rounded-2xl border border-border bg-background/60 p-3.5">
                  <dt className="text-xs font-semibold text-muted">{t("labelFee")}</dt>
                  <dd className="mt-0.5 font-semibold text-foreground">
                    Rs {selectedTech.consultationFee}
                  </dd>
                </div>
                <div className="rounded-2xl border border-border bg-background/60 p-3.5">
                  <dt className="text-xs font-semibold text-muted">{t("labelLocation")}</dt>
                  <dd className="mt-0.5 font-semibold text-foreground">
                    {selectedTech.district || "—"}
                    {selectedTech.province ? `, ${selectedTech.province}` : ""}
                  </dd>
                </div>
              </dl>

              {selectedTech.lastReason && (
                <div className="rounded-2xl border border-border bg-surface-tint/50 px-4 py-3 text-xs text-muted">
                  <span className="font-semibold text-foreground">{t("lastNote")}</span>{" "}
                  {selectedTech.lastReason}
                </div>
              )}

              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">
                  {t("docsHeading")}
                </h3>
                {selectedTech.documents.length === 0 ? (
                  <p className="text-xs text-muted">{t("noDocs")}</p>
                ) : (
                  <ul className="space-y-2">
                    {selectedTech.documents.map((doc) => {
                      const isPdf = doc.mimeType === "application/pdf";
                      const directUrl = getAdminTechnicianDocumentUrl(
                        selectedTech.id,
                        doc.id
                      );
                      return (
                        <li
                          key={doc.id}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-background/70 px-4 py-3 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold text-foreground">
                              {doc.name}
                            </p>
                            <p className="mt-0.5 text-muted">
                              {doc.docType} · {isPdf ? "PDF" : t("image")} ·{" "}
                              {formatBytes(doc.sizeBytes)}
                            </p>
                          </div>

                          {doc.hasFile ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  handleViewDocument(selectedTech.id, doc)
                                }
                                disabled={previewLoadingId === doc.id}
                                className="btn-agri btn-agri-primary px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-65"
                              >
                                {previewLoadingId === doc.id
                                  ? t("loading")
                                  : t("viewDocument")}
                              </button>
                              <a
                                href={directUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn-agri btn-agri-outline border border-primary/25 bg-surface-tint px-3 py-1.5 text-xs font-semibold text-primary hover:border-primary/50"
                              >
                                {t("openTab")}
                              </a>
                            </div>
                          ) : (
                            <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 font-semibold text-amber-800">
                              {t("previewUnavailable")}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
                {previewError && (
                  <p
                    role="alert"
                    className="mt-2 animate-pop-in rounded-2xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-medium text-red-700"
                  >
                    {previewError}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="admin-decision-reason"
                  className="mb-1.5 block text-xs font-semibold text-muted"
                >
                  {t("reasonLabel")}
                </label>
                <textarea
                  id="admin-decision-reason"
                  rows={2}
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    setError(null);
                  }}
                  placeholder={t("reasonPlaceholder")}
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

              <div className="flex flex-wrap items-center gap-3 pt-1">
                {selectedTech.status !== "APPROVED" && (
                  <button
                    type="button"
                    onClick={() => applyDecision("APPROVED")}
                    className="btn-agri btn-agri-primary px-6 py-2.5 text-sm font-semibold text-white"
                  >
                    {t("approve")}
                  </button>
                )}

                {selectedTech.status === "PENDING" && (
                  <button
                    type="button"
                    onClick={() => applyDecision("REJECTED")}
                    className="btn-agri btn-agri-outline border-2 border-red-200 bg-surface-solid px-6 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50"
                  >
                    {t("reject")}
                  </button>
                )}

                {selectedTech.status === "APPROVED" && (
                  <button
                    type="button"
                    onClick={() => applyDecision("SUSPENDED")}
                    className="btn-agri btn-agri-outline border-2 border-orange-300 bg-surface-solid px-6 py-2.5 text-sm font-semibold text-orange-800 hover:bg-orange-50"
                  >
                    {t("suspend")}
                  </button>
                )}
              </div>
            </section>
          )}
        </div>
      )}

      {previewDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Verification document preview: ${previewDoc.name}`}
          onClick={closePreview}
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/65 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-pop-in flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-border bg-surface-solid shadow-2xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
              <div className="min-w-0">
                <h2 className="truncate text-sm font-bold text-foreground sm:text-base">
                  {previewDoc.name}
                </h2>
                <p className="text-xs text-muted">
                  {t("privatePreview")} · {previewDoc.mimeType}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={previewDoc.blobUrl}
                  download={previewDoc.name}
                  className="btn-agri btn-agri-outline border border-border bg-background px-3.5 py-1.5 text-xs font-semibold text-foreground hover:bg-surface-tint hover:text-primary"
                >
                  {t("download")}
                </a>
                <a
                  href={previewDoc.directUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-agri btn-agri-outline border border-primary/25 bg-surface-tint px-3.5 py-1.5 text-xs font-semibold text-primary hover:border-primary/50"
                >
                  {t("openInNewTab")}
                </a>
                <button
                  type="button"
                  onClick={closePreview}
                  className="btn-agri btn-agri-primary px-4 py-1.5 text-xs font-semibold text-white"
                >
                  {t("close")}
                </button>
              </div>
            </div>

            <div className="flex min-h-[340px] flex-1 items-center justify-center overflow-auto bg-background/70 p-4">
              {previewDoc.mimeType.includes("pdf") ? (
                <iframe
                  src={previewDoc.blobUrl}
                  title={previewDoc.name}
                  className="h-[72vh] w-full rounded-2xl border border-border bg-white"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={previewDoc.blobUrl}
                  alt={previewDoc.name}
                  className="max-h-[72vh] max-w-full rounded-2xl border border-border bg-white object-contain shadow-sm"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
