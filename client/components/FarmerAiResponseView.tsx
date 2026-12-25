"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AiRequestApiItem,
  ApiError,
  approveAiRequestApi,
  fetchAiRequestById,
  fetchMyAiRequests,
} from "@/lib/api";

const SEVERITY_STYLES: Record<
  AiRequestApiItem["severity"],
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
  UNKNOWN: {
    badge: "border-border bg-background text-muted",
    label: "Unknown",
  },
};

export function FarmerAiResponseView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedId = searchParams.get("id");

  const [record, setRecord] = useState<AiRequestApiItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);
  const [actionTaken, setActionTaken] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const load = async () => {
      try {
        if (requestedId) {
          const res = await fetchAiRequestById(requestedId);
          if (!active) return;
          setRecord(res.request);
        } else {
          const list = await fetchMyAiRequests();
          const latest = list.requests[0];
          if (latest) {
            const detail = await fetchAiRequestById(latest.id);
            if (!active) return;
            setRecord(detail.request);
          } else if (active) {
            setRecord(null);
          }
        }
      } catch (err: unknown) {
        if (!active) return;
        setError(
          err instanceof ApiError
            ? err.message
            : "Failed to load AI diagnosis."
        );
      } finally {
        if (active) setLoading(false);
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [requestedId]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-12 w-56 animate-pulse rounded-2xl bg-surface-tint" />
        <div className="h-64 animate-pulse rounded-3xl bg-surface-tint" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-3xl border border-red-200 bg-red-50 p-6 text-sm font-medium text-red-700">
        {error}
      </div>
    );
  }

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

  const photos = record.images ?? [];
  const safeIdx = Math.min(selectedPhotoIdx, Math.max(photos.length - 1, 0));
  const activePhoto = photos[safeIdx];
  const severityStyle = SEVERITY_STYLES[record.severity] ?? SEVERITY_STYLES.UNKNOWN;

  async function handleApprove() {
    if (!record) return;
    setActionTaken(true);
    try {
      await approveAiRequestApi(record.id);
      router.push("/dashboard/farmer/history");
    } catch (err: unknown) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to approve diagnosis."
      );
      setActionTaken(false);
    }
  }

  function handleBookTechnician() {
    if (!record) return;
    router.push(
      `/dashboard/farmer/book-technician?diagnosisId=${encodeURIComponent(record.id)}`
    );
  }

  return (
    <div className="space-y-6">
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

      {photos.length > 0 && (
        <>
          <div className="flex h-48 w-full flex-col items-center justify-center gap-2 rounded-3xl border border-border bg-surface-tint/60 text-sm font-semibold text-muted shadow-xs">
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
            <span>{activePhoto?.name ?? `Photo ${safeIdx + 1}`}</span>
            <span className="rounded-full bg-foreground/70 px-3 py-1 text-xs font-medium text-white">
              Photo {safeIdx + 1} of {photos.length}
            </span>
          </div>

          <div className="flex flex-wrap gap-3">
            {photos.map((photo, idx) => (
              <button
                key={photo.id}
                type="button"
                onClick={() => setSelectedPhotoIdx(idx)}
                className={`rounded-2xl border-2 bg-surface-tint/50 px-4 py-2 text-xs font-semibold transition-all cursor-pointer ${
                  idx === safeIdx
                    ? "border-primary text-primary ring-2 ring-primary/25"
                    : "border-border text-muted hover:border-accent"
                }`}
              >
                {photo.name}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="rounded-3xl border border-border bg-surface-solid/90 p-5 shadow-xs">
        <p className="text-sm text-foreground">
          <span className="font-semibold text-muted">
            {record.subjectType === "ANIMAL" ? "Animal :" : "Crop :"}
          </span>{" "}
          <span className="font-semibold text-primary">{record.cropName}</span>
        </p>
        <p className="mt-2 text-sm leading-relaxed text-foreground">
          <span className="font-semibold text-muted">Description:</span>{" "}
          {record.description}
        </p>
      </div>

      {record.recommendTechnician && (
        <div
          role="alert"
          className="animate-pop-in rounded-2xl border border-orange-200 bg-orange-50/90 px-4 py-3 text-xs font-medium text-orange-900"
        >
          This case appears <span className="font-bold">{severityStyle.label}</span> severity. We strongly recommend booking a KYC-verified technician rather than relying only on AI guidance.
        </div>
      )}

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
          {record.status === "RESOLVED" && (
            <span className="rounded-full border border-accent/35 bg-surface-tint px-3 py-0.5 text-xs font-semibold text-primary">
              Approved &amp; Saved
            </span>
          )}
        </div>

        <dl className="space-y-3 text-sm leading-relaxed">
          <div>
            <dt className="font-bold text-foreground">Possible problem:</dt>
            <dd className="text-muted">{record.fields.possibleProblem}</dd>
          </div>
          <div>
            <dt className="font-bold text-foreground">Observations:</dt>
            <dd className="text-muted">{record.fields.observations}</dd>
          </div>
          <div>
            <dt className="font-bold text-foreground">Safe next steps:</dt>
            <dd className="text-muted">{record.fields.safeNextSteps}</dd>
          </div>
          <div>
            <dt className="font-bold text-foreground">Missing information:</dt>
            <dd className="text-muted">{record.fields.missingInformation}</dd>
          </div>
        </dl>

        <p className="mt-5 rounded-2xl border border-border bg-background/80 px-4 py-2.5 text-xs font-medium italic text-muted">
          This is suggested solution by AI, not confirmed diagnosis.
        </p>
      </section>

      <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2 sm:gap-5">
        <button
          type="button"
          onClick={handleApprove}
          disabled={actionTaken || record.status === "RESOLVED"}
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
          <span>{record.status === "RESOLVED" ? "Approved" : "Answer Approved"}</span>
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
