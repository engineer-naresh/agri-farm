"use client";

import { FormEvent, useEffect, useState } from "react";
import {
  ApiError,
  PaymentProviderType,
  TechnicianSlotApiItem,
  fetchTechnicianAvailability,
  fetchTechnicianProfile,
  getTechnicianPayoutQrUrl,
  saveTechnicianAvailabilityApi,
  updateTechnicianProfileApi,
} from "@/lib/api";
import { PayoutAccountFields } from "@/components/PayoutAccountFields";
import {
  NEPAL_PROVINCES,
  NEPAL_PROVINCES_DISTRICTS,
} from "@/lib/farmer";
import { WEEKDAYS, Weekday, createSlotId } from "@/lib/technician";

export function TechnicianProfileAvailabilityView() {
  const [fullName, setFullName] = useState("");
  const [specialization, setSpecialization] = useState("");
  const [experienceYears, setExperienceYears] = useState("0");
  const [consultationFee, setConsultationFee] = useState("500");
  const [province, setProvince] = useState("");
  const [district, setDistrict] = useState("");
  const [availabilityStatus, setAvailabilityStatus] = useState<
    "AVAILABLE" | "UNAVAILABLE"
  >("AVAILABLE");
  const [payoutMethod, setPayoutMethod] = useState<PaymentProviderType | "">("");
  const [payoutAccountName, setPayoutAccountName] = useState("");
  const [payoutAccountNumber, setPayoutAccountNumber] = useState("");
  const [payoutBankName, setPayoutBankName] = useState("");
  const [hasExistingPayoutQr, setHasExistingPayoutQr] = useState(false);
  const [pendingPayoutQr, setPendingPayoutQr] = useState<{
    name: string;
    dataUrl: string;
  } | null>(null);
  const [removePayoutQr, setRemovePayoutQr] = useState(false);

  const [slots, setSlots] = useState<TechnicianSlotApiItem[]>([]);
  const [newDay, setNewDay] = useState<Weekday>("Tuesday");
  const [newStart, setNewStart] = useState("09:00");
  const [newEnd, setNewEnd] = useState("15:00");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([fetchTechnicianProfile(), fetchTechnicianAvailability()])
      .then(([profileRes, availRes]) => {
        if (!active) return;
        const p = profileRes.profile;
        setFullName(p.fullName);
        setSpecialization(p.specialization);
        setExperienceYears(String(p.experienceYears));
        setConsultationFee(p.consultationFee > 0 ? String(p.consultationFee) : "500");
        setProvince(p.province);
        setDistrict(p.district);
        setAvailabilityStatus(p.availabilityStatus);
        setPayoutMethod(p.payoutMethod);
        setPayoutAccountName(p.payoutAccountName);
        setPayoutAccountNumber(p.payoutAccountNumber);
        setPayoutBankName(p.payoutBankName);
        setHasExistingPayoutQr(p.hasPayoutQr);
        setSlots(availRes.slots);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof ApiError
            ? err.message
            : "Failed to load technician profile."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const districts = province ? (NEPAL_PROVINCES_DISTRICTS[province] ?? []) : [];

  function handleAddSlot() {
    setError(null);
    setSavedMessage(null);
    if (!newStart || !newEnd || newStart >= newEnd) {
      setError("End time must be after start time.");
      return;
    }
    setSlots((prev) => [
      ...prev,
      {
        id: createSlotId(),
        dayOfWeek: newDay,
        startTime: newStart,
        endTime: newEnd,
      },
    ]);
  }

  function handleRemoveSlot(id: string) {
    setSlots((prev) => prev.filter((s) => s.id !== id));
    setSavedMessage(null);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSavedMessage(null);

    if (!fullName.trim()) {
      setError("Please enter your full name.");
      return;
    }
    if (!specialization.trim()) {
      setError("Please enter your specialization.");
      return;
    }
    const fee = Number(consultationFee);
    if (!consultationFee.trim() || Number.isNaN(fee) || fee <= 0) {
      setError("Consultation fee must be a positive amount in Rs.");
      return;
    }
    const exp = Number(experienceYears || "0");
    if (!Number.isInteger(exp) || exp < 0) {
      setError("Experience years must be a whole number 0 or greater.");
      return;
    }

    if (!payoutMethod || !payoutAccountName.trim() || !payoutAccountNumber.trim()) {
      setError(
        "Payout method, account holder name, and account number/ID are required."
      );
      return;
    }
    if (payoutMethod === "BANK_TRANSFER" && !payoutBankName.trim()) {
      setError("Bank name is required for bank transfer payouts.");
      return;
    }

    setSaving(true);
    try {
      await updateTechnicianProfileApi({
        fullName: fullName.trim(),
        specialization: specialization.trim(),
        experienceYears: exp,
        consultationFee: fee,
        province,
        district,
        availabilityStatus,
        payoutMethod,
        payoutAccountName: payoutAccountName.trim(),
        payoutAccountNumber: payoutAccountNumber.trim(),
        payoutBankName: payoutBankName.trim() || undefined,
        ...(pendingPayoutQr ? { payoutQr: pendingPayoutQr } : {}),
        ...(removePayoutQr && !pendingPayoutQr ? { removePayoutQr: true } : {}),
      });
      if (pendingPayoutQr) {
        setHasExistingPayoutQr(true);
        setPendingPayoutQr(null);
        setRemovePayoutQr(false);
      } else if (removePayoutQr) {
        setHasExistingPayoutQr(false);
        setRemovePayoutQr(false);
      }
      await saveTechnicianAvailabilityApi(
        slots.map((s) => ({
          dayOfWeek: s.dayOfWeek,
          startTime: s.startTime,
          endTime: s.endTime,
        }))
      );
      setSavedMessage(
        "Profile and weekly availability saved to database. Future bookings will snapshot your updated fee."
      );
    } catch (err: unknown) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to save profile and availability."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-12 w-60 animate-pulse rounded-2xl bg-surface-tint" />
        <div className="h-64 animate-pulse rounded-3xl bg-surface-tint" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Profile &amp; Availability
          </h1>
          <p className="mt-1 text-sm text-muted">
            Manage your fee, specialization, location, and weekly consultation hours.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setAvailabilityStatus((prev) =>
              prev === "AVAILABLE" ? "UNAVAILABLE" : "AVAILABLE"
            )
          }
          aria-pressed={availabilityStatus === "AVAILABLE"}
          className={`btn-agri inline-flex items-center gap-2 border px-5 py-2 text-xs font-bold ${
            availabilityStatus === "AVAILABLE"
              ? "border-emerald-300 bg-emerald-50 text-emerald-800"
              : "border-border bg-background text-muted"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              availabilityStatus === "AVAILABLE" ? "bg-accent" : "bg-muted"
            }`}
          />
          {availabilityStatus === "AVAILABLE" ? "Available" : "Unavailable"}
        </button>
      </div>

      <form onSubmit={handleSave} className="space-y-6" noValidate>
        <section className="rounded-3xl border border-border bg-surface-solid/95 p-5 shadow-xs sm:p-6">
          <h2 className="mb-4 text-base font-bold text-foreground">
            Professional Details
          </h2>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="tp-name"
                className="mb-1.5 block text-xs font-semibold text-muted"
              >
                Full Name
              </label>
              <input
                id="tp-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Dr. Ramesh Adhikari"
                className="w-full rounded-2xl border border-border bg-background/80 px-4 py-3 text-sm text-foreground outline-none focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div>
              <label
                htmlFor="tp-spec"
                className="mb-1.5 block text-xs font-semibold text-muted"
              >
                Specialization
              </label>
              <input
                id="tp-spec"
                type="text"
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                placeholder="Rice & Grain Crops"
                className="w-full rounded-2xl border border-border bg-background/80 px-4 py-3 text-sm text-foreground outline-none focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div>
              <label
                htmlFor="tp-exp"
                className="mb-1.5 block text-xs font-semibold text-muted"
              >
                Experience (years)
              </label>
              <input
                id="tp-exp"
                type="number"
                min="0"
                step="1"
                value={experienceYears}
                onChange={(e) => setExperienceYears(e.target.value)}
                placeholder="5"
                className="w-full rounded-2xl border border-border bg-background/80 px-4 py-3 text-sm text-foreground outline-none focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div>
              <label
                htmlFor="tp-fee"
                className="mb-1.5 block text-xs font-semibold text-muted"
              >
                Consultation Fee (Rs)
              </label>
              <input
                id="tp-fee"
                type="number"
                min="1"
                value={consultationFee}
                onChange={(e) => setConsultationFee(e.target.value)}
                placeholder="500"
                className="w-full rounded-2xl border border-border bg-background/80 px-4 py-3 text-sm text-foreground outline-none focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div>
              <label
                htmlFor="tp-province"
                className="mb-1.5 block text-xs font-semibold text-muted"
              >
                Province
              </label>
              <select
                id="tp-province"
                value={province}
                onChange={(e) => {
                  setProvince(e.target.value);
                  setDistrict("");
                }}
                className="w-full rounded-2xl border border-border bg-background/80 px-4 py-3 text-sm text-foreground outline-none focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
              >
                <option value="">Select Province</option>
                {NEPAL_PROVINCES.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="tp-district"
                className="mb-1.5 block text-xs font-semibold text-muted"
              >
                District
              </label>
              <select
                id="tp-district"
                value={district}
                disabled={!province}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full rounded-2xl border border-border bg-background/80 px-4 py-3 text-sm text-foreground outline-none disabled:opacity-60 focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
              >
                <option value="">Select District</option>
                {districts.map((dist) => (
                  <option key={dist} value={dist}>
                    {dist}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        <PayoutAccountFields
          idPrefix="profile-payout"
          payoutMethod={payoutMethod}
          onMethodChange={(v) => {
            setPayoutMethod(v);
            setError(null);
          }}
          accountName={payoutAccountName}
          onAccountNameChange={(v) => {
            setPayoutAccountName(v);
            setError(null);
          }}
          accountNumber={payoutAccountNumber}
          onAccountNumberChange={(v) => {
            setPayoutAccountNumber(v);
            setError(null);
          }}
          bankName={payoutBankName}
          onBankNameChange={(v) => {
            setPayoutBankName(v);
            setError(null);
          }}
          existingQrUrl={getTechnicianPayoutQrUrl()}
          hasExistingQr={hasExistingPayoutQr && !removePayoutQr}
          pendingQr={pendingPayoutQr}
          onPendingQrChange={(val) => {
            setPendingPayoutQr(val);
            if (val) setRemovePayoutQr(false);
          }}
          onRemoveQr={() => setRemovePayoutQr(true)}
          onError={setError}
        />

        <section className="rounded-3xl border border-border bg-surface-solid/95 p-5 shadow-xs sm:p-6">
          <h2 className="mb-4 text-base font-bold text-foreground">
            Weekly Availability
          </h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_130px_130px_auto] sm:items-end">
            <div>
              <label
                htmlFor="slot-day"
                className="mb-1 block text-xs font-semibold text-muted"
              >
                Day
              </label>
              <select
                id="slot-day"
                value={newDay}
                onChange={(e) => setNewDay(e.target.value as Weekday)}
                className="w-full rounded-2xl border border-border bg-background/80 px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                {WEEKDAYS.map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="slot-start"
                className="mb-1 block text-xs font-semibold text-muted"
              >
                Start
              </label>
              <input
                id="slot-start"
                type="time"
                value={newStart}
                onChange={(e) => setNewStart(e.target.value)}
                className="w-full rounded-2xl border border-border bg-background/80 px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div>
              <label
                htmlFor="slot-end"
                className="mb-1 block text-xs font-semibold text-muted"
              >
                End
              </label>
              <input
                id="slot-end"
                type="time"
                value={newEnd}
                onChange={(e) => setNewEnd(e.target.value)}
                className="w-full rounded-2xl border border-border bg-background/80 px-3.5 py-2.5 text-sm text-foreground outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <button
              type="button"
              onClick={handleAddSlot}
              className="btn-agri btn-agri-outline border border-primary/35 bg-surface-tint px-5 py-2.5 text-xs font-semibold text-primary hover:bg-surface-tint/80"
            >
              + Add Slot
            </button>
          </div>

          {slots.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-border bg-background/70 px-4 py-4 text-center text-xs text-muted">
              No weekly slots added yet.
            </p>
          ) : (
            <ul className="mt-5 space-y-2.5">
              {slots.map((slot) => (
                <li
                  key={slot.id}
                  className="flex items-center justify-between rounded-2xl border border-border bg-background/70 px-4 py-3 text-sm"
                >
                  <span className="font-semibold text-foreground">
                    {slot.dayOfWeek}{" "}
                    <span className="ml-2 font-mono text-xs font-normal text-muted">
                      {slot.startTime} – {slot.endTime}
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRemoveSlot(slot.id)}
                    className="btn-agri px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {error && (
          <p
            role="alert"
            className="animate-pop-in rounded-2xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700"
          >
            {error}
          </p>
        )}

        {savedMessage && (
          <p
            role="status"
            className="animate-pop-in rounded-2xl border border-accent/35 bg-surface-tint px-4 py-2.5 text-xs font-medium text-primary"
          >
            {savedMessage}
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          className="btn-agri btn-agri-primary px-8 py-3.5 text-sm font-semibold text-white disabled:opacity-70"
        >
          {saving ? "Saving..." : "Save Profile & Availability"}
        </button>
      </form>
    </div>
  );
}
