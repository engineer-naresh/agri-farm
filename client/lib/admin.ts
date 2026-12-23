export const ADMIN_STORE_KEY = "agrifarm_admin_store";
export const ADMIN_UPDATED_EVENT = "agrifarm:admin-updated";

export type AdminTechStatus = "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";

export interface AdminTechDocument {
  id: string;
  name: string;
  sizeLabel: string;
  docType: string;
}

export interface AdminTechnicianRecord {
  id: string;
  name: string;
  email: string;
  specialization: string;
  experienceYears: number;
  consultationFee: number;
  province: string;
  district: string;
  status: AdminTechStatus;
  submittedAt: string;
  lastReason: string | null;
  documents: AdminTechDocument[];
}

export interface AdminUserRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: "FARMER" | "TECHNICIAN" | "ADMIN";
  district: string;
  isActive: boolean;
  joinedAt: string;
}

export type AdminBookingStatus =
  | "PENDING_TECHNICIAN"
  | "ACCEPTED_AWAITING_ADVANCE"
  | "CONFIRMED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "DISPUTED"
  | "REJECTED"
  | "CANCELLED"
  | "EXPIRED";

export interface AdminBookingRecord {
  id: string;
  farmerName: string;
  technicianName: string;
  crop: string;
  scheduledDate: string;
  totalFee: number;
  status: AdminBookingStatus;
  disputeNote?: string;
}

export type AdminPaymentStatus = "PENDING" | "SUCCESS" | "FAILED";
export type AdminPaymentProvider = "ESEWA" | "KHALTI" | "QR";

export interface AdminPaymentRecord {
  id: string;
  bookingId: string;
  farmerName: string;
  paymentType: "ADVANCE" | "FINAL";
  provider: AdminPaymentProvider;
  amount: number;
  referenceId: string;
  status: AdminPaymentStatus;
  failureReason: string | null;
  createdAt: string;
}

export interface AdminAuditEntry {
  id: string;
  adminEmail: string;
  action: string;
  target: string;
  reason: string | null;
  createdAt: string;
}

export interface AdminStore {
  technicians: AdminTechnicianRecord[];
  users: AdminUserRecord[];
  bookings: AdminBookingRecord[];
  payments: AdminPaymentRecord[];
  auditLogs: AdminAuditEntry[];
}

export const INITIAL_ADMIN_STORE: AdminStore = {
  technicians: [
    {
      id: "atech_1",
      name: "Dr. Kiran Bhattarai",
      email: "kiran.agri@gmail.com",
      specialization: "Rice & Grain Crops",
      experienceYears: 8,
      consultationFee: 500,
      province: "Bagmati Province",
      district: "Chitwan",
      status: "PENDING",
      submittedAt: "2026-12-22",
      lastReason: null,
      documents: [
        { id: "d1", name: "citizenship-front.jpg", sizeLabel: "1.4 MB", docType: "National ID" },
        { id: "d2", name: "bsc-ag-certificate.pdf", sizeLabel: "2.1 MB", docType: "Academic Degree" },
      ],
    },
    {
      id: "atech_2",
      name: "Sunita Poudel",
      email: "sunita.vet@gmail.com",
      specialization: "Livestock & Dairy",
      experienceYears: 6,
      consultationFee: 600,
      province: "Gandaki Province",
      district: "Kaski",
      status: "PENDING",
      submittedAt: "2026-12-21",
      lastReason: null,
      documents: [
        { id: "d3", name: "vet-license-nepal.pdf", sizeLabel: "890 KB", docType: "Vet License" },
        { id: "d4", name: "id-card.png", sizeLabel: "1.1 MB", docType: "National ID" },
      ],
    },
    {
      id: "atech_3",
      name: "Dr. Ramesh Adhikari",
      email: "ramesh.adhikari@gmail.com",
      specialization: "Rice & Grain Crops",
      experienceYears: 9,
      consultationFee: 500,
      province: "Bagmati Province",
      district: "Chitwan",
      status: "APPROVED",
      submittedAt: "2026-11-15",
      lastReason: "All documents verified.",
      documents: [
        { id: "d5", name: "agri-license.pdf", sizeLabel: "1.2 MB", docType: "License" },
      ],
    },
    {
      id: "atech_4",
      name: "Dipendra Karki",
      email: "dipendra.karki@gmail.com",
      specialization: "Vegetables & Horticulture",
      experienceYears: 2,
      consultationFee: 350,
      province: "Koshi Province",
      district: "Morang",
      status: "REJECTED",
      submittedAt: "2026-12-10",
      lastReason: "Certificate scan was unreadable. Please upload a clearer PDF.",
      documents: [
        { id: "d6", name: "blurry-certificate.jpg", sizeLabel: "320 KB", docType: "Certificate" },
      ],
    },
    {
      id: "atech_5",
      name: "Mohan Tharu",
      email: "mohan.tharu@gmail.com",
      specialization: "Soil & Pest Control",
      experienceYears: 5,
      consultationFee: 450,
      province: "Lumbini Province",
      district: "Banke",
      status: "SUSPENDED",
      submittedAt: "2026-10-03",
      lastReason: "Temporarily suspended pending farmer dispute investigation.",
      documents: [
        { id: "d7", name: "degree-scan.pdf", sizeLabel: "1.5 MB", docType: "Degree" },
      ],
    },
  ],
  users: [
    { id: "usr_1", name: "Ram Bahadur Thapa", email: "ramb.thapa@gmail.com", phone: "+977-9841001122", role: "FARMER", district: "Chitwan", isActive: true, joinedAt: "2026-11-02" },
    { id: "usr_2", name: "Sita Gurung", email: "sita.gurung@gmail.com", phone: "+977-9856002233", role: "FARMER", district: "Kaski", isActive: true, joinedAt: "2026-11-08" },
    { id: "usr_3", name: "Bikash Yadav", email: "bikash.yadav@gmail.com", phone: "+977-9801003344", role: "FARMER", district: "Rupandehi", isActive: true, joinedAt: "2026-11-12" },
    { id: "usr_4", name: "Hari Maya Rai", email: "harimaya.rai@gmail.com", phone: "+977-9842004455", role: "FARMER", district: "Ilam", isActive: false, joinedAt: "2026-10-20" },
    { id: "usr_5", name: "Dr. Ramesh Adhikari", email: "ramesh.adhikari@gmail.com", phone: "+977-9845005566", role: "TECHNICIAN", district: "Chitwan", isActive: true, joinedAt: "2026-10-15" },
    { id: "usr_6", name: "Anita Sharma", email: "anita.sharma@gmail.com", phone: "+977-9851006677", role: "TECHNICIAN", district: "Kaski", isActive: true, joinedAt: "2026-11-19" },
    { id: "usr_7", name: "Mohan Tharu", email: "mohan.tharu@gmail.com", phone: "+977-9803007788", role: "TECHNICIAN", district: "Banke", isActive: false, joinedAt: "2026-10-03" },
    { id: "usr_8", name: "Admin Operator", email: "admin@gmail.com", phone: "+977-9800000001", role: "ADMIN", district: "Kathmandu", isActive: true, joinedAt: "2026-09-01" },
  ],
  bookings: [
    { id: "bk_101", farmerName: "Ram Bahadur Thapa", technicianName: "Dr. Ramesh Adhikari", crop: "Dhan", scheduledDate: "2026-12-24", totalFee: 500, status: "ACCEPTED_AWAITING_ADVANCE" },
    { id: "bk_102", farmerName: "Sita Gurung", technicianName: "Anita Sharma", crop: "Gehu", scheduledDate: "2026-12-24", totalFee: 450, status: "CONFIRMED" },
    { id: "bk_103", farmerName: "Bikash Yadav", technicianName: "Dr. Ramesh Adhikari", crop: "Makai", scheduledDate: "2026-12-19", totalFee: 500, status: "COMPLETED" },
    { id: "bk_104", farmerName: "Hari Maya Rai", technicianName: "Mohan Tharu", crop: "Vegetables", scheduledDate: "2026-12-15", totalFee: 450, status: "DISPUTED", disputeNote: "Farmer reported consultation ended before receiving full guidance." },
    { id: "bk_105", farmerName: "Ram Bahadur Thapa", technicianName: "Anita Sharma", crop: "Dhan", scheduledDate: "2026-12-26", totalFee: 400, status: "PENDING_TECHNICIAN" },
    { id: "bk_106", farmerName: "Sita Gurung", technicianName: "Dr. Ramesh Adhikari", crop: "Cow", scheduledDate: "2026-12-11", totalFee: 600, status: "COMPLETED" },
    { id: "bk_107", farmerName: "Bikash Yadav", technicianName: "Anita Sharma", crop: "Makai", scheduledDate: "2026-12-09", totalFee: 400, status: "REJECTED" },
  ],
  payments: [
    { id: "pay_201", bookingId: "bk_101", farmerName: "Ram Bahadur Thapa", paymentType: "ADVANCE", provider: "QR", amount: 100, referenceId: "QR-2026-99104", status: "PENDING", failureReason: null, createdAt: "2026-12-23" },
    { id: "pay_202", bookingId: "bk_103", farmerName: "Bikash Yadav", paymentType: "FINAL", provider: "QR", amount: 400, referenceId: "QR-2026-99077", status: "PENDING", failureReason: null, createdAt: "2026-12-22" },
    { id: "pay_203", bookingId: "bk_102", farmerName: "Sita Gurung", paymentType: "ADVANCE", provider: "ESEWA", amount: 90, referenceId: "ESW-88124", status: "SUCCESS", failureReason: null, createdAt: "2026-12-22" },
    { id: "pay_204", bookingId: "bk_103", farmerName: "Bikash Yadav", paymentType: "ADVANCE", provider: "KHALTI", amount: 100, referenceId: "KHL-44102", status: "SUCCESS", failureReason: null, createdAt: "2026-12-19" },
    { id: "pay_205", bookingId: "bk_106", farmerName: "Sita Gurung", paymentType: "ADVANCE", provider: "ESEWA", amount: 120, referenceId: "ESW-77410", status: "SUCCESS", failureReason: null, createdAt: "2026-12-11" },
    { id: "pay_206", bookingId: "bk_106", farmerName: "Sita Gurung", paymentType: "FINAL", provider: "KHALTI", amount: 480, referenceId: "KHL-44019", status: "SUCCESS", failureReason: null, createdAt: "2026-12-12" },
    { id: "pay_207", bookingId: "bk_102", farmerName: "Sita Gurung", paymentType: "ADVANCE", provider: "KHALTI", amount: 90, referenceId: "KHL-43980", status: "FAILED", failureReason: "Gateway timeout before confirmation.", createdAt: "2026-12-21" },
    { id: "pay_208", bookingId: "bk_101", farmerName: "Ram Bahadur Thapa", paymentType: "ADVANCE", provider: "ESEWA", amount: 100, referenceId: "ESW-77109", status: "FAILED", failureReason: "Insufficient wallet balance.", createdAt: "2026-12-22" },
  ],
  auditLogs: [
    { id: "aud_1", adminEmail: "admin@gmail.com", action: "APPROVE_TECHNICIAN", target: "Dr. Ramesh Adhikari", reason: "All documents verified.", createdAt: "2026-12-22 14:20" },
    { id: "aud_2", adminEmail: "admin@gmail.com", action: "REJECT_TECHNICIAN", target: "Dipendra Karki", reason: "Certificate scan was unreadable.", createdAt: "2026-12-21 10:05" },
    { id: "aud_3", adminEmail: "admin@gmail.com", action: "SUSPEND_TECHNICIAN", target: "Mohan Tharu", reason: "Pending dispute review.", createdAt: "2026-12-18 16:40" },
  ],
};

export function subscribeAdminStore(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener(ADMIN_UPDATED_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(ADMIN_UPDATED_EVENT, callback);
  };
}

export function getAdminStoreSnapshot(): string {
  try {
    return (
      window.localStorage.getItem(ADMIN_STORE_KEY) ??
      JSON.stringify(INITIAL_ADMIN_STORE)
    );
  } catch {
    return JSON.stringify(INITIAL_ADMIN_STORE);
  }
}

export function getAdminServerSnapshot(): string {
  return JSON.stringify(INITIAL_ADMIN_STORE);
}

export function parseAdminStore(raw: string): AdminStore {
  try {
    const parsed = JSON.parse(raw) as Partial<AdminStore>;
    if (
      Array.isArray(parsed.technicians) &&
      Array.isArray(parsed.users) &&
      Array.isArray(parsed.bookings) &&
      Array.isArray(parsed.payments) &&
      Array.isArray(parsed.auditLogs)
    ) {
      return parsed as AdminStore;
    }
    return INITIAL_ADMIN_STORE;
  } catch {
    return INITIAL_ADMIN_STORE;
  }
}

export function readAdminStore(): AdminStore {
  if (typeof window === "undefined") return INITIAL_ADMIN_STORE;
  return parseAdminStore(getAdminStoreSnapshot());
}

export function saveAdminStore(store: AdminStore): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(ADMIN_STORE_KEY, JSON.stringify(store));
    window.dispatchEvent(new Event(ADMIN_UPDATED_EVENT));
  } catch {
    // Ignore storage errors
  }
}

export function createAuditEntry(
  adminEmail: string,
  action: string,
  target: string,
  reason: string | null
): AdminAuditEntry {
  const id =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? `aud_${crypto.randomUUID().slice(0, 8)}`
      : `aud_${Date.now()}`;
  const now = new Date();
  const formatted = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  return {
    id,
    adminEmail,
    action,
    target,
    reason,
    createdAt: formatted,
  };
}
