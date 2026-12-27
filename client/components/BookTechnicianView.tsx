"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { ChangeEvent, FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  AiRequestApiItem,
  ApiError,
  ApprovedTechnicianApiItem,
  createBookingApi,
  fetchAiRequestById,
  fetchApprovedTechnicians,
  getAiRequestImageUrl,
} from "@/lib/api";
import { ProtectedImage } from "@/components/ProtectedImage";

const MAX_IMAGES = 5;
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/png", "image/jpeg"]);
const DEFAULT_TIME_SLOTS = [
  "09:00 - 09:30",
  "10:00 - 10:30",
  "11:00 - 11:30",
  "14:00 - 14:30",
  "15:00 - 15:30",
  "16:00 - 16:30",
];

interface UploadedPhoto {
  id: string;
  name: string;
  dataUrl: string;
}

export function BookTechnicianView() {
  const router = useRouter();
  const t = useTranslations("bookTechnician");
  const tCrops = useTranslations("crops");
  const searchParams = useSearchParams();
  const diagnosisIdParam = searchParams.get("diagnosisId");
  const technicianIdParam = searchParams.get("technicianId");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [technicians, setTechnicians] = useState<ApprovedTechnicianApiItem[]>(
    []
  );
  const [linkedDiagnosis, setLinkedDiagnosis] =
    useState<AiRequestApiItem | null>(null);
  const [newPhotos, setNewPhotos] = useState<UploadedPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [specializationFilter, setSpecializationFilter] = useState("ALL");
  const [districtFilter, setDistrictFilter] = useState("ALL");
  const [selectedTechId, setSelectedTechId] = useState<string>("");
  const [requestedTechMissing, setRequestedTechMissing] = useState(false);
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    return () => {
      setIsSending(false);
    };
  }, []);

  useEffect(() => {
    if (!diagnosisIdParam) return;
    let active = true;
    fetchAiRequestById(diagnosisIdParam)
      .then((res) => {
        if (!active) return;
        setLinkedDiagnosis(res.request);
        setNote((prev) => prev || res.request.description || "");
      })
      .catch(() => {
        // Ignore invalid/unavailable diagnosis link
      });
    return () => {
      active = false;
    };
  }, [diagnosisIdParam]);

  useEffect(() => {
    let active = true;
    fetchApprovedTechnicians()
      .then((res) => {
        if (!active) return;
        setTechnicians(res.technicians);
        const preferred = technicianIdParam
          ? res.technicians.find((t) => t.id === technicianIdParam)
          : undefined;
        setRequestedTechMissing(Boolean(technicianIdParam && !preferred));
        if (preferred) {
          setSelectedTechId(preferred.id);
        } else if (res.technicians[0]) {
          setSelectedTechId(res.technicians[0].id);
        }
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof ApiError
            ? err.message
            : t("errLoadTechs")
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [technicianIdParam, t]);

  const specializations = useMemo(
    () => Array.from(new Set(technicians.map((t) => t.specialization))),
    [technicians]
  );
  const districts = useMemo(
    () => Array.from(new Set(technicians.map((t) => t.district).filter(Boolean))),
    [technicians]
  );

  const filteredTechnicians = useMemo(
    () =>
      technicians.filter((tech) => {
        if (
          specializationFilter !== "ALL" &&
          tech.specialization !== specializationFilter
        ) {
          return false;
        }
        if (districtFilter !== "ALL" && tech.district !== districtFilter) {
          return false;
        }
        return true;
      }),
    [technicians, specializationFilter, districtFilter]
  );

  const selectedTech =
    filteredTechnicians.find((t) => t.id === selectedTechId) ??
    filteredTechnicians[0] ??
    null;

  const isTechUnavailable =
    selectedTech?.availabilityStatus === "UNAVAILABLE";
  const hasCustomSlots = (selectedTech?.availableSlots?.length ?? 0) > 0;
  const selectableSlots = useMemo(() => {
    if (!selectedTech || isTechUnavailable) return [];
    return hasCustomSlots ? selectedTech.availableSlots : DEFAULT_TIME_SLOTS;
  }, [selectedTech, isTechUnavailable, hasCustomSlots]);

  const totalFee = selectedTech?.consultationFee ?? 0;
  const advanceAmount = Math.round(totalFee * 0.2);
  const finalAmount = totalFee - advanceAmount;

  const existingPhotoCount = linkedDiagnosis?.images?.length ?? 0;
  const remainingPhotoSlots = Math.max(
    0,
    MAX_IMAGES - existingPhotoCount - newPhotos.length
  );

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const fileList = event.target.files;
    if (!fileList || fileList.length === 0) return;

    setError(null);
    const incoming = Array.from(fileList);
    if (remainingPhotoSlots <= 0) {
      setError(t("errMaxPhotos", { max: MAX_IMAGES }));
      event.target.value = "";
      return;
    }

    const toRead = incoming.slice(0, remainingPhotoSlots);
    if (incoming.length > remainingPhotoSlots) {
      setError(t("errOnlyUpToPhotos", { max: MAX_IMAGES }));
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
          setNewPhotos((prev) => {
            if (existingPhotoCount + prev.length >= MAX_IMAGES) return prev;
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

  function handleRemoveNewPhoto(id: string) {
    setNewPhotos((prev) => prev.filter((item) => item.id !== id));
    setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!selectedTech) {
      setError(t("errSelectTech"));
      return;
    }
    if (isTechUnavailable) {
      setError(t("errTechUnavailable"));
      return;
    }
    if (!date) {
      setError(t("errSelectDate"));
      return;
    }
    if (!slot) {
      setError(t("errSelectSlot"));
      return;
    }

    setIsSending(true);
    try {
      await createBookingApi({
        technicianId: selectedTech.id,
        scheduledDate: date,
        scheduledSlot: slot,
        farmerNote: note.trim() || undefined,
        aiRequestId: linkedDiagnosis?.id,
        images:
          newPhotos.length > 0
            ? newPhotos.map((p) => ({ name: p.name, dataUrl: p.dataUrl }))
            : undefined,
      });
      setIsSending(false);
      router.push("/dashboard/farmer/bookings");
    } catch (err) {
      setIsSending(false);
      setError(
        err instanceof ApiError
          ? err.message
          : t("errBookingFailed")
      );
    }
  }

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

      {/* Filters */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="filter-specialization"
            className="mb-1.5 block text-xs font-semibold text-muted"
          >
            {t("filterSpecialization")}
          </label>
          <select
            id="filter-specialization"
            value={specializationFilter}
            onChange={(e) => {
              setSpecializationFilter(e.target.value);
              setSlot("");
            }}
            className="w-full rounded-2xl border border-border bg-surface-solid/95 px-4 py-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          >
            <option value="ALL">{t("filterAll")}</option>
            {specializations.map((spec) => (
              <option key={spec} value={spec}>
                {spec}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-district"
            className="mb-1.5 block text-xs font-semibold text-muted"
          >
            {t("filterDistrict")}
          </label>
          <select
            id="filter-district"
            value={districtFilter}
            onChange={(e) => {
              setDistrictFilter(e.target.value);
              setSlot("");
            }}
            className="w-full rounded-2xl border border-border bg-surface-solid/95 px-4 py-3 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
          >
            <option value="ALL">{t("filterAll")}</option>
            {districts.map((dist) => (
              <option key={dist} value={dist}>
                {dist}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="h-64 animate-pulse rounded-3xl bg-surface-tint" />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_340px]">
          <div className="space-y-4">
            {requestedTechMissing && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50/90 px-4 py-2.5 text-xs font-medium text-amber-900">
                {t("requestedTechMissing")}
              </div>
            )}
            {filteredTechnicians.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-border bg-surface-solid/80 p-8 text-center text-sm text-muted">
                {t("emptyTitle")}
                <div className="mt-3">
                  <Link href="/dashboard/admin/verification" className="font-semibold text-primary underline">
                    {t("approveInAdmin")}
                  </Link>
                </div>
              </div>
            ) : (
              filteredTechnicians.map((tech) => {
                const isSelected = selectedTech?.id === tech.id;
                const initials = tech.name
                  .split(/\s+/)
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((p) => p[0]?.toUpperCase() ?? "")
                  .join("");

                return (
                  <button
                    key={tech.id}
                    type="button"
                    onClick={() => {
                      setSelectedTechId(tech.id);
                      setSlot("");
                      setError(null);
                    }}
                    className={`flex w-full items-center gap-4 rounded-3xl border-2 p-4 text-left transition-all cursor-pointer active:scale-[0.985] sm:p-5 ${
                      isSelected
                        ? "border-primary bg-surface-solid shadow-[0_14px_30px_-18px_rgba(27,94,56,0.45)] ring-4 ring-primary/10"
                        : "border-border bg-surface-solid/80 hover:-translate-y-0.5 hover:border-accent/60 hover:bg-surface-solid"
                    }`}
                  >
                    <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-white bg-gradient-to-br from-accent to-primary text-lg font-bold text-white shadow-sm ring-2 ring-accent/30">
                      {initials}
                    </span>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-bold text-foreground">
                          {tech.name}
                        </h2>
                        <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                          {t("verifiedBadge")}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-primary">
                        {tech.specialization}
                      </p>
                      <p className="text-xs text-muted">
                        {t("experienceYears", { years: tech.experienceYears })} · {tech.district || t("defaultLocation")}
                      </p>
                      <p className="pt-1 text-xs font-semibold text-foreground">
                        {t("ratingLabel")}{" "}
                        <span className="text-harvest">
                          {tech.reviewCount > 0 ? `★ ${tech.rating.toFixed(1)}` : t("ratingNew")}
                        </span>{" "}
                        <span className="mx-1.5 text-border">|</span>{" "}
                        {t("feeLabel", { amount: tech.consultationFee })}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <aside className="h-fit rounded-3xl border border-border bg-surface-solid/95 p-5 shadow-sm">
            <h2 className="text-base font-bold text-foreground">
              {t("bookCardTitle", {
                name: selectedTech ? selectedTech.name : t("bookCardDefaultName"),
              })}
            </h2>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
              <div>
                <label
                  htmlFor="booking-date"
                  className="mb-1.5 block text-xs font-semibold text-muted"
                >
                  {t("dateLabel")}
                </label>
                <input
                  id="booking-date"
                  type="date"
                  value={date}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setError(null);
                  }}
                  className="w-full rounded-2xl border border-border bg-background/80 px-4 py-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label
                  htmlFor="booking-slot"
                  className="mb-1.5 block text-xs font-semibold text-muted"
                >
                  {t("slotLabel")}
                </label>
                <select
                  id="booking-slot"
                  value={slot}
                  disabled={!selectedTech || isTechUnavailable}
                  onChange={(e) => {
                    setSlot(e.target.value);
                    setError(null);
                  }}
                  className="w-full rounded-2xl border border-border bg-background/80 px-4 py-2.5 text-sm text-foreground outline-none disabled:opacity-60 focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  <option value="">
                    {isTechUnavailable
                      ? t("slotUnavailable")
                      : t("slotSelect")}
                  </option>
                  {selectableSlots.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                {selectedTech && isTechUnavailable && (
                  <p className="mt-1.5 text-[11px] font-medium text-amber-800">
                    {t("techUnavailableNote")}
                  </p>
                )}
                {selectedTech && !isTechUnavailable && !hasCustomSlots && (
                  <p className="mt-1.5 text-[11px] text-muted">
                    {t("defaultSlotsNote")}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="booking-note"
                  className="mb-1.5 block text-xs font-semibold text-muted"
                >
                  {t("noteLabel")}
                </label>
                <textarea
                  id="booking-note"
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t("notePlaceholder")}
                  className="w-full resize-none rounded-2xl border border-border bg-background/80 px-4 py-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="space-y-2 rounded-2xl border border-border bg-background/60 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-muted">
                    {t("attachedPhotos", {
                      count: existingPhotoCount + newPhotos.length,
                      max: MAX_IMAGES,
                    })}
                  </span>
                  {remainingPhotoSlots > 0 && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="btn-agri btn-agri-outline border border-primary/30 bg-surface-tint px-3 py-1 text-[11px] font-semibold text-primary hover:border-primary/50"
                    >
                      {t("attachPhoto")}
                    </button>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  id="booking-photos"
                  type="file"
                  accept="image/png,image/jpeg"
                  multiple
                  onChange={handleFileChange}
                  className="sr-only"
                />

                {linkedDiagnosis && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-accent/30 bg-surface-tint/70 px-3 py-2 text-[11px]">
                    <span className="truncate font-semibold text-primary">
                      {t("linkedLabel", {
                        crop: tCrops.has(linkedDiagnosis.cropCode)
                          ? tCrops(linkedDiagnosis.cropCode)
                          : linkedDiagnosis.cropName,
                      })}
                    </span>
                    <button
                      type="button"
                      onClick={() => setLinkedDiagnosis(null)}
                      className="font-semibold text-muted hover:text-red-700 cursor-pointer"
                    >
                      {t("unlink")}
                    </button>
                  </div>
                )}

                {existingPhotoCount + newPhotos.length === 0 ? (
                  <p className="text-[11px] text-muted">
                    {t("photosHint", { max: MAX_IMAGES })}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {(linkedDiagnosis?.images ?? []).map((img) => (
                      <div
                        key={img.id}
                        className="relative h-14 w-14 overflow-hidden rounded-xl border border-accent/40 bg-surface-solid"
                        title={img.name}
                      >
                        <ProtectedImage
                          url={getAiRequestImageUrl(linkedDiagnosis!.id, img.id)}
                          alt={img.name}
                          hasFile={img.hasFile}
                          className="h-full w-full object-cover"
                          fallbackText={t("noFile")}
                        />
                      </div>
                    ))}
                    {newPhotos.map((photo) => (
                      <div
                        key={photo.id}
                        className="relative h-14 w-14 overflow-hidden rounded-xl border border-border bg-surface-solid"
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
                          onClick={() => handleRemoveNewPhoto(photo.id)}
                          aria-label={t("removePhotoAria", { name: photo.name })}
                          className="btn-agri absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center bg-foreground/85 text-[10px] text-white"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1 rounded-2xl border border-border bg-background/70 p-3.5 text-xs">
                <div className="flex items-center justify-between font-bold text-foreground">
                  <span>{t("totalFee")}</span>
                  <span>{t("currencyAmount", { amount: totalFee })}</span>
                </div>
                <div className="flex items-center justify-between text-primary">
                  <span>{t("advanceFee")}</span>
                  <span className="font-semibold">
                    {t("currencyAmount", { amount: advanceAmount })}
                  </span>
                </div>
                <div className="flex items-center justify-between text-muted">
                  <span>{t("finalFee")}</span>
                  <span className="font-semibold">
                    {t("currencyAmount", { amount: finalAmount })}
                  </span>
                </div>
              </div>

              {error && (
                <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={!selectedTech || isTechUnavailable || isSending}
                className="btn-agri btn-agri-primary flex w-full items-center justify-center px-5 py-3.5 text-sm font-semibold text-white disabled:opacity-65"
              >
                {isSending ? t("submitSending") : t("submitButton")}
              </button>
            </form>
          </aside>
        </div>
      )}
    </div>
  );
}
