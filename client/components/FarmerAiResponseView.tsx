"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import {
  DIAGNOSES_KEY,
  DiagnosisRecord,
  DiagnosisSeverity,
  approveDiagnosis,
  getStructuredDiagnosisFields,
} from "@/lib/farmer";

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

function getServerSnapshot(): string {
  return "[]";
}

function parseDiagnoses(raw: string): DiagnosisRecord[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DiagnosisRecord[]) : [];
  } catch {
    return [];
  }
}

const SEVERITY_STYLES: Record<
  DiagnosisSeverity,
  { badge: string; label: string }
> = {
  LOW: {
    badge: "border-emerald-300 bg-emerald-50 text-emerald-800",
    label: "Low",
  },
  MEDIUM: {
    badge: "border-amber-300 bg-amber-50 text-amber-800",
    label: "Medium",
  },
  HIGH: {
    badge: "border-orange-300 bg-orange-50 text-orange-800",
    label: "High",
  },
  CRITICAL: {
    badge: "border-red-300 bg-red-50 text-red-700",
    label: "Critical",
  },
};

export function FarmerAiResponseView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedId = searchParams.get("id");

  const rawDiagnoses = useSyncExternalStore(
    subscribeStorage,
    getDiagnosesSnapshot,
    getServerSnapshot
  );
  const diagnoses = parseDiagnoses(rawDiagnoses);

  const record: DiagnosisRecord | null = requestedId
    ? (diagnoses.find((d) => d.id === requestedId) ?? diagnoses[0] ?? null)
    : (diagnoses[0] ?? null);

  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);
  const [actionTaken, setActionTaken] = useState(false);

  if (!record) {
    return (
      <div className="rounded-3xl border border-dashed border-border bg-surface-solid/80 p-10 text-center">
        <h1 className="text-xl font-bold text-foreground">
          No diagnosis found yet
        </h1>
        <p className="mt-2 text-sm text-muted">
          Upload crop or animal photos from your dashboard to generate an AI response.
        </p>
        <div className="mt-5">
          <Link
            href="/dashboard/farmer"
            className="btn-agri btn-agri-primary inline-flex items-center px-6 py-3 text-sm font-semibold text-white"
          >
            Go to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const photos =
    record.imagePreviews.length > 0
      ? record.imagePreviews.map((url, idx) => ({
          url,
          name: record.imageNames[idx] ?? `Photo ${idx + 1}`,
        }))
      : record.imageNames.map((name) => ({ url: null, name }));

  const safeIdx = Math.min(selectedPhotoIdx, Math.max(photos.length - 1, 0));
  const activePhoto = photos[safeIdx];
  const severityStyle = SEVERITY_STYLES[record.severity];
  const fields = getStructuredDiagnosisFields(record);

  function handleApprove() {
    if (!record) return;
    approveDiagnosis(record.id);
    setActionTaken(true);
    router.push("/dashboard/farmer/history");
  }

  function handleBookTechnician() {
    if (!record) return;
    router.push(
      `/dashboard/farmer/book-technician?diagnosisId=${encodeURIComponent(record.id)}`
    );
  }

  return (
    <div className="space-y-6">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-surface-tint px-3 py-0.5 text-xs font-semibold text-primary">
            AI Response
          </span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-foreground">
            Preliminary Assessment
          </h1>
        </div>
        <Link
          href="/dashboard/farmer"
          className="btn-agri btn-agri-outline border border-border bg-surface-solid px-4 py-2 text-xs font-semibold text-muted hover:border-primary/40 hover:bg-surface-tint hover:text-primary"
        >
          ← New Diagnosis
        </Link>
      </div>

      {/* Large Main Photo Preview matching wireframe */}
      <div className="relative h-64 w-full overflow-hidden rounded-3xl border border-border bg-surface-tint/60 shadow-xs sm:h-80">
        {activePhoto?.url ? (
          <Image
            src={activePhoto.url}
            alt={activePhoto.name}
            fill
            unoptimized
            className="object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-sm font-semibold text-muted">
            <svg
              aria-hidden="true"
              className="h-10 w-10 text-primary/45"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            >
              <rect x="3" y="3" width="18" height="18" rx="3" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <path d="m21 15-5-5L5 21" />
            </svg>
            <span>Photo {safeIdx + 1}</span>
          </div>
        )}
        <span className="absolute bottom-3 left-3 rounded-full bg-foreground/70 px-3 py-1 text-xs font-medium text-white backdrop-blur-xs">
          Photo {safeIdx + 1} of {Math.max(photos.length, 1)}
        </span>
      </div>

      {/* Thumbnail Strip matching wireframe (photo 1, photo 2, photo 3, photo 4...) */}
      {photos.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {photos.map((photo, idx) => {
            const isSelected = idx === safeIdx;
            return (
              <button
                key={`${photo.name}-${idx}`}
                type="button"
                onClick={() => setSelectedPhotoIdx(idx)}
                className={`group relative h-20 w-24 overflow-hidden rounded-2xl border-2 bg-surface-tint/50 transition-all cursor-pointer active:scale-95 sm:h-24 sm:w-28 ${
                  isSelected
                    ? "border-primary ring-2 ring-primary/25"
                    : "border-border hover:border-accent"
                }`}
                aria-label={`View photo ${idx + 1}`}
              >
                {photo.url ? (
                  <Image
                    src={photo.url}
                    alt={photo.name}
                    fill
                    unoptimized
                    className="object-cover"
                  />
                ) : (
                  <span className="text-xs font-semibold text-muted">
                    photo {idx + 1}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Crop & Description Summary Card matching wireframe */}
      <div className="rounded-3xl border border-border bg-surface-solid/90 p-5 shadow-xs">
        <p className="text-sm text-foreground">
          <span className="font-semibold text-muted">
            {record.subjectType === "ANIMAL" ? "Animal :" : "Crop :"}
          </span>{" "}
          <span className="font-semibold text-primary">
            {record.categoryLabel}
          </span>
        </p>
        <p className="mt-2 text-sm leading-relaxed text-foreground">
          <span className="font-semibold text-muted">Description:</span>{" "}
          {record.description}
        </p>
      </div>

      {/* Critical-case escalation banner */}
      {record.recommendTechnician && (
        <div
          role="alert"
          className="animate-pop-in rounded-2xl border border-orange-200 bg-orange-50/90 px-4 py-3 text-xs font-medium text-orange-900"
        >
          This case appears <span className="font-bold">{severityStyle.label}</span> severity. We strongly recommend booking a KYC-verified technician rather than relying only on AI guidance.
        </div>
      )}

      {/* Structured AI Response Card matching wireframe */}
      <section className="rounded-3xl border border-border bg-surface-solid/95 p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <h2 className="text-base font-bold text-foreground">
            Disease Condition:{" "}
            <span
              className={`ml-1.5 inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-bold ${severityStyle.badge}`}
            >
              {severityStyle.label}
            </span>
          </h2>
          {record.status === "APPROVED" && (
            <span className="rounded-full border border-accent/35 bg-surface-tint px-3 py-0.5 text-xs font-semibold text-primary">
              Approved &amp; Saved
            </span>
          )}
        </div>

        <dl className="space-y-3 text-sm leading-relaxed">
          <div>
            <dt className="font-bold text-foreground">Possible problem:</dt>
            <dd className="text-muted">{fields.possibleProblem}</dd>
          </div>
          <div>
            <dt className="font-bold text-foreground">Observations:</dt>
            <dd className="text-muted">{fields.observations}</dd>
          </div>
          <div>
            <dt className="font-bold text-foreground">Safe next steps:</dt>
            <dd className="text-muted">{fields.safeNextSteps}</dd>
          </div>
          <div>
            <dt className="font-bold text-foreground">Missing information:</dt>
            <dd className="text-muted">{fields.missingInformation}</dd>
          </div>
        </dl>

        <p className="mt-5 rounded-2xl border border-border bg-background/80 px-4 py-2.5 text-xs font-medium italic text-muted">
          This is suggested solution by AI, not confirmed diagnosis.
        </p>
      </section>

      {/* Two Bottom Action Buttons matching wireframe */}
      <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2 sm:gap-5">
        <button
          type="button"
          onClick={handleApprove}
          disabled={actionTaken}
          className="btn-agri btn-agri-outline flex w-full items-center justify-center gap-2 border-2 border-primary/35 bg-surface-solid px-6 py-3.5 text-sm font-semibold text-primary hover:border-primary hover:bg-surface-tint disabled:opacity-60"
        >
          <svg
            aria-hidden="true"
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
          <span>Answer Approved</span>
        </button>

        <button
          type="button"
          onClick={handleBookTechnician}
          className="btn-agri btn-agri-primary flex w-full items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-white"
        >
          <span>Book Technician</span>
          <svg
            aria-hidden="true"
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M5 12h14" />
            <path d="m12 5 7 7-7 7" />
          </svg>
        </button>
      </div>
    </div>
  );
}
