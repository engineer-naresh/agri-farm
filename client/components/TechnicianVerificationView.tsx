"use client";

import Link from "next/link";
import { ChangeEvent, FormEvent, useRef, useState } from "react";
import {
  NEPAL_PROVINCES,
  NEPAL_PROVINCES_DISTRICTS,
} from "@/lib/farmer";
import {
  TechnicianDocumentItem,
  TechnicianProfileData,
  TechnicianVerificationStatus,
  createDocumentId,
  formatFileSize,
  readTechnicianProfile,
  saveTechnicianProfile,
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

function getInitialTechnician(): TechnicianProfileData {
  const saved = readTechnicianProfile();
  if (saved) return saved;
  return {
    fullName: "",
    specialization: "",
    experienceYears: "",
    consultationFee: "",
    province: "",
    district: "",
    documents: [],
    verificationStatus: "NOT_SUBMITTED",
    submittedAt: null,
    reviewNote: null,
  };
}

export function TechnicianVerificationView() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [initial] = useState<TechnicianProfileData>(() => getInitialTechnician());

  const [fullName, setFullName] = useState(initial.fullName);
  const [specialization, setSpecialization] = useState(initial.specialization);
  const [experienceYears, setExperienceYears] = useState(initial.experienceYears);
  const [consultationFee, setConsultationFee] = useState(initial.consultationFee);
  const [province, setProvince] = useState(initial.province);
  const [district, setDistrict] = useState(initial.district);
  const [documents, setDocuments] = useState<TechnicianDocumentItem[]>(
    initial.documents
  );
  const [status, setStatus] = useState<TechnicianVerificationStatus>(
    initial.verificationStatus
  );
  const [error, setError] = useState<string | null>(null);
  const [successNote, setSuccessNote] = useState<string | null>(null);

  const availableDistricts = province
    ? (NEPAL_PROVINCES_DISTRICTS[province] ?? [])
    : [];

  const statusMeta = STATUS_META[status];

  function handleFilesSelected(event: ChangeEvent<HTMLInputElement>) {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;

    setError(null);
    setSuccessNote(null);

    const added: TechnicianDocumentItem[] = [];
    for (const file of Array.from(fileList)) {
      if (!ALLOWED_DOC_TYPES.has(file.type)) {
        setError(`${file.name}: only PNG, JPEG, or PDF documents are allowed.`);
        continue;
      }
      if (file.size > MAX_DOC_BYTES) {
        setError(`${file.name}: exceeds 10 MB size limit.`);
        continue;
      }
      added.push({
        id: createDocumentId(),
        name: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
        uploadedAt: new Date().toISOString(),
      });
    }

    if (added.length > 0) {
      setDocuments((prev) => [...prev, ...added]);
    }
    event.target.value = "";
  }

  function handleRemoveDocument(id: string) {
    setDocuments((prev) => prev.filter((doc) => doc.id !== id));
    setError(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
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
    if (!experienceYears.trim() || Number.isNaN(exp) || exp < 0) {
      setError("Experience years must be 0 or greater.");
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
    if (documents.length === 0) {
      setError(
        "Please attach at least one private KYC verification document (license, certificate, or ID)."
      );
      return;
    }

    const updated: TechnicianProfileData = {
      fullName: fullName.trim(),
      specialization: specialization.trim(),
      experienceYears: experienceYears.trim(),
      consultationFee: consultationFee.trim(),
      province,
      district,
      documents,
      verificationStatus: "PENDING",
      submittedAt: new Date().toISOString(),
      reviewNote: null,
    };

    saveTechnicianProfile(updated);
    setStatus("PENDING");
    setSuccessNote(
      "Verification submitted! Once the admin approves your KYC documents, Dashboard and Requests will unlock."
    );
  }

  function handleSimulateApprove() {
    const updated: TechnicianProfileData = {
      fullName: fullName.trim() || "Verified Technician",
      specialization: specialization.trim() || "Crop Protection",
      experienceYears: experienceYears.trim() || "5",
      consultationFee: consultationFee.trim() || "500",
      province: province || "Bagmati Province",
      district: district || "Chitwan",
      documents,
      verificationStatus: "APPROVED",
      submittedAt: new Date().toISOString(),
      reviewNote: "Approved by admin (preview).",
    };
    saveTechnicianProfile(updated);
    setStatus("APPROVED");
    setSuccessNote(null);
  }

  return (
    <TechnicianShell activeKey="verification" verificationStatusOverride={status}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Get Verified
          </h1>
          <p className="mt-1 text-sm text-muted">
            Submit your professional details and private KYC documents to start receiving farmer bookings.
          </p>
        </div>

        {/* Status Banner matching wireframe */}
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
            </div>

            {status === "PENDING" && (
              <button
                type="button"
                onClick={handleSimulateApprove}
                className="btn-agri px-3 py-1 text-[11px] font-semibold text-primary underline underline-offset-2 hover:bg-surface-tint"
              >
                Preview: Simulate Admin Approve
              </button>
            )}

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
          {/* Row 1: Full Name | Specialization | Experience (years) */}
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

          {/* Row 2: Consultation Fee (Rs) | Province | District */}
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

          {/* Private KYC Documents Upload Dropzone matching wireframe */}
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

          {/* Uploaded Documents List matching wireframe: [document name] | Remove */}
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
                      {formatFileSize(doc.sizeBytes)} · Private bucket
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveDocument(doc.id)}
                    className="btn-agri px-3 py-1 text-xs font-semibold text-red-700 underline underline-offset-2 hover:bg-red-50"
                  >
                    Remove
                  </button>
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

          {/* Full-width Submit for Verification CTA matching wireframe */}
          <button
            type="submit"
            className="btn-agri btn-agri-primary flex w-full items-center justify-center gap-2 px-6 py-4 text-sm font-semibold text-white sm:text-base"
          >
            <span>
              {status === "PENDING"
                ? "Update Verification Submission"
                : "Submit for Verification"}
            </span>
          </button>
        </form>
      </div>
    </TechnicianShell>
  );
}
