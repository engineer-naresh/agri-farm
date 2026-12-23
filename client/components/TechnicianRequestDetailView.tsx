"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import {
  DEFAULT_TECH_REQUESTS,
  TECH_REQUESTS_KEY,
  TechBookingRequest,
  updateTechRequest,
} from "@/lib/technician";

function subscribeStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getRequestsSnapshot(): string {
  try {
    return (
      window.localStorage.getItem(TECH_REQUESTS_KEY) ??
      JSON.stringify(DEFAULT_TECH_REQUESTS)
    );
  } catch {
    return JSON.stringify(DEFAULT_TECH_REQUESTS);
  }
}

function getServerSnapshot(): string {
  return JSON.stringify(DEFAULT_TECH_REQUESTS);
}

function parseRequests(raw: string): TechBookingRequest[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0
      ? (parsed as TechBookingRequest[])
      : DEFAULT_TECH_REQUESTS;
  } catch {
    return DEFAULT_TECH_REQUESTS;
  }
}

const SEVERITY_BADGE: Record<TechBookingRequest["severity"], string> = {
  LOW: "border-emerald-300 bg-emerald-50 text-emerald-800",
  MEDIUM: "border-amber-300 bg-amber-50 text-amber-800",
  HIGH: "border-orange-300 bg-orange-50 text-orange-800",
  CRITICAL: "border-red-300 bg-red-50 text-red-700",
};

export function TechnicianRequestDetailView({
  requestId,
}: {
  requestId: string;
}) {
  const router = useRouter();
  const rawRequests = useSyncExternalStore(
    subscribeStorage,
    getRequestsSnapshot,
    getServerSnapshot
  );
  const [localPatch, setLocalPatch] = useState<Partial<TechBookingRequest> | null>(
    null
  );
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);

  const requests = parseRequests(rawRequests);
  const baseRequest = requests.find((r) => r.id === requestId) ?? null;
  const request: TechBookingRequest | null = baseRequest
    ? { ...baseRequest, ...localPatch }
    : null;

  if (!request) {
    return (
      <div className="rounded-3xl border border-dashed border-border bg-surface-solid/85 p-10 text-center">
        <h1 className="text-xl font-bold text-foreground">
          Booking request not found
        </h1>
        <p className="mt-2 text-sm text-muted">
          Return to your Technician Dashboard to pick an active request.
        </p>
        <div className="mt-5">
          <Link
            href="/dashboard/technician"
            className="btn-agri btn-agri-primary inline-flex items-center px-6 py-3 text-sm font-semibold text-white"
          >
            Back to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  function handleReject() {
    if (!request) return;
    updateTechRequest(request.id, { status: "REJECTED" });
    router.push("/dashboard/technician");
  }

  function handleAccept() {
    if (!request) return;
    const patch: Partial<TechBookingRequest> = {
      status: "ACCEPTED_AWAITING_ADVANCE",
    };
    updateTechRequest(request.id, patch);
    setLocalPatch(patch);
  }

  function handleSimulateAdvancePaid() {
    if (!request) return;
    const patch: Partial<TechBookingRequest> = {
      status: "CONFIRMED",
      advancePaid: true,
    };
    updateTechRequest(request.id, patch);
    setLocalPatch(patch);
  }

  const photoCount = Math.min(Math.max(request.photoCount, 1), 5);
  const safePhotoIdx = Math.min(activePhotoIdx, photoCount - 1);
  const isPending = request.status === "PENDING_TECHNICIAN";
  const isAwaitingAdvance = request.status === "ACCEPTED_AWAITING_ADVANCE";
  const isConfirmed =
    request.status === "CONFIRMED" || request.status === "IN_PROGRESS";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          Booking Request
        </h1>
        <Link
          href="/dashboard/technician"
          className="btn-agri btn-agri-outline border border-border bg-surface-solid px-4 py-2 text-xs font-semibold text-muted hover:border-primary/40 hover:bg-surface-tint hover:text-primary"
        >
          ← Back to Dashboard
        </Link>
      </div>

      {/* Exact 2-column Split matching wireframe */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Left: Max 5 photos preview box */}
        <div className="space-y-3">
          <div className="flex min-h-[280px] flex-col items-center justify-center rounded-3xl border border-border bg-surface-tint/55 p-6 text-center shadow-xs sm:min-h-[320px]">
            <svg
              aria-hidden="true"
              className="h-10 w-10 text-primary/50"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="3" width="18" height="18" rx="3" />
              <circle cx="8.5" cy="8.5" r="1.5" />
              <path d="m21 15-5-5L5 21" />
            </svg>
            <p className="mt-3 text-base font-bold text-foreground">
              Photo {safePhotoIdx + 1} of {photoCount}
            </p>
            <p className="mt-1 text-xs font-medium text-muted">
              Max 5 photos attached
            </p>
          </div>

          {photoCount > 1 && (
            <div className="flex flex-wrap gap-2">
              {Array.from({ length: photoCount }).map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActivePhotoIdx(idx)}
                  className={`btn-agri border px-3.5 py-1.5 text-xs font-semibold ${
                    idx === safePhotoIdx
                      ? "btn-agri-primary border-transparent text-white"
                      : "btn-agri-outline border-border bg-surface-solid text-muted hover:border-accent hover:text-primary"
                  }`}
                >
                  Photo {idx + 1}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Details Box + Reject / Accept buttons */}
        <div className="flex flex-col gap-4">
          <section className="flex-1 rounded-3xl border border-border bg-surface-solid/95 p-6 shadow-xs">
            <dl className="space-y-3 text-sm leading-relaxed">
              <div>
                <dt className="inline font-bold text-foreground">Farmer: </dt>
                <dd className="inline text-muted">
                  {request.farmerName}, {request.farmerDistrict}
                </dd>
              </div>
              <div>
                <dt className="inline font-bold text-foreground">Crop: </dt>
                <dd className="inline font-semibold text-primary">
                  {request.crop}
                </dd>
              </div>
              <div>
                <dt className="font-bold text-foreground">Description:</dt>
                <dd className="mt-0.5 text-muted">{request.description}</dd>
              </div>
              <div>
                <dt className="inline font-bold text-foreground">Schedule: </dt>
                <dd className="inline text-muted">
                  {request.scheduledDate}, {request.scheduledSlot}
                </dd>
              </div>
              <div>
                <dt className="inline font-bold text-foreground">Fee: </dt>
                <dd className="inline font-bold text-foreground">
                  Rs {request.totalFee}
                </dd>
                <p className="mt-0.5 text-xs text-muted">
                  Advance 20%: Rs {request.advanceAmount} · Final 80%: Rs{" "}
                  {request.finalAmount}
                </p>
              </div>
            </dl>
          </section>

          {/* Reject & Accept Buttons side by side matching wireframe */}
          {isPending && (
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleReject}
                className="btn-agri btn-agri-outline border-2 border-border bg-surface-solid px-5 py-3.5 text-sm font-semibold text-red-700 hover:border-red-300 hover:bg-red-50"
              >
                Reject
              </button>
              <button
                type="button"
                onClick={handleAccept}
                className="btn-agri btn-agri-primary px-5 py-3.5 text-sm font-semibold text-white"
              >
                Accept
              </button>
            </div>
          )}

          {isAwaitingAdvance && (
            <div
              role="status"
              className="animate-pop-in rounded-3xl border border-amber-300 bg-amber-50/85 p-4 text-xs"
            >
              <p className="font-bold text-amber-900">
                Accepted — awaiting 20% advance (Rs {request.advanceAmount})
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Link
                  href={`/dashboard/technician/chat?bookingId=${encodeURIComponent(
                    request.id
                  )}`}
                  className="btn-agri btn-agri-primary px-5 py-2 text-xs font-semibold text-white"
                >
                  Preview Chat
                </Link>
                <button
                  type="button"
                  onClick={handleSimulateAdvancePaid}
                  className="btn-agri px-3 py-1.5 font-semibold text-primary underline underline-offset-2 hover:bg-surface-tint"
                >
                  Preview: Advance Paid
                </button>
              </div>
            </div>
          )}

          {isConfirmed && (
            <div className="animate-pop-in flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-emerald-300 bg-emerald-50/85 p-4 text-xs">
              <span className="font-bold text-emerald-900">
                Confirmed (20% advance paid)
              </span>
              <Link
                href={`/dashboard/technician/chat?bookingId=${encodeURIComponent(
                  request.id
                )}`}
                className="btn-agri btn-agri-primary px-5 py-2 text-xs font-semibold text-white"
              >
                Open Chat
              </Link>
            </div>
          )}

          {request.status === "REJECTED" && (
            <p className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-center text-xs font-semibold text-red-700">
              Request Rejected
            </p>
          )}

          {request.status === "COMPLETED" && (
            <p className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-center text-xs font-semibold text-emerald-800">
              {request.finalPaid
                ? "Completed · Fully Paid"
                : request.finalRequested
                  ? "Completed · Final 80% Requested"
                  : "Completed"}
            </p>
          )}
        </div>
      </div>

      {/* Supporting AI Summary Card */}
      <section className="rounded-3xl border border-border bg-surface-solid/90 p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-primary">
            Preliminary AI Summary (Informational)
          </h2>
          <span
            className={`inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-bold ${SEVERITY_BADGE[request.severity]}`}
          >
            {request.severity}
          </span>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          {request.aiSummary}
        </p>
      </section>
    </div>
  );
}
