export const FARMER_PROFILE_KEY = "agrifarm_farmer_profile";

export type CropCode = "DHAN" | "MAKAI" | "GEHU";

export type FarmSizeUnit = "Kattha" | "Bigha" | "Ropani" | "Aana" | "Hectare";

export interface FarmerProfileData {
  fullName: string;
  phone: string;
  province: string;
  district: string;
  crops: CropCode[];
  farmSize: string;
  farmSizeUnit: FarmSizeUnit;
  photoDataUrl: string | null;
  updatedAt: string;
}

export const CROP_OPTIONS: Array<{ code: CropCode; label: string; nepali: string }> = [
  { code: "DHAN", label: "Dhan", nepali: "Rice" },
  { code: "MAKAI", label: "Makai", nepali: "Maize" },
  { code: "GEHU", label: "Gehu", nepali: "Wheat" },
];

export const FARM_SIZE_UNITS: FarmSizeUnit[] = [
  "Kattha",
  "Bigha",
  "Ropani",
  "Aana",
  "Hectare",
];

export const NEPAL_PROVINCES_DISTRICTS: Record<string, string[]> = {
  "Koshi Province": [
    "Bhojpur",
    "Dhankuta",
    "Ilam",
    "Jhapa",
    "Khotang",
    "Morang",
    "Okhaldhunga",
    "Panchthar",
    "Sankhuwasabha",
    "Solukhumbu",
    "Sunsari",
    "Taplejung",
    "Terhathum",
    "Udayapur",
  ],
  "Madhesh Province": [
    "Bara",
    "Dhanusha",
    "Mahottari",
    "Parsa",
    "Rautahat",
    "Saptari",
    "Sarlahi",
    "Siraha",
  ],
  "Bagmati Province": [
    "Bhaktapur",
    "Chitwan",
    "Dhading",
    "Dolakha",
    "Kathmandu",
    "Kavrepalanchok",
    "Lalitpur",
    "Makwanpur",
    "Nuwakot",
    "Ramechhap",
    "Rasuwa",
    "Sindhuli",
    "Sindhupalchok",
  ],
  "Gandaki Province": [
    "Baglung",
    "Gorkha",
    "Kaski",
    "Lamjung",
    "Manang",
    "Mustang",
    "Myagdi",
    "Nawalpur",
    "Parbat",
    "Syangja",
    "Tanahun",
  ],
  "Lumbini Province": [
    "Arghakhanchi",
    "Banke",
    "Bardiya",
    "Dang",
    "Gulmi",
    "Kapilvastu",
    "Nawalparasi West",
    "Palpa",
    "Pyuthan",
    "Rolpa",
    "Rukum East",
    "Rupandehi",
  ],
  "Karnali Province": [
    "Dailekh",
    "Dolpa",
    "Humla",
    "Jajarkot",
    "Jumla",
    "Kalikot",
    "Mugu",
    "Rukum West",
    "Salyan",
    "Surkhet",
  ],
  "Sudurpashchim Province": [
    "Achham",
    "Baitadi",
    "Bajhang",
    "Bajura",
    "Dadeldhura",
    "Darchula",
    "Doti",
    "Kailali",
    "Kanchanpur",
  ],
};

export const NEPAL_PROVINCES = Object.keys(NEPAL_PROVINCES_DISTRICTS);

export function saveFarmerProfile(profile: FarmerProfileData): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FARMER_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota / privacy-mode errors gracefully
  }
}

export function readFarmerProfile(): FarmerProfileData | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(FARMER_PROFILE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as FarmerProfileData;
  } catch {
    return null;
  }
}

export const DIAGNOSES_KEY = "agrifarm_farmer_diagnoses";
export const BOOKINGS_KEY = "agrifarm_farmer_bookings";

export type DiagnosisSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface DiagnosisRecord {
  id: string;
  subjectType: "CROP" | "ANIMAL";
  categoryValue: string;
  categoryLabel: string;
  description: string;
  imageNames: string[];
  imagePreviews: string[];
  severity: DiagnosisSeverity;
  recommendTechnician: boolean;
  answerText: string;
  status: "AI_COMPLETED" | "TECHNICIAN_RECOMMENDED" | "APPROVED" | "BOOKED";
  approvedAt: string | null;
  createdAt: string;
}

export interface FarmerBookingSummary {
  id: string;
  status:
    | "PENDING_TECHNICIAN"
    | "ACCEPTED_AWAITING_ADVANCE"
    | "CONFIRMED"
    | "IN_PROGRESS"
    | "COMPLETED"
    | "REJECTED"
    | "EXPIRED"
    | "CANCELLED";
  advancePaid?: boolean;
  finalPaid?: boolean;
}

export interface ApprovedTechnician {
  id: string;
  name: string;
  initials: string;
  avatarClass: string;
  specialization: string;
  experienceYears: number;
  district: string;
  province: string;
  rating: number;
  reviewCount: number;
  consultationFee: number; // NPR
  availableSlots: string[];
}

export interface BookingRecord {
  id: string;
  diagnosisId: string | null;
  cropLabel: string;
  description: string;
  imageCount: number;
  technicianId: string;
  technicianName: string;
  technicianSpecialization: string;
  technicianDistrict: string;
  scheduledDate: string;
  scheduledSlot: string;
  farmerNote: string;
  consultationFeeSnapshot: number;
  advanceAmount: number; // 20%
  finalAmount: number; // 80%
  status:
    | "PENDING_TECHNICIAN"
    | "ACCEPTED_AWAITING_ADVANCE"
    | "CONFIRMED"
    | "IN_PROGRESS"
    | "COMPLETED"
    | "REJECTED"
    | "EXPIRED"
    | "CANCELLED";
  advancePaid: boolean;
  finalPaid: boolean;
  reviewed: boolean;
  resolutionOutcome: string | null;
  createdAt: string;
}

/**
 * Sample KYC-approved technicians for UI preview until
 * GET /api/v1/technicians returns database records.
 * Note: Intentionally omits any `bio` field per V1 OpenSpec.
 */
export const APPROVED_TECHNICIANS: ApprovedTechnician[] = [
  {
    id: "tech_1",
    name: "Dr. Ramesh Adhikari",
    initials: "RA",
    avatarClass: "bg-gradient-to-br from-[#2a7d4a] to-[#16442a] text-[#eef7ed]",
    specialization: "Rice & Grain Crops",
    experienceYears: 9,
    district: "Chitwan",
    province: "Bagmati Province",
    rating: 4.9,
    reviewCount: 42,
    consultationFee: 500,
    availableSlots: ["09:00 AM - 09:30 AM", "11:00 AM - 11:30 AM", "03:00 PM - 03:30 PM"],
  },
  {
    id: "tech_2",
    name: "Anita Sharma",
    initials: "AS",
    avatarClass: "bg-gradient-to-br from-[#4d8f58] to-[#285936] text-[#f4f9f1]",
    specialization: "Vegetables & Horticulture",
    experienceYears: 6,
    district: "Kaski",
    province: "Gandaki Province",
    rating: 4.8,
    reviewCount: 29,
    consultationFee: 400,
    availableSlots: ["10:00 AM - 10:30 AM", "01:30 PM - 02:00 PM", "04:30 PM - 05:00 PM"],
  },
  {
    id: "tech_3",
    name: "Suresh Chaudhary",
    initials: "SC",
    avatarClass: "bg-gradient-to-br from-[#c98e2c] to-[#875815] text-[#fdfaf2]",
    specialization: "Livestock & Poultry",
    experienceYears: 11,
    district: "Rupandehi",
    province: "Lumbini Province",
    rating: 4.7,
    reviewCount: 51,
    consultationFee: 600,
    availableSlots: ["08:30 AM - 09:00 AM", "12:00 PM - 12:30 PM", "05:00 PM - 05:30 PM"],
  },
  {
    id: "tech_4",
    name: "Prakash Tamang",
    initials: "PT",
    avatarClass: "bg-gradient-to-br from-[#37756a] to-[#1a473f] text-[#eefaf7]",
    specialization: "Soil & Pest Control",
    experienceYears: 7,
    district: "Jhapa",
    province: "Koshi Province",
    rating: 4.6,
    reviewCount: 18,
    consultationFee: 450,
    availableSlots: ["09:30 AM - 10:00 AM", "02:00 PM - 02:30 PM", "04:00 PM - 04:30 PM"],
  },
];

export function readBookings(): BookingRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(BOOKINGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BookingRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveBookings(records: BookingRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(BOOKINGS_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}

export function addBooking(record: BookingRecord): void {
  const existing = readBookings();
  saveBookings([record, ...existing]);
}

export function createBookingId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `bk_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `bk_${Date.now()}`;
}

export function updateBooking(
  id: string,
  patch: Partial<BookingRecord>
): BookingRecord | null {
  const existing = readBookings();
  let updated: BookingRecord | null = null;
  const next = existing.map((item) => {
    if (item.id === id) {
      updated = { ...item, ...patch };
      return updated;
    }
    return item;
  });
  if (updated) {
    saveBookings(next);
  }
  return updated;
}

export const CHAT_MESSAGES_KEY = "agrifarm_farmer_chat_messages";

export interface ChatMessageRecord {
  id: string;
  bookingId: string;
  senderRole: "FARMER" | "TECHNICIAN";
  messageType: "TEXT" | "IMAGE";
  content: string;
  imageDataUrl?: string;
  imageName?: string;
  createdAt: string;
}

export function readAllChatMessages(): ChatMessageRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CHAT_MESSAGES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ChatMessageRecord[]) : [];
  } catch {
    return [];
  }
}

export function appendChatMessage(message: ChatMessageRecord): void {
  if (typeof window === "undefined") return;
  try {
    const existing = readAllChatMessages();
    window.localStorage.setItem(
      CHAT_MESSAGES_KEY,
      JSON.stringify([...existing, message])
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function createChatMessageId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `msg_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `msg_${Date.now()}`;
}

export const DIAGNOSIS_CATEGORY_GROUPS = [
  {
    label: "Crops",
    options: [
      { value: "crop:DHAN", label: "Dhan (Rice)", subjectType: "CROP" as const },
      { value: "crop:MAKAI", label: "Makai (Maize)", subjectType: "CROP" as const },
      { value: "crop:GEHU", label: "Gehu (Wheat)", subjectType: "CROP" as const },
      { value: "crop:VEGETABLES", label: "Vegetables", subjectType: "CROP" as const },
      { value: "crop:OTHER", label: "Other Crop", subjectType: "CROP" as const },
    ],
  },
  {
    label: "Animals",
    options: [
      { value: "animal:COW", label: "Cow", subjectType: "ANIMAL" as const },
      { value: "animal:BUFFALO", label: "Buffalo", subjectType: "ANIMAL" as const },
      { value: "animal:GOAT", label: "Goat", subjectType: "ANIMAL" as const },
      { value: "animal:POULTRY", label: "Poultry", subjectType: "ANIMAL" as const },
      { value: "animal:OTHER", label: "Other Animal", subjectType: "ANIMAL" as const },
    ],
  },
];

export function resolveDiagnosisCategory(value: string): {
  subjectType: "CROP" | "ANIMAL";
  label: string;
} {
  for (const group of DIAGNOSIS_CATEGORY_GROUPS) {
    const match = group.options.find((opt) => opt.value === value);
    if (match) {
      return {
        subjectType: match.subjectType,
        label: `${group.label} — ${match.label}`,
      };
    }
  }
  return { subjectType: "CROP", label: value };
}

export function readDiagnoses(): DiagnosisRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(DIAGNOSES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DiagnosisRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveDiagnoses(records: DiagnosisRecord[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DIAGNOSES_KEY, JSON.stringify(records));
  } catch {
    // Ignore storage quota errors
  }
}

export function addDiagnosis(record: DiagnosisRecord): void {
  const existing = readDiagnoses();
  saveDiagnoses([record, ...existing]);
}

export function approveDiagnosis(id: string): DiagnosisRecord | null {
  const all = readDiagnoses();
  let updatedRecord: DiagnosisRecord | null = null;
  const next = all.map((item) => {
    if (item.id === id) {
      updatedRecord = {
        ...item,
        status: "APPROVED",
        approvedAt: new Date().toISOString(),
      };
      return updatedRecord;
    }
    return item;
  });
  if (updatedRecord) {
    saveDiagnoses(next);
  }
  return updatedRecord;
}

export function markDiagnosisBooked(id: string): void {
  const all = readDiagnoses();
  const next = all.map((item) =>
    item.id === id ? { ...item, status: "BOOKED" as const } : item
  );
  saveDiagnoses(next);
}

export function getStructuredDiagnosisFields(record: DiagnosisRecord): {
  possibleProblem: string;
  observations: string;
  safeNextSteps: string;
  missingInformation: string;
} {
  const isAnimal = record.subjectType === "ANIMAL";
  const lower = record.description.toLowerCase();

  if (isAnimal) {
    return {
      possibleProblem:
        record.severity === "CRITICAL"
          ? "Acute health stress or fast-spreading infection suspected"
          : "Localized discomfort, nutritional imbalance, or early infection",
      observations: `Reported for ${record.categoryLabel} with ${record.imageNames.length} attached ${record.imageNames.length === 1 ? "photo" : "photos"}: "${record.description}".`,
      safeNextSteps:
        "Ensure clean drinking water and shade, keep the animal separated from healthy livestock if contagious signs appear, and do not administer unprescribed medication.",
      missingInformation:
        "Animal age, duration of symptoms, temperature/appetite changes, and recent vaccination or feed history.",
    };
  }

  return {
    possibleProblem:
      record.severity === "CRITICAL"
        ? "Severe fungal/bacterial blight, wilt, or aggressive pest infestation"
        : lower.includes("yellow")
          ? "Nutrient deficiency (such as nitrogen/iron), water stress, or early leaf disease"
          : lower.includes("spot")
            ? "Early fungal or bacterial leaf spot"
            : "Localized crop stress, moisture imbalance, or early pest activity",
    observations: `Reported for ${record.categoryLabel} with ${record.imageNames.length} attached ${record.imageNames.length === 1 ? "photo" : "photos"}: "${record.description}".`,
    safeNextSteps:
      "Avoid overhead watering temporarily, inspect neighboring plants for spread, isolate/remove heavily damaged leaves, and avoid unverified chemical dosages before expert confirmation.",
    missingInformation:
      "Days since symptoms started, recent rainfall or irrigation frequency, fertilizer/spray history, and percentage of the field affected.",
  };
}

export function readBookingSummaries(): FarmerBookingSummary[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(BOOKINGS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as FarmerBookingSummary[]) : [];
  } catch {
    return [];
  }
}

export function buildPreviewAiDiagnosis(
  subjectType: "CROP" | "ANIMAL",
  categoryLabel: string,
  description: string
): Pick<DiagnosisRecord, "severity" | "recommendTechnician" | "answerText"> {
  const lower = description.toLowerCase();
  const isCritical =
    lower.includes("die") ||
    lower.includes("dying") ||
    lower.includes("bleed") ||
    lower.includes("fever") ||
    lower.includes("spreading fast") ||
    lower.includes("severe") ||
    lower.includes("rot") ||
    lower.includes("wilt");

  const isHigh =
    lower.includes("spreading") ||
    lower.includes("blight") ||
    lower.includes("fungus") ||
    lower.includes("infection");

  const severity: DiagnosisSeverity = isCritical
    ? "CRITICAL"
    : isHigh
      ? "HIGH"
      : lower.includes("yellow") || lower.includes("spot") || lower.includes("pest")
        ? "MEDIUM"
        : "LOW";

  const recommendTechnician = severity === "CRITICAL" || severity === "HIGH";

  const subjectHint =
    subjectType === "ANIMAL"
      ? "Monitor hydration, isolate the affected animal from the herd if symptoms are spreading, and consult a verified livestock technician promptly."
      : "Avoid excessive watering, inspect neighboring plants for early spread, remove heavily damaged leaves if safe, and keep clear photos ready for a technician if symptoms worsen over 48 hours.";

  return {
    severity,
    recommendTechnician,
    answerText: `Preliminary AI guidance for ${categoryLabel}: Based on your description ("${description.trim()}"), this may indicate stress, a localized infection, or pest pressure. ${subjectHint} This is informational guidance — not a confirmed diagnosis. For high-confidence treatment advice, book a verified technician.`,
  };
}

