"use client";

import Link from "next/link";
import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import {
  ApiError,
  PaymentProviderType,
  fetchProtectedDocumentBlob,
  fetchTechnicianProfile,
  getTechnicianDocumentUrl,
  getTechnicianPayoutQrUrl,
  submitTechnicianVerificationApi,
} from "@/lib/api";
import { PayoutAccountFields } from "@/components/PayoutAccountFields";
import {
  NEPAL_PROVINCES,
  NEPAL_PROVINCES_DISTRICTS,
} from "@/lib/farmer";
import {
  TechnicianDocumentItem,
  TechnicianVerificationStatus,
  createDocumentId,
  formatFileSize,
} from "@/lib/technician";
import { TechnicianShell } from "@/components/TechnicianShell";

const ALLOWED_DOC_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "application/pdf",
]);
const MAX_DOC_BYTES = 10 * 1024 * 1024; // 10 MB

const STATUS_META: Record<
  TechnicianVerificationStatus,
  { label: string; subtitle: string; cardClass: string; badgeClass: string }
> = {
  NOT_SUBMITTED: {
    label: "NOT SUBMITTED",
    subtitle: "Send details and documents",
    cardClass: "border-border bg-surface-solid/90",
    badgeClass: "border-border bg-background text-muted",
  },
  PENDING: {
    label: "PENDING REVIEW",
    subtitle:
      "Your KYC details and documents have been submitted for admin verification. Dashboard and Requests unlock once approved.",
    cardClass: "border-amber-300 bg-amber-50/80",
    badgeClass: "border-amber-300 bg-amber-100 text-amber-900",
  },
  APPROVED: {
    label: "APPROVED",
    subtitle:
      "Your technician account is verified! Dashboard and Requests are now unlocked.",
    cardClass: "border-emerald-300 bg-emerald-50/80",
    badgeClass: "border-emerald-300 bg-emerald-100 text-emerald-900",
  },
  REJECTED: {
    label: "REJECTED",
    subtitle:
      "Please review your details, upload updated KYC documents, and resubmit.",
    cardClass: "border-red-200 bg-red-50/80",
    badgeClass: "border-red-200 bg-red-100 text-red-800",
  },
  SUSPENDED: {
    label: "SUSPENDED",
    subtitle:
      "Your technician account is temporarily suspended by admin and cannot accept new bookings.",
    cardClass: "border-red-200 bg-red-50/80",
    badgeClass: "border-red-200 bg-red-100 text-red-800",
  },
};

export function TechnicianVerificationView() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = useState("");
  const [specialization, setSpecialization] = useState("");
  const [experienceYears, setExperienceYears] = useState("");
  const [consultationFee, setConsultationFee] = useState("");
  const [province, setProvince] = useState("");
  const [district, setDistrict] = useState("");
  const [payoutMethod, setPayoutMethod] = useState<PaymentProviderType | "">("");
  const [payoutAccountName, setPayoutAccountName] = useState("");
  const [payoutAccountNumber, setPayoutAccountNumber] = useState("");
  const [payoutBankName, setPayoutBankName] = useState("");
  const [hasExistingPayoutQr, setHasExistingPayoutQr] = useState(false);
  const [pendingPayoutQr, setPendingPayoutQr] = useState<{
    name: string;
    dataUrl: string;
  } | null>(null);
  const [documents, setDocuments] = useState<TechnicianDocumentItem[]>([]);
  const [status, setStatus] =
    useState<TechnicianVerificationStatus>("NOT_SUBMITTED");
  const [reviewNote, setReviewNote] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successNote, setSuccessNote] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{
    name: string;
    mimeType: string;
    url: string;
    revokeOnClose: boolean;
  } | null>(null);
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchTechnicianProfile()
      .then(({ profile, documents: docs }) => {
        if (!active) return;
        setFullName(profile.fullName);
        setSpecialization(profile.specialization);
        setExperienceYears(
          profile.experienceYears > 0 ? String(profile.experienceYears) : ""
        );
        setConsultationFee(
          profile.consultationFee > 0 ? String(profile.consultationFee) : ""
        );
        setProvince(profile.province);
        setDistrict(profile.district);
        setPayoutMethod(profile.payoutMethod);
        setPayoutAccountName(profile.payoutAccountName);
        setPayoutAccountNumber(profile.payoutAccountNumber);
        setPayoutBankName(profile.payoutBankName);
        setHasExistingPayoutQr(profile.hasPayoutQr);
        setStatus(profile.verificationStatus);
        setReviewNote(profile.reviewNote);
        setDocuments(
          docs.map((d) => ({
            id: d.id,
            name: d.name,
            mimeType: d.mimeType,
            sizeBytes: d.sizeBytes,
            uploadedAt: d.uploadedAt,
            hasFile: d.hasFile,
          }))
        );
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof ApiError
            ? err.message
            : "Failed to load verification status."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const availableDistricts = province
    ? (NEPAL_PROVINCES_DISTRICTS[province] ?? [])
    : [];

  const statusMeta = STATUS_META[status];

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
      if (prev?.revokeOnClose) URL.revokeObjectURL(prev.url);
      return null;
    });
  }

  async function handlePreviewDocument(doc: TechnicianDocumentItem) {
    setError(null);
    if (doc.dataUrl) {
      closePreview();
      setPreviewDoc({
        name: doc.name,
        mimeType: doc.mimeType,
        url: doc.dataUrl,
        revokeOnClose: false,
      });
      return;
    }
    if (!doc.hasFile) return;
    setPreviewLoadingId(doc.id);
    try {
      const { blobUrl, contentType } = await fetchProtectedDocumentBlob(
        getTechnicianDocumentUrl(doc.id)
      );
      closePreview();
      setPreviewDoc({
        name: doc.name,
        mimeType: contentType || doc.mimeType,
        url: blobUrl,
        revokeOnClose: true,
      });
    } catch (err: unknown) {
      setError(
        err instanceof ApiError ? err.message : "Failed to preview document."
      );
    } finally {
      setPreviewLoadingId(null);
    }
  }

  function handleFilesSelected(event: ChangeEvent<HTMLInputElement>) {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;

    setError(null);
    setSuccessNote(null);

    for (const file of Array.from(fileList)) {
      if (!ALLOWED_DOC_TYPES.has(file.type)) {
        setError(`${file.name}: only PNG, JPEG, or PDF documents are allowed.`);
        continue;
      }
      if (file.size > MAX_DOC_BYTES) {
        setError(`${file.name}: exceeds 10 MB size limit.`);
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== "string") return;
        const dataUrl = reader.result;
        setDocuments((prev) => [
          ...prev,
          {
            id: createDocumentId(),
            name: file.name,
            mimeType: file.type,
            sizeBytes: file.size,
            uploadedAt: new Date().toISOString(),
            hasFile: true,
            dataUrl,
          },
        ]);
      };
      reader.onerror = () => {
        setError(`Could not read ${file.name}. Please try selecting it again.`);
      };
      reader.readAsDataURL(file);
    }

    event.target.value = "";
  }

  function handleRemoveDocument(id: string) {
    setDocuments((prev) => prev.filter((doc) => doc.id !== id));
    setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccessNote(null);

    if (!fullName.trim()) {
      setError("Please enter your full name.");
      return;
    }
    if (!specialization.trim()) {
      setError("Please enter your specialization.");
      return;
    }
    const exp = Number(experienceYears);
    if (!experienceYears.trim() || !Number.isInteger(exp) || exp < 0) {
      setError("Experience years must be a whole number 0 or greater.");
      return;
    }
    const fee = Number(consultationFee);
    if (!consultationFee.trim() || Number.isNaN(fee) || fee <= 0) {
      setError("Enter a valid consultation fee in Rs.");
      return;
    }
    if (!province) {
      setError("Please select your province.");
      return;
    }
    if (!district) {
      setError("Please select your district.");
      return;
    }
    if (!payoutMethod || !payoutAccountName.trim() || !payoutAccountNumber.trim()) {
      setError(
        "Please provide your receiving payout account details (method, account holder name, and account number/ID)."
      );
      return;
    }
    if (payoutMethod === "BANK_TRANSFER" && !payoutBankName.trim()) {
      setError("Please enter your bank name for bank transfer payouts.");
      return;
    }
    if (documents.length === 0) {
      setError(
        "Please attach at least one private KYC verification document (license, certificate, or ID)."
      );
      return;
    }

    const missingFileDoc = documents.find((d) => !d.dataUrl && !d.hasFile);
    if (missingFileDoc) {
      setError(
        `${missingFileDoc.name} has no stored file preview. Please remove it and re-upload the file so admins can view it.`
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitTechnicianVerificationApi({
        fullName: fullName.trim(),
        specialization: specialization.trim(),
        experienceYears: exp,
        consultationFee: fee,
        province,
        district,
        payoutMethod,
        payoutAccountName: payoutAccountName.trim(),
        payoutAccountNumber: payoutAccountNumber.trim(),
        payoutBankName: payoutBankName.trim() || undefined,
        ...(pendingPayoutQr ? { payoutQr: pendingPayoutQr } : {}),
        documents: documents.map((d) => ({
          ...(d.dataUrl ? { dataUrl: d.dataUrl } : { id: d.id }),
          name: d.name,
          mimeType: d.mimeType,
          sizeBytes: d.sizeBytes,
        })),
      });
      setStatus(res.verificationStatus);
      setReviewNote(null);
      setSuccessNote(
        "Verification submitted! Once an admin approves your KYC documents, Dashboard and Requests will unlock."
      );
      const refreshed = await fetchTechnicianProfile().catch(() => null);
      if (refreshed) {
        setHasExistingPayoutQr(refreshed.profile.hasPayoutQr);
        setPendingPayoutQr(null);
        setDocuments(
          refreshed.documents.map((d) => ({
            id: d.id,
            name: d.name,
            mimeType: d.mimeType,
            sizeBytes: d.sizeBytes,
            uploadedAt: d.uploadedAt,
            hasFile: d.hasFile,
          }))
        );
      }
    } catch (err: unknown) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to submit verification."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <TechnicianShell activeKey="verification" verificationStatusOverride={status}>
      {loading ? (
        <div className="space-y-4">
          <div className="h-12 w-48 animate-pulse rounded-2xl bg-surface-tint" />
          <div className="h-64 animate-pulse rounded-3xl bg-surface-tint" />
        </div>
      ) : (
        <div className="space-y-6">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
              Get Verified
            </h1>
            <p className="mt-1 text-sm text-muted">
              Submit your professional details and private KYC documents to start receiving farmer bookings.
            </p>
          </div>

          <div
            className={`rounded-3xl border p-4 shadow-xs sm:px-5 sm:py-4 ${statusMeta.cardClass}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-foreground">
                  Status:{" "}
                  <span
                    className={`ml-1 inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-bold ${statusMeta.badgeClass}`}
                  >
                    {statusMeta.label}
                  </span>
                </p>
                <p className="mt-1 text-xs text-muted">{statusMeta.subtitle}</p>
                {reviewNote && (
                  <p className="mt-1 text-xs font-medium text-foreground">
                    Admin note: {reviewNote}
                  </p>
                )}
              </div>

              {status === "APPROVED" && (
                <Link
                  href="/dashboard/technician"
                  className="btn-agri btn-agri-primary px-5 py-2 text-xs font-semibold text-white"
                >
                  Open Dashboard
                </Link>
              )}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <label
                  htmlFor="tech-full-name"
                  className="mb-1.5 block text-xs font-semibold text-muted"
                >
                  Full Name
                </label>
                <input
                  id="tech-full-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    setError(null);
                  }}
                  placeholder="Dr. Ramesh Adhikari"
                  className="w-full rounded-2xl border border-border bg-surface-solid/95 px-4 py-3 text-sm text-foreground placeholder:text-muted/65 outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label
                  htmlFor="tech-specialization"
                  className="mb-1.5 block text-xs font-semibold text-muted"
                >
                  Specialization
                </label>
                <input
                  id="tech-specialization"
                  type="text"
                  value={specialization}
                  onChange={(e) => {
                    setSpecialization(e.target.value);
                    setError(null);
                  }}
                  placeholder="e.g. Rice & Grain Crops"
                  className="w-full rounded-2xl border border-border bg-surface-solid/95 px-4 py-3 text-sm text-foreground placeholder:text-muted/65 outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label
                  htmlFor="tech-experience"
                  className="mb-1.5 block text-xs font-semibold text-muted"
                >
                  Experience (years)
                </label>
                <input
                  id="tech-experience"
                  type="number"
                  min="0"
                  step="1"
                  value={experienceYears}
                  onChange={(e) => {
                    setExperienceYears(e.target.value);
                    setError(null);
                  }}
                  placeholder="e.g. 5"
                  className="w-full rounded-2xl border border-border bg-surface-solid/95 px-4 py-3 text-sm text-foreground placeholder:text-muted/65 outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div>
                <label
                  htmlFor="tech-fee"
                  className="mb-1.5 block text-xs font-semibold text-muted"
                >
                  Consultation Fee (Rs)
                </label>
                <input
                  id="tech-fee"
                  type="number"
                  min="1"
                  step="1"
                  value={consultationFee}
                  onChange={(e) => {
                    setConsultationFee(e.target.value);
                    setError(null);
                  }}
                  placeholder="e.g. 500"
                  className="w-full rounded-2xl border border-border bg-surface-solid/95 px-4 py-3 text-sm text-foreground placeholder:text-muted/65 outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label
                  htmlFor="tech-province"
                  className="mb-1.5 block text-xs font-semibold text-muted"
                >
                  Province
                </label>
                <div className="relative">
                  <select
                    id="tech-province"
                    value={province}
                    onChange={(e) => {
                      setProvince(e.target.value);
                      setDistrict("");
                      setError(null);
                    }}
                    className="w-full appearance-none rounded-2xl border border-border bg-surface-solid/95 px-4 py-3 pr-10 text-sm text-foreground outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="">Select Province</option>
                    {NEPAL_PROVINCES.map((prov) => (
                      <option key={prov} value={prov}>
                        {prov}
                      </option>
                    ))}
                  </select>
                  <svg
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-primary/70"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </div>
              </div>

              <div>
                <label
                  htmlFor="tech-district"
                  className="mb-1.5 block text-xs font-semibold text-muted"
                >
                  District
                </label>
                <div className="relative">
                  <select
                    id="tech-district"
                    value={district}
                    disabled={!province}
                    onChange={(e) => {
                      setDistrict(e.target.value);
                      setError(null);
                    }}
                    className="w-full appearance-none rounded-2xl border border-border bg-surface-solid/95 px-4 py-3 pr-10 text-sm text-foreground outline-none transition-all disabled:cursor-not-allowed disabled:opacity-60 focus:border-primary focus:ring-2 focus:ring-primary/20"
                  >
                    <option value="">
                      {province ? "Select District" : "Select Province first"}
                    </option>
                    {availableDistricts.map((dist) => (
                      <option key={dist} value={dist}>
                        {dist}
                      </option>
                    ))}
                  </select>
                  <svg
                    aria-hidden="true"
                    className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-primary/70"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </div>
              </div>
            </div>

            <PayoutAccountFields
              idPrefix="kyc-payout"
              payoutMethod={payoutMethod}
              onMethodChange={(v) => {
                setPayoutMethod(v);
                setError(null);
              }}
              accountName={payoutAccountName}
              onAccountNameChange={(v) => {
                setPayoutAccountName(v);
                setError(null);
              }}
              accountNumber={payoutAccountNumber}
              onAccountNumberChange={(v) => {
                setPayoutAccountNumber(v);
                setError(null);
              }}
              bankName={payoutBankName}
              onBankNameChange={(v) => {
                setPayoutBankName(v);
                setError(null);
              }}
              existingQrUrl={getTechnicianPayoutQrUrl()}
              hasExistingQr={hasExistingPayoutQr}
              pendingQr={pendingPayoutQr}
              onPendingQrChange={setPendingPayoutQr}
              onError={setError}
            />

            <div className="rounded-3xl border-2 border-dashed border-primary/25 bg-surface-tint/40 px-5 py-8 text-center">
              <p className="text-sm font-semibold text-foreground">
                Verification documents (private, admin only)
              </p>
              <p className="mt-1 text-xs text-muted">
                Upload citizenship/ID, license, or agricultural degree certificate (PNG, JPEG, or PDF · max 10 MB each).
              </p>

              <input
                ref={fileInputRef}
                id="tech-kyc-files"
                type="file"
                accept="image/png,image/jpeg,application/pdf"
                multiple
                onChange={handleFilesSelected}
                className="sr-only"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-agri btn-agri-outline mt-4 inline-flex items-center gap-2 border border-border bg-surface-solid px-6 py-2.5 text-sm font-semibold text-primary hover:border-primary/40 hover:bg-surface-tint"
              >
                <svg
                  aria-hidden="true"
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" x2="12" y1="3" y2="15" />
                </svg>
                <span>Choose Files</span>
              </button>
            </div>

            {documents.length > 0 && (
              <ul className="space-y-2.5">
                {documents.map((doc) => (
                  <li
                    key={doc.id}
                    className="animate-pop-in flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface-solid/95 px-4 py-3 text-sm shadow-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-foreground">
                        {doc.name}
                      </p>
                      <p className="text-[11px] text-muted">
                        {formatFileSize(doc.sizeBytes)} ·{" "}
                        {doc.dataUrl
                          ? "Ready to upload"
                          : doc.hasFile
                            ? "Stored securely (admin verifiable)"
                            : "Missing file bytes — please re-upload"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {(doc.dataUrl || doc.hasFile) && (
                        <button
                          type="button"
                          onClick={() => handlePreviewDocument(doc)}
                          disabled={previewLoadingId === doc.id}
                          className="btn-agri btn-agri-outline border border-primary/25 bg-surface-tint/60 px-3 py-1 text-xs font-semibold text-primary hover:bg-surface-tint disabled:opacity-60"
                        >
                          {previewLoadingId === doc.id ? "Loading..." : "Preview"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveDocument(doc.id)}
                        className="btn-agri px-3 py-1 text-xs font-semibold text-red-700 underline underline-offset-2 hover:bg-red-50"
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {error && (
              <p
                role="alert"
                className="animate-pop-in rounded-2xl border border-red-200 bg-red-50/95 px-4 py-2.5 text-xs font-medium text-red-700"
              >
                {error}
              </p>
            )}

            {successNote && (
              <p
                role="status"
                className="animate-pop-in rounded-2xl border border-accent/35 bg-surface-tint px-4 py-2.5 text-xs font-medium text-primary"
              >
                {successNote}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn-agri btn-agri-primary flex w-full items-center justify-center gap-2 px-6 py-4 text-sm font-semibold text-white disabled:opacity-70 sm:text-base"
            >
              <span>
                {submitting
                  ? "Submitting..."
                  : status === "PENDING"
                    ? "Update Verification Submission"
                    : "Submit for Verification"}
              </span>
            </button>
          </form>

          {previewDoc && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Preview ${previewDoc.name}`}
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
                    <p className="text-xs text-muted">{previewDoc.mimeType}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={previewDoc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-agri btn-agri-outline border border-border bg-background px-3.5 py-1.5 text-xs font-semibold text-foreground hover:bg-surface-tint hover:text-primary"
                    >
                      Open in New Tab
                    </a>
                    <button
                      type="button"
                      onClick={closePreview}
                      className="btn-agri btn-agri-primary px-4 py-1.5 text-xs font-semibold text-white"
                    >
                      Close
                    </button>
                  </div>
                </div>
                <div className="flex min-h-[320px] flex-1 items-center justify-center overflow-auto bg-background/70 p-4">
                  {previewDoc.mimeType === "application/pdf" ? (
                    <iframe
                      src={previewDoc.url}
                      title={previewDoc.name}
                      className="h-[70vh] w-full rounded-2xl border border-border bg-white"
                    />
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={previewDoc.url}
                      alt={previewDoc.name}
                      className="max-h-[70vh] max-w-full rounded-2xl border border-border bg-white object-contain shadow-sm"
                    />
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </TechnicianShell>
  );
}
