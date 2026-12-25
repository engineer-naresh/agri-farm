"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  ApiError,
  ApprovedTechnicianApiItem,
  createBookingApi,
  fetchApprovedTechnicians,
} from "@/lib/api";

export function BookTechnicianView() {
  const router = useRouter();
  const [technicians, setTechnicians] = useState<ApprovedTechnicianApiItem[]>(
    []
  );
  const [loading, setLoading] = useState(true);
  const [specializationFilter, setSpecializationFilter] = useState("ALL");
  const [districtFilter, setDistrictFilter] = useState("ALL");
  const [selectedTechId, setSelectedTechId] = useState<string>("");
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  useEffect(() => {
    let active = true;
    fetchApprovedTechnicians()
      .then((res) => {
        if (!active) return;
        setTechnicians(res.technicians);
        if (res.technicians[0]) {
          setSelectedTechId(res.technicians[0].id);
        }
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof ApiError
            ? err.message
            : "Failed to load approved technicians."
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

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

  const totalFee = selectedTech?.consultationFee ?? 0;
  const advanceAmount = Math.round(totalFee * 0.2);
  const finalAmount = totalFee - advanceAmount;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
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

    setIsSending(true);
    try {
      await createBookingApi({
        technicianId: selectedTech.id,
        scheduledDate: date,
        scheduledSlot: slot,
        farmerNote: note.trim() || undefined,
      });
      router.push("/dashboard/farmer/bookings");
    } catch (err) {
      setIsSending(false);
      setError(
        err instanceof ApiError
          ? err.message
          : "Please log in as a Farmer to send a booking request."
      );
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          Book Technician
        </h1>
        <p className="mt-1 text-sm text-muted">
          Live approved technicians from Supabase. You only pay the 20% advance after they accept.
        </p>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor="filter-specialization"
            className="mb-1.5 block text-xs font-semibold text-muted"
          >
            Specialization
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
            <option value="ALL">All</option>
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
            District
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
            <option value="ALL">All</option>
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
            {filteredTechnicians.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-border bg-surface-solid/80 p-8 text-center text-sm text-muted">
                No approved technicians found in Supabase.
                <div className="mt-3">
                  <Link href="/dashboard/admin/verification" className="font-semibold text-primary underline">
                    Approve technicians in Admin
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
                          ✓ Verified
                        </span>
                      </div>
                      <p className="text-xs font-medium text-primary">
                        {tech.specialization}
                      </p>
                      <p className="text-xs text-muted">
                        {tech.experienceYears} yrs · {tech.district || "Nepal"}
                      </p>
                      <p className="pt-1 text-xs font-semibold text-foreground">
                        Rating{" "}
                        <span className="text-harvest">
                          {tech.reviewCount > 0 ? `★ ${tech.rating.toFixed(1)}` : "New"}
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

          <aside className="h-fit rounded-3xl border border-border bg-surface-solid/95 p-5 shadow-sm">
            <h2 className="text-base font-bold text-foreground">
              Book {selectedTech ? selectedTech.name : "Technician"}
            </h2>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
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
                  className="w-full rounded-2xl border border-border bg-background/80 px-4 py-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label
                  htmlFor="booking-slot"
                  className="mb-1.5 block text-xs font-semibold text-muted"
                >
                  Available time slot
                </label>
                <select
                  id="booking-slot"
                  value={slot}
                  disabled={!selectedTech}
                  onChange={(e) => {
                    setSlot(e.target.value);
                    setError(null);
                  }}
                  className="w-full rounded-2xl border border-border bg-background/80 px-4 py-2.5 text-sm text-foreground outline-none disabled:opacity-60 focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  <option value="">Select Slot</option>
                  {(selectedTech?.availableSlots ?? []).map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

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
                  placeholder="Describe your crop problem for the technician..."
                  className="w-full resize-none rounded-2xl border border-border bg-background/80 px-4 py-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>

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
                <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={!selectedTech || isSending}
                className="btn-agri btn-agri-primary flex w-full items-center justify-center px-5 py-3.5 text-sm font-semibold text-white disabled:opacity-65"
              >
                {isSending ? "Sending Request..." : "Send Booking Request"}
              </button>
            </form>
          </aside>
        </div>
      )}
    </div>
  );
}
