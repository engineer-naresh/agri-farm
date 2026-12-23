"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChangeEvent, FormEvent, useRef, useState, useSyncExternalStore } from "react";
import {
  clearPendingDiagnosis,
  readPendingDiagnosis,
} from "@/lib/auth";
import {
  BOOKINGS_KEY,
  DIAGNOSES_KEY,
  DIAGNOSIS_CATEGORY_GROUPS,
  DiagnosisRecord,
  addDiagnosis,
  buildPreviewAiDiagnosis,
  readBookingSummaries,
  readDiagnoses,
  resolveDiagnosisCategory,
} from "@/lib/farmer";

const MAX_IMAGES = 5;
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/png", "image/jpeg"]);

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

function getBookingsSnapshot(): string {
  try {
    return window.localStorage.getItem(BOOKINGS_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function getServerSnapshot(): string {
  return "[]";
}

interface UploadedPhoto {
  id: string;
  name: string;
  dataUrl: string;
}

export function FarmerDashboard() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const rawDiagnoses = useSyncExternalStore(
    subscribeStorage,
    getDiagnosesSnapshot,
    getServerSnapshot
  );
  const rawBookings = useSyncExternalStore(
    subscribeStorage,
    getBookingsSnapshot,
    getServerSnapshot
  );

  // Use snapshot lengths directly to trigger reactive updates cleanly
  const diagnoses = rawDiagnoses ? readDiagnoses() : [];
  const bookings = rawBookings ? readBookingSummaries() : [];

  const activeBookingsCount = bookings.filter(
    (b) =>
      b.status === "PENDING_TECHNICIAN" ||
      b.status === "ACCEPTED_AWAITING_ADVANCE" ||
      b.status === "CONFIRMED" ||
      b.status === "IN_PROGRESS"
  ).length;
  const aiRequestsCount = diagnoses.length;
  const pendingPaymentsCount = bookings.filter(
    (b) =>
      (b.status === "ACCEPTED_AWAITING_ADVANCE" && !b.advancePaid) ||
      (b.status === "COMPLETED" && !b.finalPaid)
  ).length;

  const [initialDraft] = useState(() => readPendingDiagnosis());
  const [photos, setPhotos] = useState<UploadedPhoto[]>([]);
  const [cropType, setCropType] = useState(initialDraft?.category ?? "");
  const [description, setDescription] = useState(initialDraft?.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;

    setError(null);
    const incoming = Array.from(fileList);
    const remainingSlots = MAX_IMAGES - photos.length;

    if (remainingSlots <= 0) {
      setError(`You can upload up to ${MAX_IMAGES} images per diagnosis.`);
      event.target.value = "";
      return;
    }

    const toRead = incoming.slice(0, remainingSlots);
    if (incoming.length > remainingSlots) {
      setError(`Only up to ${MAX_IMAGES} photos are allowed per diagnosis.`);
    }

    for (const file of toRead) {
      if (!ALLOWED_MIME_TYPES.has(file.type)) {
        setError(`${file.name}: only PNG and JPEG images are allowed.`);
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        setError(`${file.name}: exceeds 10 MB limit.`);
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") {
          const dataUrl = reader.result;
          setPhotos((prev) => {
            if (prev.length >= MAX_IMAGES) return prev;
            return [
              ...prev,
              {
                id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                name: file.name,
                dataUrl,
              },
            ];
          });
        }
      };
      reader.readAsDataURL(file);
    }

    event.target.value = "";
  }

  function handleRemovePhoto(id: string) {
    setPhotos((prev) => prev.filter((item) => item.id !== id));
    setError(null);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (photos.length === 0) {
      setError("Please add at least 1 PNG or JPEG photo.");
      return;
    }
    if (!cropType) {
      setError("Please select a crop or animal type.");
      return;
    }
    const trimmed = description.trim();
    if (!trimmed) {
      setError("Please describe your problem.");
      return;
    }

    const { subjectType, label } = resolveDiagnosisCategory(cropType);
    const preview = buildPreviewAiDiagnosis(subjectType, label, trimmed);
    const id = `diag_${Date.now()}`;

    const record: DiagnosisRecord = {
      id,
      subjectType,
      categoryValue: cropType,
      categoryLabel: label,
      description: trimmed,
      imageNames: photos.map((p) => p.name),
      // Keep thumbnail previews compact for localStorage demo flow
      imagePreviews: photos.map((p) => p.dataUrl),
      severity: preview.severity,
      recommendTechnician: preview.recommendTechnician,
      answerText: preview.answerText,
      status: preview.recommendTechnician ? "TECHNICIAN_RECOMMENDED" : "AI_COMPLETED",
      approvedAt: null,
      createdAt: new Date().toISOString(),
    };

    addDiagnosis(record);
    clearPendingDiagnosis();
    setIsSubmitting(true);
    router.push(`/dashboard/farmer/ai-response?id=${encodeURIComponent(id)}`);
  }

  const statCards = [
    {
      label: "Active Bookings",
      value: activeBookingsCount,
      href: "/dashboard/farmer/bookings",
      accent: "from-accent to-primary",
    },
    {
      label: "AI Requests",
      value: aiRequestsCount,
      href: "/dashboard/farmer/history",
      accent: "from-[#3a8d5a] to-[#1e5c3a]",
    },
    {
      label: "Pending Payments",
      value: pendingPaymentsCount,
      href: "/dashboard/farmer/bookings",
      accent: "from-[#d99b26] to-[#a66d14]",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top 3 Stat Cards matching wireframe */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {statCards.map((card) => (
          <Link
            key={card.label}
            href={card.href}
            className="btn-agri group flex flex-col justify-between rounded-3xl border border-border bg-surface-solid/90 p-5 text-left shadow-xs hover:border-accent/50 hover:shadow-md"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-muted group-hover:text-primary">
                {card.label}
              </span>
              <span
                className={`h-2.5 w-2.5 rounded-full bg-gradient-to-br ${card.accent}`}
              />
            </div>
            <p className="mt-3 text-3xl font-extrabold tracking-tight text-foreground">
              {card.value}
            </p>
          </Link>
        ))}
      </div>

      {/* Main New Diagnosis Card matching wireframe */}
      <section className="rounded-3xl border border-border bg-surface-solid/85 p-5 shadow-sm sm:p-7">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
              New Diagnosis
            </h1>
            <p className="mt-0.5 text-xs text-muted sm:text-sm">
              Upload crop or animal photos to get instant AI preliminary guidance.
            </p>
          </div>
          <span className="rounded-full border border-accent/25 bg-surface-tint px-3 py-1 text-xs font-semibold text-primary">
            {photos.length}/{MAX_IMAGES} photos
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          {/* Photo Previews + Add Photo + square tile */}
          <div>
            <input
              ref={fileInputRef}
              id="new-diagnosis-photos"
              type="file"
              accept="image/png,image/jpeg"
              multiple
              onChange={handleFileChange}
              className="sr-only"
            />
            <div className="flex flex-wrap gap-3">
              {photos.map((photo) => (
                <div
                  key={photo.id}
                  className="animate-pop-in relative h-28 w-28 overflow-hidden rounded-2xl border border-border bg-background shadow-xs sm:h-32 sm:w-32"
                >
                  <Image
                    src={photo.dataUrl}
                    alt={photo.name}
                    fill
                    unoptimized
                    className="object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemovePhoto(photo.id)}
                    aria-label={`Remove ${photo.name}`}
                    className="btn-agri absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center bg-foreground/85 text-xs text-white hover:bg-foreground"
                  >
                    ×
                  </button>
                </div>
              ))}

              {photos.length === 0 && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex h-28 w-28 flex-col items-center justify-center gap-1.5 rounded-2xl border border-border bg-background/80 text-xs font-semibold text-muted transition-colors hover:border-accent hover:text-primary cursor-pointer sm:h-32 sm:w-32"
                >
                  <svg
                    aria-hidden="true"
                    className="h-6 w-6 text-primary/70"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect x="3" y="3" width="18" height="18" rx="3" />
                    <circle cx="8.5" cy="8.5" r="1.5" />
                    <path d="m21 15-5-5L5 21" />
                  </svg>
                  <span>Photo</span>
                </button>
              )}

              {photos.length < MAX_IMAGES && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-agri-outline flex h-28 w-28 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-primary/30 bg-surface-tint/45 text-xs font-semibold text-primary transition-all hover:-translate-y-0.5 hover:border-accent hover:bg-surface-tint active:scale-95 cursor-pointer sm:h-32 sm:w-32"
                >
                  <span>Add Photo</span>
                  <span className="text-lg leading-none">+</span>
                </button>
              )}
            </div>
            <p className="mt-2 text-[11px] text-muted">
              PNG or JPEG only, up to {MAX_IMAGES} photos (max 10 MB each).
            </p>
          </div>

          {/* Crop Type dropdown */}
          <div>
            <label
              htmlFor="dashboard-crop-type"
              className="mb-1.5 block text-xs font-semibold text-muted"
            >
              Crop Type
            </label>
            <div className="relative">
              <select
                id="dashboard-crop-type"
                value={cropType}
                onChange={(e) => {
                  setCropType(e.target.value);
                  setError(null);
                }}
                className="w-full appearance-none rounded-2xl border border-border bg-background/80 px-4 py-3 pr-10 text-sm text-foreground outline-none transition-all focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
              >
                <option value="">Select Crop</option>
                {DIAGNOSIS_CATEGORY_GROUPS.map((group) => (
                  <optgroup key={group.label} label={group.label}>
                    {group.options.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </optgroup>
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

          {/* Description textarea */}
          <div>
            <label
              htmlFor="dashboard-description"
              className="mb-1.5 block text-xs font-semibold text-muted"
            >
              Description
            </label>
            <textarea
              id="dashboard-description"
              rows={5}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setError(null);
              }}
              placeholder="Describe your problem here."
              className="w-full resize-none rounded-2xl border border-border bg-background/80 px-4 py-3 text-sm text-foreground placeholder:text-muted/70 outline-none transition-all focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="animate-pop-in rounded-2xl border border-red-200 bg-red-50/95 px-4 py-2.5 text-xs font-medium text-red-700"
            >
              {error}
            </p>
          )}

          {/* Get AI Answer primary pill button */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="btn-agri btn-agri-primary flex w-full items-center justify-center gap-2 px-6 py-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-75 sm:text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <span>{isSubmitting ? "Analyzing..." : "Get AI Answer"}</span>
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
        </form>
      </section>
    </div>
  );
}
