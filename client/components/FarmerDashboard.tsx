"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import {
  ApiError,
  CropCatalogApiItem,
  countFarmerActionablePayments,
  createAiRequestApi,
  fetchCropCatalog,
  fetchMyAiRequests,
  fetchMyBookings,
} from "@/lib/api";
import {
  clearPendingDiagnosis,
  readPendingDiagnosis,
  readPendingDiagnosisImages,
} from "@/lib/auth";
import { VoiceInputButton } from "@/components/VoiceInputButton";

const MAX_IMAGES = 5;
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/png", "image/jpeg"]);

interface UploadedPhoto {
  id: string;
  name: string;
  dataUrl: string;
}

function readBlobAsDataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === "string" ? reader.result : null);
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

export function FarmerDashboard() {
  const t = useTranslations("farmerDashboard");
  const tCrops = useTranslations("crops");
  const cropLabel = (item: { code: string; name: string }) =>
    tCrops.has(item.code) ? tCrops(item.code) : item.name;
  const locale = useLocale();
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [activeBookingsCount, setActiveBookingsCount] = useState(0);
  const [aiRequestsCount, setAiRequestsCount] = useState(0);
  const [pendingPaymentsCount, setPendingPaymentsCount] = useState(0);
  const [cropOptions, setCropOptions] = useState<CropCatalogApiItem[]>([]);

  const [initialDraft] = useState(() => readPendingDiagnosis());
  const [photos, setPhotos] = useState<UploadedPhoto[]>([]);
  const [isRestoringPhotos, setIsRestoringPhotos] = useState(
    Boolean(initialDraft && initialDraft.imageCount > 0)
  );
  const [cropCode, setCropCode] = useState(
    initialDraft?.category?.split(":")[1] ?? ""
  );
  const [description, setDescription] = useState(initialDraft?.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;

    Promise.all([
      fetchMyBookings().catch(() => ({ bookings: [] })),
      fetchMyAiRequests().catch(() => ({ requests: [] })),
      fetchCropCatalog().catch(() => ({ crops: [] })),
    ]).then(([bookingsRes, aiRes, cropsRes]) => {
      if (!active) return;
      const bookings = bookingsRes.bookings;
      setActiveBookingsCount(
        bookings.filter(
          (b) =>
            b.status === "PENDING_TECHNICIAN" ||
            b.status === "ACCEPTED_AWAITING_ADVANCE" ||
            b.status === "CONFIRMED" ||
            b.status === "IN_PROGRESS"
        ).length
      );
      setPendingPaymentsCount(countFarmerActionablePayments(bookings));
      setAiRequestsCount(aiRes.requests.length);
      setCropOptions(cropsRes.crops);
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!initialDraft || initialDraft.imageCount <= 0) return;
    let active = true;

    readPendingDiagnosisImages()
      .then(async (savedImages) => {
        if (!active || savedImages.length === 0) return;
        const restored = await Promise.all(
          savedImages.slice(0, MAX_IMAGES).map(async (item) => {
            const dataUrl = await readBlobAsDataUrl(item.blob);
            if (!dataUrl) return null;
            return {
              id: item.id,
              name: item.name,
              dataUrl,
            };
          })
        );
        if (!active) return;
        const validPhotos = restored.filter(
          (photo): photo is UploadedPhoto => photo !== null
        );
        if (validPhotos.length > 0) {
          setPhotos((prev) => (prev.length > 0 ? prev : validPhotos));
        }
      })
      .finally(() => {
        if (!active) return;
        setIsRestoringPhotos(false);
      });

    return () => {
      active = false;
    };
  }, [initialDraft]);

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;

    setError(null);
    const incoming = Array.from(fileList);
    const remainingSlots = MAX_IMAGES - photos.length;

    if (remainingSlots <= 0) {
      setError(t("errMaxImages", { max: MAX_IMAGES }));
      event.target.value = "";
      return;
    }

    const toRead = incoming.slice(0, remainingSlots);
    if (incoming.length > remainingSlots) {
      setError(t("errMaxImages", { max: MAX_IMAGES }));
    }

    for (const file of toRead) {
      if (!ALLOWED_MIME_TYPES.has(file.type)) {
        setError(t("errOnlyPngJpeg", { name: file.name }));
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        setError(t("errFileTooLarge", { name: file.name }));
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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (photos.length === 0) {
      setError(t("errAtLeastOnePhoto"));
      return;
    }
    if (!cropCode) {
      setError(t("errSelectCrop"));
      return;
    }
    const trimmed = description.trim();
    if (!trimmed) {
      setError(t("errEnterDescription"));
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await createAiRequestApi({
        cropCode,
        description: trimmed,
        language: locale === "en" ? "en" : "ne",
        images: photos.map((p) => ({ name: p.name, dataUrl: p.dataUrl })),
      });
      clearPendingDiagnosis();
      router.push(
        `/dashboard/farmer/ai-response?id=${encodeURIComponent(result.id)}`
      );
    } catch (err: unknown) {
      setError(
        err instanceof ApiError
          ? err.message
          : t("errAiFailed")
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const cropItems = cropOptions.filter((c) => c.subjectType === "CROP");
  const animalItems = cropOptions.filter((c) => c.subjectType === "ANIMAL");

  const statCards = [
    {
      label: t("statActiveBookings"),
      value: activeBookingsCount,
      href: "/dashboard/farmer/bookings",
      accent: "from-accent to-primary",
    },
    {
      label: t("statAiRequests"),
      value: aiRequestsCount,
      href: "/dashboard/farmer/history",
      accent: "from-[#3a8d5a] to-[#1e5c3a]",
    },
    {
      label: t("statPendingPayments"),
      value: pendingPaymentsCount,
      href: "/dashboard/farmer/bookings",
      accent: "from-[#d99b26] to-[#a66d14]",
      alert: pendingPaymentsCount > 0,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {statCards.map((card) => (
          <Link
            key={card.label}
            href={card.href}
            className="btn-agri group flex flex-col justify-between rounded-3xl border border-border bg-surface-solid/90 p-5 text-left shadow-xs hover:border-accent/50 hover:shadow-md"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-muted group-hover:text-primary">
                {card.label}
              </span>
              {"alert" in card && card.alert ? (
                <span className="relative flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-harvest opacity-75" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-harvest" />
                </span>
              ) : (
                <span
                  className={`h-2.5 w-2.5 rounded-full bg-gradient-to-br ${card.accent}`}
                />
              )}
            </div>
            <p className="mt-3 text-3xl font-extrabold tracking-tight text-foreground">
              {card.value}
            </p>
          </Link>
        ))}
      </div>

      <section className="rounded-3xl border border-border bg-surface-solid/85 p-5 shadow-sm sm:p-7">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
              {t("newDiagnosisTitle")}
            </h1>
            <p className="mt-0.5 text-xs text-muted sm:text-sm">
              {t("newDiagnosisSubtitle")}
            </p>
          </div>
          <span className="rounded-full border border-accent/25 bg-surface-tint px-3 py-1 text-xs font-semibold text-primary">
            {t("photosCount", { count: photos.length, max: MAX_IMAGES })}
          </span>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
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
                    aria-label={t("removePhoto", { name: photo.name })}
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
                  <span>{t("photoSlot")}</span>
                </button>
              )}

              {photos.length < MAX_IMAGES && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-agri-outline flex h-28 w-28 flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-primary/30 bg-surface-tint/45 text-xs font-semibold text-primary transition-all hover:-translate-y-0.5 hover:border-accent hover:bg-surface-tint active:scale-95 cursor-pointer sm:h-32 sm:w-32"
                >
                  <span>{t("addPhoto")}</span>
                  <span className="text-lg leading-none">+</span>
                </button>
              )}
            </div>
            <p className="mt-2 text-[11px] text-muted" suppressHydrationWarning>
              {isRestoringPhotos
                ? t("restoringPhotos")
                : t("uploadHint", { max: MAX_IMAGES })}
            </p>
          </div>

          <div>
            <label
              htmlFor="dashboard-crop-type"
              className="mb-1.5 block text-xs font-semibold text-muted"
            >
              {t("cropTypeLabel")}
            </label>
            <div className="relative">
              <select
                id="dashboard-crop-type"
                value={cropCode}
                onChange={(e) => {
                  setCropCode(e.target.value);
                  setError(null);
                }}
                className="w-full appearance-none rounded-2xl border border-border bg-background/80 px-4 py-3 pr-10 text-sm text-foreground outline-none transition-all focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
              >
                <option value="">
                  {cropOptions.length === 0
                    ? t("noCrops")
                    : t("selectCrop")}
                </option>
                {cropItems.length > 0 && (
                  <optgroup label={t("cropsGroup")}>
                    {cropItems.map((option) => (
                      <option key={option.code} value={option.code}>
                        {cropLabel(option)}
                      </option>
                    ))}
                  </optgroup>
                )}
                {animalItems.length > 0 && (
                  <optgroup label={t("animalsGroup")}>
                    {animalItems.map((option) => (
                      <option key={option.code} value={option.code}>
                        {cropLabel(option)}
                      </option>
                    ))}
                  </optgroup>
                )}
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
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="dashboard-description"
                className="block text-xs font-semibold text-muted"
              >
                {t("descriptionLabel")}
              </label>
              <VoiceInputButton
                mode="gemini"
                disabled={isSubmitting}
                onTranscript={(text) => {
                  setDescription((prev) =>
                    prev.trim() ? `${prev.trimEnd()} ${text}` : text
                  );
                  setError(null);
                }}
                onError={(msg) => setError(msg)}
              />
            </div>
            <textarea
              id="dashboard-description"
              rows={5}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setError(null);
              }}
              placeholder={t("descriptionPlaceholder")}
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

          <button
            type="submit"
            disabled={isSubmitting}
            className="btn-agri btn-agri-primary flex w-full items-center justify-center gap-2 px-6 py-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-75 sm:text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <span>{isSubmitting ? t("analyzing") : t("submitButton")}</span>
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
