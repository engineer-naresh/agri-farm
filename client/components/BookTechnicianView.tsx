"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { FormEvent, useMemo, useState, useSyncExternalStore } from "react";
import {
  APPROVED_TECHNICIANS,
  BookingRecord,
  DIAGNOSES_KEY,
  DiagnosisRecord,
  addBooking,
  createBookingId,
  markDiagnosisBooked,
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

export function BookTechnicianView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const diagnosisIdParam = searchParams.get("diagnosisId");

  const rawDiagnoses = useSyncExternalStore(
    subscribeStorage,
    getDiagnosesSnapshot,
    getServerSnapshot
  );
  const diagnoses = parseDiagnoses(rawDiagnoses);
  const attachedDiagnosis: DiagnosisRecord | null = diagnosisIdParam
    ? (diagnoses.find((d) => d.id === diagnosisIdParam) ?? diagnoses[0] ?? null)
    : (diagnoses[0] ?? null);

  const [specializationFilter, setSpecializationFilter] = useState("ALL");
  const [districtFilter, setDistrictFilter] = useState("ALL");
  const [selectedTechId, setSelectedTechId] = useState(
    APPROVED_TECHNICIANS[0]?.id ?? ""
  );
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  const specializations = useMemo(
    () => Array.from(new Set(APPROVED_TECHNICIANS.map((t) => t.specialization))),
    []
  );
  const districts = useMemo(
    () => Array.from(new Set(APPROVED_TECHNICIANS.map((t) => t.district))),
    []
  );

  const filteredTechnicians = useMemo(
    () =>
      APPROVED_TECHNICIANS.filter((tech) => {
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
    [specializationFilter, districtFilter]
  );

  const selectedTech =
    filteredTechnicians.find((t) => t.id === selectedTechId) ??
    filteredTechnicians[0] ??
    null;

  const totalFee = selectedTech?.consultationFee ?? 0;
  const advanceAmount = Math.round(totalFee * 0.2);
  const finalAmount = totalFee - advanceAmount;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!selectedTech) {
      setError("Please select an approved technician.");
      return;
    }
    if (!date) {
      setError("Please choose a preferred consultation date.");
      return;
    }
    if (!slot) {
      setError("Please select an available time slot.");
      return;
    }

    const booking: BookingRecord = {
      id: createBookingId(),
      diagnosisId: attachedDiagnosis?.id ?? null,
      cropLabel: attachedDiagnosis?.categoryLabel ?? "Crop — General",
      description:
        attachedDiagnosis?.description ??
        (note.trim() || "Scheduled consultation request"),
      imageCount: attachedDiagnosis?.imageNames.length ?? 0,
      technicianId: selectedTech.id,
      technicianName: selectedTech.name,
      technicianSpecialization: selectedTech.specialization,
      technicianDistrict: selectedTech.district,
      scheduledDate: date,
      scheduledSlot: slot,
      farmerNote: note.trim(),
      consultationFeeSnapshot: totalFee,
      advanceAmount,
      finalAmount,
      status: "PENDING_TECHNICIAN",
      advancePaid: false,
      finalPaid: false,
      reviewed: false,
      resolutionOutcome: null,
      createdAt: new Date().toISOString(),
    };

    addBooking(booking);
    if (attachedDiagnosis) {
      markDiagnosisBooked(attachedDiagnosis.id);
    }

    setIsSending(true);
    router.push("/dashboard/farmer/bookings");
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          Book Technician
        </h1>
        <p className="mt-1 text-sm text-muted">
          Choose a KYC-verified technician. You only pay the 20% advance after they accept.
        </p>
      </div>

      {/* Top Filter Row matching wireframe: Specialization | District */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="filter-specialization"
            className="mb-1.5 block text-xs font-semibold text-muted"
          >
            Specialization
          </label>
          <div className="relative">
            <select
              id="filter-specialization"
              value={specializationFilter}
              onChange={(e) => {
                setSpecializationFilter(e.target.value);
                setSlot("");
              }}
              className="w-full appearance-none rounded-2xl border border-border bg-surface-solid/95 px-4 py-3 pr-10 text-sm text-foreground outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/20"
            >
              <option value="ALL">All</option>
              {specializations.map((spec) => (
                <option key={spec} value={spec}>
                  {spec}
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
            htmlFor="filter-district"
            className="mb-1.5 block text-xs font-semibold text-muted"
          >
            District
          </label>
          <div className="relative">
            <select
              id="filter-district"
              value={districtFilter}
              onChange={(e) => {
                setDistrictFilter(e.target.value);
                setSlot("");
              }}
              className="w-full appearance-none rounded-2xl border border-border bg-surface-solid/95 px-4 py-3 pr-10 text-sm text-foreground outline-none transition-all focus:border-primary focus:ring-2 focus:ring-primary/20"
            >
              <option value="ALL">All</option>
              {districts.map((dist) => (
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

      {/* Main 2-column Split: Left Technician List | Right Booking Form */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_340px]">
        {/* Left: Approved Technicians List */}
        <div className="space-y-4">
          {filteredTechnicians.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-border bg-surface-solid/80 p-8 text-center text-sm text-muted">
              No verified technicians match those filters. Try selecting{" "}
              <button
                type="button"
                onClick={() => {
                  setSpecializationFilter("ALL");
                  setDistrictFilter("ALL");
                }}
                className="font-semibold text-primary underline"
              >
                All
              </button>
              .
            </div>
          ) : (
            filteredTechnicians.map((tech) => {
              const isSelected = selectedTech?.id === tech.id;
              return (
                <button
                  key={tech.id}
                  type="button"
                  onClick={() => {
                    setSelectedTechId(tech.id);
                    setSlot("");
                    setError(null);
                  }}
                  className={`flex w-full items-center gap-4 rounded-3xl border-2 p-4 text-left transition-all duration-200 cursor-pointer active:scale-[0.985] sm:p-5 ${
                    isSelected
                      ? "border-primary bg-surface-solid shadow-[0_14px_30px_-18px_rgba(27,94,56,0.45)] ring-4 ring-primary/10"
                      : "border-border bg-surface-solid/80 hover:-translate-y-0.5 hover:border-accent/60 hover:bg-surface-solid"
                  }`}
                >
                  {/* Circular Avatar */}
                  <span
                    className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-white text-lg font-bold shadow-sm ring-2 sm:h-20 sm:w-20 sm:text-xl ${
                      tech.avatarClass
                    } ${isSelected ? "ring-accent/40" : "ring-border"}`}
                  >
                    {tech.initials}
                  </span>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-foreground">
                        {tech.name}
                      </h2>
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                        <svg
                          aria-hidden="true"
                          className="h-3 w-3"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                        Verified
                      </span>
                    </div>

                    <p className="text-xs font-medium text-primary">
                      {tech.specialization}
                    </p>
                    <p className="text-xs text-muted">
                      {tech.experienceYears} yrs · {tech.district}
                    </p>

                    <p className="pt-1 text-xs font-semibold text-foreground">
                      Rating{" "}
                      <span className="text-harvest">★ {tech.rating.toFixed(1)}</span>{" "}
                      <span className="font-normal text-muted">
                        ({tech.reviewCount})
                      </span>{" "}
                      <span className="mx-1.5 text-border">|</span> Fee Rs{" "}
                      {tech.consultationFee}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Right: Book Selected Technician Panel matching wireframe */}
        <aside className="h-fit rounded-3xl border border-border bg-surface-solid/95 p-5 shadow-sm">
          <h2 className="text-base font-bold text-foreground">
            Book {selectedTech ? selectedTech.name : "Technician"}
          </h2>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
            {/* Date */}
            <div>
              <label
                htmlFor="booking-date"
                className="mb-1.5 block text-xs font-semibold text-muted"
              >
                Date
              </label>
              <input
                id="booking-date"
                type="date"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  setError(null);
                }}
                className="w-full rounded-2xl border border-border bg-background/80 px-4 py-2.5 text-sm text-foreground outline-none transition-all focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
              />
            </div>

            {/* Available Time Slot */}
            <div>
              <label
                htmlFor="booking-slot"
                className="mb-1.5 block text-xs font-semibold text-muted"
              >
                Available time slot
              </label>
              <div className="relative">
                <select
                  id="booking-slot"
                  value={slot}
                  disabled={!selectedTech}
                  onChange={(e) => {
                    setSlot(e.target.value);
                    setError(null);
                  }}
                  className="w-full appearance-none rounded-2xl border border-border bg-background/80 px-4 py-2.5 pr-10 text-sm text-foreground outline-none transition-all disabled:opacity-60 focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
                >
                  <option value="">Select Slot</option>
                  {(selectedTech?.availableSlots ?? []).map((s) => (
                    <option key={s} value={s}>
                      {s}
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

            {/* Note (optional) */}
            <div>
              <label
                htmlFor="booking-note"
                className="mb-1.5 block text-xs font-semibold text-muted"
              >
                Note (optional)
              </label>
              <textarea
                id="booking-note"
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Any extra context for the technician..."
                className="w-full resize-none rounded-2xl border border-border bg-background/80 px-4 py-2.5 text-sm text-foreground placeholder:text-muted/70 outline-none transition-all focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
              />
            </div>

            {/* Dashed Attachment pill matching wireframe */}
            <div className="rounded-2xl border-2 border-dashed border-primary/25 bg-surface-tint/45 px-3.5 py-2.5 text-center text-xs text-primary">
              <p className="font-semibold">
                {attachedDiagnosis
                  ? `Attached: ${attachedDiagnosis.categoryLabel.split("—").pop()?.trim()}, ${attachedDiagnosis.imageNames.length} ${attachedDiagnosis.imageNames.length === 1 ? "photo" : "photos"}, description`
                  : "Attached: crop, photos, description"}
              </p>
            </div>

            {/* Transparent Fee Breakdown matching wireframe */}
            <div className="space-y-1 rounded-2xl border border-border bg-background/70 p-3.5 text-xs">
              <div className="flex items-center justify-between font-bold text-foreground">
                <span>Total Fee:</span>
                <span>Rs {totalFee}</span>
              </div>
              <div className="flex items-center justify-between text-primary">
                <span>Advance 20% (accept pachi):</span>
                <span className="font-semibold">Rs {advanceAmount}</span>
              </div>
              <div className="flex items-center justify-between text-muted">
                <span>Final 80%:</span>
                <span className="font-semibold">Rs {finalAmount}</span>
              </div>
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
              disabled={!selectedTech || isSending}
              className="btn-agri btn-agri-primary flex w-full items-center justify-center gap-2 px-5 py-3.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-65"
            >
              <span>
                {isSending ? "Sending Request..." : "Send Booking Request"}
              </span>
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}
