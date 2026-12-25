"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { ChangeEvent, FormEvent, useEffect, useRef, useState } from "react";
import {
  ApiError,
  CropCatalogApiItem,
  fetchFarmerProfile,
  updateFarmerProfileApi,
} from "@/lib/api";
import {
  FARM_SIZE_UNITS,
  FarmSizeUnit,
  NEPAL_PROVINCES,
  NEPAL_PROVINCES_DISTRICTS,
} from "@/lib/farmer";

const NEPAL_PHONE_REGEX = /^\+977-?\d{10}$/;
const ALLOWED_MIME_TYPES = new Set(["image/png", "image/jpeg"]);
const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB

export function FarmerProfileForm() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("+977-");
  const [province, setProvince] = useState("");
  const [district, setDistrict] = useState("");
  const [crops, setCrops] = useState<string[]>([]);
  const [cropOptions, setCropOptions] = useState<CropCatalogApiItem[]>([]);
  const [farmSize, setFarmSize] = useState("");
  const [farmSizeUnit, setFarmSizeUnit] = useState<FarmSizeUnit>("Kattha");
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    let active = true;
    fetchFarmerProfile()
      .then(({ profile, cropOptions: opts }) => {
        if (!active) return;
        setFullName(profile.fullName);
        setPhone(profile.phone || "+977-");
        setProvince(profile.province);
        setDistrict(profile.district);
        setCrops(profile.crops);
        setCropOptions(opts);
        setFarmSize(profile.farmSize);
        if (FARM_SIZE_UNITS.includes(profile.farmSizeUnit as FarmSizeUnit)) {
          setFarmSizeUnit(profile.farmSizeUnit as FarmSizeUnit);
        }
        setPhotoDataUrl(profile.avatarUrl);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof ApiError
            ? err.message
            : "Failed to load profile from database."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const availableDistricts = province
    ? (NEPAL_PROVINCES_DISTRICTS[province] ?? [])
    : [];

  function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setError(null);

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setError("Profile photo must be a PNG or JPEG image.");
      event.target.value = "";
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setError("Profile photo must be smaller than 5 MB.");
      event.target.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setPhotoDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
    event.target.value = "";
  }

  function toggleCrop(code: string) {
    setError(null);
    setCrops((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code]
    );
  }

  function handleProvinceChange(nextProvince: string) {
    setProvince(nextProvince);
    setDistrict("");
    setError(null);
  }

  function handleCancel() {
    router.push("/dashboard/farmer");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setWarning(null);

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setError("Please enter your full name.");
      return;
    }
    const compactPhone = phone.replace(/\s+/g, "");
    if (!NEPAL_PHONE_REGEX.test(compactPhone)) {
      setError("Enter a valid Nepal phone number (+977-XXXXXXXXXX).");
      return;
    }
    if (!province) {
      setError("Please select your province.");
      return;
    }
    if (!district) {
      setError("Please select your district.");
      return;
    }
    if (farmSize.trim()) {
      const parsedSize = Number(farmSize);
      if (Number.isNaN(parsedSize) || parsedSize < 0) {
        setError("Farm size must be a valid non-negative number.");
        return;
      }
    }

    setIsSaving(true);
    try {
      const result = await updateFarmerProfileApi({
        fullName: trimmedName,
        phone: compactPhone,
        province,
        district,
        crops,
        farmSize: farmSize.trim(),
        farmSizeUnit,
        avatarUrl: photoDataUrl,
      });

      if (result.missingCropCodes.length > 0) {
        setWarning(
          `Saved profile, but these crops are not in the database catalog yet: ${result.missingCropCodes.join(", ")}.`
        );
        return;
      }
      router.push("/dashboard/farmer");
    } catch (err: unknown) {
      setError(
        err instanceof ApiError ? err.message : "Failed to save profile."
      );
    } finally {
      setIsSaving(false);
    }
  }

  const initials = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-48 animate-pulse rounded-2xl bg-surface-tint" />
        <div className="h-80 animate-pulse rounded-3xl bg-surface-tint" />
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          My Profile
        </h1>
        <p className="mt-1 text-sm text-muted">
          Keep your location and crops updated so AI guidance and technicians fit your farm.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        <div className="flex flex-wrap items-center gap-5">
          <div className="relative flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-gradient-to-br from-surface-tint to-[#cfe8cd] text-2xl font-bold text-primary shadow-md ring-2 ring-accent/25">
            {photoDataUrl ? (
              <Image
                src={photoDataUrl}
                alt="Farmer profile photo"
                fill
                unoptimized
                className="object-cover"
              />
            ) : initials ? (
              <span>{initials}</span>
            ) : (
              <span className="text-xs font-semibold uppercase tracking-wider text-primary/80">
                Photo
              </span>
            )}
          </div>

          <div className="flex flex-col gap-1.5">
            <input
              ref={fileInputRef}
              id="farmer-photo"
              type="file"
              accept="image/png,image/jpeg"
              onChange={handlePhotoChange}
              className="sr-only"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn-agri btn-agri-outline inline-flex items-center gap-2 border border-border bg-surface-solid px-5 py-2.5 text-sm font-semibold text-foreground hover:border-primary/40 hover:bg-surface-tint hover:text-primary"
            >
              <svg
                aria-hidden="true"
                className="h-4 w-4 text-primary"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
                <circle cx="12" cy="13" r="3" />
              </svg>
              <span>Change Photo</span>
            </button>
            <p className="text-[11px] text-muted">PNG or JPEG · Max 5 MB</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="farmer-full-name"
              className="mb-1.5 block text-xs font-semibold text-muted"
            >
              Full Name
            </label>
            <input
              id="farmer-full-name"
              type="text"
              autoComplete="name"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                setError(null);
              }}
              placeholder="Ram Bahadur Thapa"
              className="w-full rounded-2xl border border-border bg-surface-solid/95 px-4 py-3 text-sm text-foreground placeholder:text-muted/65 outline-none transition-all focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div>
            <label
              htmlFor="farmer-phone"
              className="mb-1.5 block text-xs font-semibold text-muted"
            >
              Phone
            </label>
            <input
              id="farmer-phone"
              type="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
                setError(null);
              }}
              placeholder="+977-XXXXXXXXXX"
              className="w-full rounded-2xl border border-border bg-surface-solid/95 px-4 py-3 text-sm text-foreground placeholder:text-muted/65 outline-none transition-all focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="farmer-province"
              className="mb-1.5 block text-xs font-semibold text-muted"
            >
              Province
            </label>
            <div className="relative">
              <select
                id="farmer-province"
                value={province}
                onChange={(e) => handleProvinceChange(e.target.value)}
                className="w-full appearance-none rounded-2xl border border-border bg-surface-solid/95 px-4 py-3 pr-10 text-sm text-foreground outline-none transition-all focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
              >
                <option value="">Select Province</option>
                {NEPAL_PROVINCES.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov}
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
              htmlFor="farmer-district"
              className="mb-1.5 block text-xs font-semibold text-muted"
            >
              District
            </label>
            <div className="relative">
              <select
                id="farmer-district"
                value={district}
                disabled={!province}
                onChange={(e) => {
                  setDistrict(e.target.value);
                  setError(null);
                }}
                className="w-full appearance-none rounded-2xl border border-border bg-surface-solid/95 px-4 py-3 pr-10 text-sm text-foreground outline-none transition-all disabled:cursor-not-allowed disabled:opacity-60 focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
              >
                <option value="">
                  {province ? "Select District" : "Select Province first"}
                </option>
                {availableDistricts.map((dist) => (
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

        <div>
          <span className="mb-2 block text-xs font-semibold text-muted">
            My Crops
          </span>
          {cropOptions.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border bg-background/70 px-4 py-3 text-xs text-muted">
              No crops in the database catalog yet. Crops added to Supabase will appear here.
            </p>
          ) : (
            <div className="flex flex-wrap gap-3">
              {cropOptions.map((crop) => {
                const selected = crops.includes(crop.code);
                return (
                  <button
                    key={crop.code}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleCrop(crop.code)}
                    className={`btn-agri inline-flex items-center gap-2 border px-6 py-2.5 text-sm font-semibold ${
                      selected
                        ? "btn-agri-primary border-transparent text-white"
                        : "btn-agri-outline border-border bg-surface-solid text-foreground hover:border-accent hover:bg-surface-tint hover:text-primary"
                    }`}
                  >
                    {selected && (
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
                    )}
                    <span>{crop.name}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="farmer-farm-size"
              className="mb-1.5 block text-xs font-semibold text-muted"
            >
              Farm Size (optional)
            </label>
            <input
              id="farmer-farm-size"
              type="number"
              min="0"
              step="any"
              value={farmSize}
              onChange={(e) => {
                setFarmSize(e.target.value);
                setError(null);
              }}
              placeholder="e.g. 5"
              className="w-full rounded-2xl border border-border bg-surface-solid/95 px-4 py-3 text-sm text-foreground placeholder:text-muted/65 outline-none transition-all focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div>
            <label
              htmlFor="farmer-farm-unit"
              className="mb-1.5 block text-xs font-semibold text-muted"
            >
              Unit
            </label>
            <div className="relative">
              <select
                id="farmer-farm-unit"
                value={farmSizeUnit}
                onChange={(e) =>
                  setFarmSizeUnit(e.target.value as FarmSizeUnit)
                }
                className="w-full appearance-none rounded-2xl border border-border bg-surface-solid/95 px-4 py-3 pr-10 text-sm text-foreground outline-none transition-all focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
              >
                {FARM_SIZE_UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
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

        {error && (
          <p
            role="alert"
            className="animate-pop-in rounded-2xl border border-red-200 bg-red-50/95 px-4 py-2.5 text-xs font-medium text-red-700"
          >
            {error}
          </p>
        )}

        {warning && (
          <p
            role="status"
            className="animate-pop-in rounded-2xl border border-amber-200 bg-amber-50/95 px-4 py-2.5 text-xs font-medium text-amber-800"
          >
            {warning}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={isSaving}
            className="btn-agri btn-agri-primary flex-1 px-8 py-3.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-75 sm:flex-none sm:min-w-[220px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            {isSaving ? "Saving..." : "Save Profile"}
          </button>

          <button
            type="button"
            onClick={handleCancel}
            className="btn-agri btn-agri-outline border border-border bg-surface-solid px-8 py-3.5 text-sm font-semibold text-foreground hover:border-primary/40 hover:bg-surface-tint hover:text-primary"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
