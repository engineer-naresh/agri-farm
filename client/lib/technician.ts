export const TECHNICIAN_PROFILE_KEY = "agrifarm_technician_profile";

export type TechnicianVerificationStatus =
  | "NOT_SUBMITTED"
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "SUSPENDED";

export interface TechnicianDocumentItem {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
  hasFile?: boolean;
  dataUrl?: string;
}

/**
 * Technician profile & KYC submission record.
 * Intentionally omits any `bio` field per V1 OpenSpec.
 */
export interface TechnicianProfileData {
  fullName: string;
  specialization: string;
  experienceYears: string;
  consultationFee: string;
  province: string;
  district: string;
  documents: TechnicianDocumentItem[];
  verificationStatus: TechnicianVerificationStatus;
  submittedAt: string | null;
  reviewNote: string | null;
}

export function readTechnicianProfile(): TechnicianProfileData | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(TECHNICIAN_PROFILE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as TechnicianProfileData;
  } catch {
    return null;
  }
}

export function saveTechnicianProfile(profile: TechnicianProfileData): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TECHNICIAN_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors
  }
}

export function createDocumentId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `doc_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `doc_${Date.now()}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const TECH_REQUESTS_KEY = "agrifarm_technician_requests";

export type TechRequestStatus =
  | "PENDING_TECHNICIAN"
  | "ACCEPTED_AWAITING_ADVANCE"
  | "CONFIRMED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "REJECTED";

export interface TechBookingRequest {
  id: string;
  farmerName: string;
  farmerDistrict: string;
  crop: string;
  description: string;
  aiSummary: string;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  photoCount: number;
  scheduledDate: string;
  scheduledSlot: string;
  totalFee: number;
  advanceAmount: number;
  finalAmount: number;
  status: TechRequestStatus;
  advancePaid: boolean;
  finalRequested: boolean;
  finalPaid: boolean;
  outcomeNote: string;
  rating?: number;
  reviewComment?: string;
}

export const DEFAULT_TECH_REQUESTS: TechBookingRequest[] = [
  {
    id: "req_101",
    farmerName: "Ram Bahadur Thapa",
    farmerDistrict: "Chitwan",
    crop: "Dhan (Rice)",
    description:
      "Yellow streaks spreading from leaf tips across the eastern corner of the paddy field over the last 3 days.",
    aiSummary:
      "Possible bacterial leaf blight or nitrogen stress. Recommended verified technician review due to spreading symptoms.",
    severity: "HIGH",
    photoCount: 3,
    scheduledDate: "2026-12-24",
    scheduledSlot: "09:00 AM - 09:30 AM",
    totalFee: 500,
    advanceAmount: 100,
    finalAmount: 400,
    status: "PENDING_TECHNICIAN",
    advancePaid: false,
    finalRequested: false,
    finalPaid: false,
    outcomeNote: "",
  },
  {
    id: "req_102",
    farmerName: "Sita Gurung",
    farmerDistrict: "Kaski",
    crop: "Gehu (Wheat)",
    description:
      "Orange-brown powder spots visible on upper wheat leaves after morning dew.",
    aiSummary:
      "Likely early rust infection. Safe cultural guidance provided; confirm severity before any treatment.",
    severity: "MEDIUM",
    photoCount: 2,
    scheduledDate: "2026-12-24",
    scheduledSlot: "11:00 AM - 11:30 AM",
    totalFee: 450,
    advanceAmount: 90,
    finalAmount: 360,
    status: "CONFIRMED",
    advancePaid: true,
    finalRequested: false,
    finalPaid: false,
    outcomeNote: "",
  },
  {
    id: "req_103",
    farmerName: "Bikash Yadav",
    farmerDistrict: "Rupandehi",
    crop: "Makai (Maize)",
    description:
      "Small holes and chewing marks in young maize whorls noticed this morning.",
    aiSummary:
      "Consistent with early stem borer or armyworm activity.",
    severity: "MEDIUM",
    photoCount: 2,
    scheduledDate: "2026-12-19",
    scheduledSlot: "03:00 PM - 03:30 PM",
    totalFee: 500,
    advanceAmount: 100,
    finalAmount: 400,
    status: "COMPLETED",
    advancePaid: true,
    finalRequested: true,
    finalPaid: true,
    outcomeNote:
      "Verified early pest activity; advised field scouting and safe targeted management plan.",
    rating: 5,
    reviewComment:
      "Very clear explanation and quick response in chat. Saved my maize crop!",
  },
  {
    id: "req_104",
    farmerName: "Hari Maya Rai",
    farmerDistrict: "Ilam",
    crop: "Vegetables",
    description: "Leaf curling on tomato seedlings in polyhouse.",
    aiSummary: "Possible whitefly pressure or heat stress inside polyhouse.",
    severity: "LOW",
    photoCount: 1,
    scheduledDate: "2026-12-17",
    scheduledSlot: "04:00 PM - 04:30 PM",
    totalFee: 400,
    advanceAmount: 80,
    finalAmount: 320,
    status: "COMPLETED",
    advancePaid: true,
    finalRequested: true,
    finalPaid: true,
    outcomeNote: "Improved ventilation and sticky traps resolved early symptoms.",
    rating: 4,
    reviewComment: "Practical and polite advice. Thank you!",
  },
];

export function readTechRequests(): TechBookingRequest[] {
  if (typeof window === "undefined") return DEFAULT_TECH_REQUESTS;
  try {
    const raw = window.localStorage.getItem(TECH_REQUESTS_KEY);
    if (!raw) return DEFAULT_TECH_REQUESTS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0
      ? (parsed as TechBookingRequest[])
      : DEFAULT_TECH_REQUESTS;
  } catch {
    return DEFAULT_TECH_REQUESTS;
  }
}

export function saveTechRequests(records: TechBookingRequest[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TECH_REQUESTS_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}

export function updateTechRequest(
  id: string,
  patch: Partial<TechBookingRequest>
): TechBookingRequest | null {
  const existing = readTechRequests();
  let updated: TechBookingRequest | null = null;
  const next = existing.map((item) => {
    if (item.id === id) {
      updated = { ...item, ...patch };
      return updated;
    }
    return item;
  });
  if (updated) {
    saveTechRequests(next);
  }
  return updated;
}

export const TECH_AVAILABILITY_KEY = "agrifarm_technician_availability";

export type Weekday =
  | "Sunday"
  | "Monday"
  | "Tuesday"
  | "Wednesday"
  | "Thursday"
  | "Friday"
  | "Saturday";

export const WEEKDAYS: Weekday[] = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export interface TechAvailabilitySlot {
  id: string;
  dayOfWeek: Weekday;
  startTime: string;
  endTime: string;
}

export const DEFAULT_TECH_AVAILABILITY: TechAvailabilitySlot[] = [
  { id: "slot_sun", dayOfWeek: "Sunday", startTime: "09:00", endTime: "16:00" },
  { id: "slot_mon", dayOfWeek: "Monday", startTime: "09:00", endTime: "16:00" },
  { id: "slot_wed", dayOfWeek: "Wednesday", startTime: "10:00", endTime: "17:00" },
];

export function readTechAvailability(): TechAvailabilitySlot[] {
  if (typeof window === "undefined") return DEFAULT_TECH_AVAILABILITY;
  try {
    const raw = window.localStorage.getItem(TECH_AVAILABILITY_KEY);
    if (!raw) return DEFAULT_TECH_AVAILABILITY;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? (parsed as TechAvailabilitySlot[])
      : DEFAULT_TECH_AVAILABILITY;
  } catch {
    return DEFAULT_TECH_AVAILABILITY;
  }
}

export function saveTechAvailability(slots: TechAvailabilitySlot[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TECH_AVAILABILITY_KEY, JSON.stringify(slots));
  } catch {
    // Ignore storage quota errors
  }
}

export function createSlotId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `slot_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `slot_${Date.now()}`;
}
