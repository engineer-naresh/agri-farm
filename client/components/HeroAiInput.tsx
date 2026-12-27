"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import {
  type CropCatalogApiItem,
  fetchCropCatalog,
} from "@/lib/api";
import {
  getAuthSession,
  getDashboardPathForRole,
  savePendingDiagnosis,
  savePendingDiagnosisImages,
} from "@/lib/auth";
import { VoiceInputButton } from "@/components/VoiceInputButton";

const MAX_IMAGES = 5;
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_MIME_TYPES = new Set(["image/png", "image/jpeg"]);

interface SelectedImage {
  id: string;
  file: File;
  previewUrl: string;
}

function toCategoryValue(item: CropCatalogApiItem): string {
  return `${item.subjectType === "ANIMAL" ? "animal" : "crop"}:${item.code}`;
}

function getCategoryLabel(
  value: string,
  options: CropCatalogApiItem[],
  getName: (item: CropCatalogApiItem) => string,
  cropsGroupLabel: string,
  animalsGroupLabel: string
): string {
  const match = options.find((opt) => toCategoryValue(opt) === value);
  if (match) {
    const groupLabel =
      match.subjectType === "ANIMAL" ? animalsGroupLabel : cropsGroupLabel;
    return `${groupLabel} — ${getName(match)}`;
  }
  return value;
}

export function HeroAiInput() {
  const t = useTranslations("heroAi");
  const tc = useTranslations("common");
  const tCrops = useTranslations("crops");
  const cropLabel = (item: { code: string; name: string }) =>
    tCrops.has(item.code) ? tCrops(item.code) : item.name;
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [images, setImages] = useState<SelectedImage[]>([]);
  const [cropOptions, setCropOptions] = useState<CropCatalogApiItem[]>([]);
  const [isLoadingCategories, setIsLoadingCategories] = useState(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [categoryReloadKey, setCategoryReloadKey] = useState(0);
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isRedirecting, setIsRedirecting] = useState(false);

  const imagesRef = useRef<SelectedImage[]>([]);
  useEffect(() => {
    imagesRef.current = images;
  }, [images]);

  useEffect(() => {
    return () => {
      setIsRedirecting(false);
      imagesRef.current.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    };
  }, []);

  useEffect(() => {
    let active = true;

    fetchCropCatalog()
      .then((res) => {
        if (!active) return;
        setCropOptions(res.crops);
        setCategoriesError(null);
      })
      .catch(() => {
        if (!active) return;
        setCropOptions([]);
        setCategoriesError(t("categoriesError"));
      })
      .finally(() => {
        if (!active) return;
        setIsLoadingCategories(false);
      });

    return () => {
      active = false;
    };
  }, [categoryReloadKey, t]);

  const cropItems = cropOptions.filter((item) => item.subjectType === "CROP");
  const animalItems = cropOptions.filter(
    (item) => item.subjectType === "ANIMAL"
  );

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;

    setError(null);

    const incoming = Array.from(fileList);
    const remainingSlots = MAX_IMAGES - images.length;

    if (remainingSlots <= 0) {
      setError(t("errMaxImages", { max: MAX_IMAGES }));
      event.target.value = "";
      return;
    }

    const accepted: SelectedImage[] = [];
    const rejectedMessages: string[] = [];

    for (const file of incoming) {
      if (!ALLOWED_MIME_TYPES.has(file.type)) {
        rejectedMessages.push(t("errOnlyPngJpeg", { name: file.name }));
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        rejectedMessages.push(t("errFileTooLarge", { name: file.name }));
        continue;
      }
      if (accepted.length >= remainingSlots) {
        rejectedMessages.push(t("errMaxImages", { max: MAX_IMAGES }));
        break;
      }
      accepted.push({
        id: `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (accepted.length > 0) {
      setImages((prev) => [...prev, ...accepted]);
    }
    if (rejectedMessages.length > 0) {
      setError(rejectedMessages[0]);
    }

    event.target.value = "";
  }

  function handleRemoveImage(id: string) {
    setImages((prev) => {
      const target = prev.find((img) => img.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((img) => img.id !== id);
    });
    setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (images.length === 0) {
      setError(t("errAtLeastOnePhoto"));
      return;
    }
    if (!category) {
      setError(t("errSelectCategory"));
      return;
    }
    const trimmed = description.trim();
    if (!trimmed) {
      setError(t("errEnterDescription"));
      return;
    }

    setIsRedirecting(true);
    try {
      savePendingDiagnosis({
        category,
        categoryLabel: getCategoryLabel(
          category,
          cropOptions,
          cropLabel,
          t("cropsGroup"),
          t("animalsGroup")
        ),
        description: trimmed,
        imageCount: images.length,
        imageNames: images.map((img) => img.file.name),
        createdAt: new Date().toISOString(),
      });

      await savePendingDiagnosisImages(
        images.map((img) => ({
          id: img.id,
          name: img.file.name,
          mimeType: img.file.type,
          blob: img.file,
        }))
      );

      const session = getAuthSession();
      if (session) {
        router.push(getDashboardPathForRole(session.role));
      } else {
        router.push("/signup?from=diagnosis");
      }
    } finally {
      setIsRedirecting(false);
    }
  }

  return (
    <div className="agri-card rounded-3xl p-5 sm:p-6">
      <div className="mb-4 flex items-center justify-between">
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-foreground">
          <span className="h-2 w-2 rounded-full bg-accent" />
          {t("heading")}
        </span>
        <span className="rounded-full border border-accent/25 bg-surface-tint px-3 py-0.5 text-xs font-semibold text-primary">
          {t("photosCount", { count: images.length, max: MAX_IMAGES })}
        </span>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {/* Image Upload */}
        <div>
          <input
            ref={fileInputRef}
            id="diagnosis-images"
            type="file"
            accept="image/png,image/jpeg"
            multiple
            onChange={handleFileChange}
            className="sr-only"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn-agri btn-agri-outline flex w-full items-center justify-center gap-2.5 border-2 border-dashed border-primary/25 bg-surface-tint/50 px-5 py-3.5 text-sm font-semibold text-primary hover:border-accent hover:bg-surface-tint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <svg
              aria-hidden="true"
              className="h-5 w-5"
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
            <span>
              {images.length > 0 ? t("uploadMore") : t("uploadButton")}
            </span>
          </button>
          <p className="mt-1.5 text-center text-xs text-muted">
            {t("uploadHint", { max: MAX_IMAGES })}
          </p>

          {images.length > 0 && (
            <div className="mt-3 grid grid-cols-5 gap-2">
              {images.map((img) => (
                <div
                  key={img.id}
                  className="animate-pop-in group relative aspect-square overflow-hidden rounded-xl border border-border bg-surface-solid shadow-xs"
                >
                  <Image
                    src={img.previewUrl}
                    alt={img.file.name}
                    fill
                    unoptimized
                    className="object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveImage(img.id)}
                    aria-label={t("removePhoto", { name: img.file.name })}
                    className="btn-agri absolute right-1 top-1 flex h-5 w-5 items-center justify-center bg-foreground/85 text-xs text-white hover:bg-foreground"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Category Select */}
        <div>
          <label
            htmlFor="diagnosis-category"
            className="mb-1.5 block text-xs font-semibold text-muted"
          >
            {t("categoryLabel")}
          </label>
          <div className="relative">
            <select
              id="diagnosis-category"
              value={category}
              disabled={isLoadingCategories || cropOptions.length === 0}
              onChange={(e) => {
                setCategory(e.target.value);
                setError(null);
              }}
              className="w-full appearance-none rounded-2xl border border-border bg-surface-solid/90 px-4 py-2.5 pr-10 text-sm text-foreground outline-none transition-all focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20 disabled:cursor-not-allowed disabled:opacity-70"
            >
              <option value="">
                {isLoadingCategories
                  ? t("loadingCategories")
                  : cropOptions.length === 0
                    ? t("noCategories")
                    : t("selectCategory")}
              </option>
              {cropItems.length > 0 && (
                <optgroup label={t("cropsGroup")}>
                  {cropItems.map((option) => (
                    <option
                      key={option.id}
                      value={toCategoryValue(option)}
                    >
                      {cropLabel(option)}
                    </option>
                  ))}
                </optgroup>
              )}
              {animalItems.length > 0 && (
                <optgroup label={t("animalsGroup")}>
                  {animalItems.map((option) => (
                    <option
                      key={option.id}
                      value={toCategoryValue(option)}
                    >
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
          {categoriesError && (
            <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-red-700">
              <span>{categoriesError}</span>
              <button
                type="button"
                onClick={() => {
                  setIsLoadingCategories(true);
                  setCategoriesError(null);
                  setCategoryReloadKey((k) => k + 1);
                }}
                className="font-semibold text-primary hover:underline"
              >
                {tc("retry")}
              </button>
            </div>
          )}
        </div>

        {/* Description */}
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="diagnosis-description"
              className="block text-xs font-semibold text-muted"
            >
              {t("descriptionLabel")}
            </label>
            <VoiceInputButton
              mode="browser"
              disabled={isRedirecting}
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
            id="diagnosis-description"
            rows={3}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              setError(null);
            }}
            placeholder={t("descriptionPlaceholder")}
            className="w-full resize-none rounded-2xl border border-border bg-surface-solid/90 px-4 py-2.5 text-sm text-foreground placeholder:text-muted/70 outline-none transition-all focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
          />
        </div>

        {error && (
          <p
            role="alert"
            className="animate-pop-in rounded-2xl border border-red-200 bg-red-50/95 px-3.5 py-2 text-xs font-medium text-red-700"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={isRedirecting}
          className="btn-agri btn-agri-primary flex w-full items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          <span>{isRedirecting ? t("submitting") : t("submitButton")}</span>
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
            <path d="M5 12h14" />
            <path d="m12 5 7 7-7 7" />
          </svg>
        </button>

        <p className="text-center text-[11px] leading-relaxed text-muted">
          {t("disclaimerPrefix")}{" "}
          <Link href="/signup" className="font-semibold text-primary hover:underline">
            {t("disclaimerLink")}
          </Link>{" "}
          {t("disclaimerSuffix")}
        </p>
      </form>
    </div>
  );
}
