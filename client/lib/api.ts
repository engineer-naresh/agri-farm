import type { AuthSession, UserRole } from "@/lib/auth";

export const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000"
).replace(/\/$/, "");

export interface ApiUser extends AuthSession {
  id: string;
  name: string;
  phone: string | null;
  phoneVerifiedAt?: string | null;
  avatarUrl: string | null;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });

  const data = (await res.json().catch(() => ({}))) as T & {
    message?: string;
  };

  if (!res.ok) {
    throw new ApiError(data.message ?? "Request failed.", res.status);
  }
  return data;
}

/* ---------- Auth ---------- */

export async function loginRequest(
  email: string,
  password: string
): Promise<ApiUser> {
  const data = await apiFetch<{ user: ApiUser }>("/api/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  return data.user;
}

export async function registerRequest(payload: {
  email: string;
  password: string;
  phone: string;
  role: "FARMER" | "TECHNICIAN";
}): Promise<ApiUser> {
  const data = await apiFetch<{ user: ApiUser }>("/api/v1/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return data.user;
}

export async function verifyOtpRequest(payload: {
  email: string;
  code: string;
}): Promise<ApiUser> {
  const data = await apiFetch<{ user: ApiUser }>("/api/v1/auth/otp/verify", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return data.user;
}

export async function resendOtpRequest(email: string): Promise<void> {
  await apiFetch<{ message: string }>("/api/v1/auth/otp/resend", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function onboardingRoleRequest(
  role: "FARMER" | "TECHNICIAN"
): Promise<ApiUser> {
  const data = await apiFetch<{ user: ApiUser }>("/api/v1/auth/onboarding", {
    method: "POST",
    body: JSON.stringify({ role }),
  });
  return data.user;
}

export async function fetchMeRequest(): Promise<ApiUser> {
  const data = await apiFetch<{ user: ApiUser }>("/api/v1/auth/me", {
    method: "GET",
  });
  return data.user;
}

export async function logoutRequest(): Promise<void> {
  await apiFetch<{ message: string }>("/api/v1/auth/logout", {
    method: "POST",
  }).catch(() => {
    // Ignore network error on logout
  });
}

/* ---------- Admin ---------- */

export interface AdminAnalyticsResponse {
  summary: {
    farmers: number;
    technicians: number;
    bookings: number;
    pendingVerification: number;
    pendingQr: number;
    amountCollected: number;
  };
  bookingsByStatus: Array<{ status: string; count: number }>;
  paymentsByStatus: Array<{ status: string; count: number }>;
  auditLogs: Array<{
    id: string;
    adminEmail: string;
    action: string;
    target: string;
    reason: string | null;
    createdAt: string;
  }>;
}

export interface AdminTechApiItem {
  id: string;
  name: string;
  email: string;
  specialization: string;
  experienceYears: number;
  consultationFee: number;
  province: string;
  district: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
  lastReason: string | null;
  submittedAt: string;
  documents: Array<{
    id: string;
    name: string;
    docType: string;
    mimeType: string;
    sizeBytes: number | null;
    bucket: string;
    hasFile: boolean;
  }>;
}

export interface AdminUserApiItem {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  district: string;
  isActive: boolean;
  joinedAt: string;
}

export interface AdminBookingApiItem {
  id: string;
  farmerName: string;
  technicianName: string;
  crop: string;
  scheduledDate: string;
  totalFee: number;
  status: string;
  disputeNote: string | null;
}

export interface AdminPaymentApiItem {
  id: string;
  bookingId: string;
  farmerName: string;
  paymentType: "ADVANCE" | "FINAL";
  provider: "ESEWA" | "KHALTI" | "QR";
  amount: number;
  referenceId: string;
  status: "PENDING" | "SUCCESS" | "FAILED";
  failureReason: string | null;
  createdAt: string;
}

export const ADMIN_DATA_UPDATED_EVENT = "agrifarm:admin-api-updated";

export function notifyAdminDataUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(ADMIN_DATA_UPDATED_EVENT));
  }
}

export function fetchAdminAnalytics(): Promise<AdminAnalyticsResponse> {
  return apiFetch<AdminAnalyticsResponse>("/api/v1/admin/analytics");
}

export function getAdminTechnicianDocumentUrl(
  technicianId: string,
  docId: string
): string {
  return `${API_BASE_URL}/api/v1/admin/technicians/${encodeURIComponent(technicianId)}/documents/${encodeURIComponent(docId)}`;
}

export function getTechnicianDocumentUrl(docId: string): string {
  return `${API_BASE_URL}/api/v1/technician/documents/${encodeURIComponent(docId)}`;
}

export async function fetchProtectedDocumentBlob(
  url: string
): Promise<{ blobUrl: string; contentType: string }> {
  const res = await fetch(url, { credentials: "include" });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { message?: string };
    throw new ApiError(
      errBody.message ?? "Failed to load verification document.",
      res.status
    );
  }
  const blob = await res.blob();
  const contentType = res.headers.get("content-type") ?? blob.type ?? "application/octet-stream";
  return { blobUrl: URL.createObjectURL(blob), contentType };
}

export function fetchAdminTechnicians(status?: string): Promise<{
  counts: Record<string, number>;
  technicians: AdminTechApiItem[];
}> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : "";
  return apiFetch(`/api/v1/admin/technicians${qs}`);
}

export async function updateAdminTechnicianStatus(
  id: string,
  status: "APPROVED" | "REJECTED" | "SUSPENDED",
  reason: string
): Promise<void> {
  await apiFetch(`/api/v1/admin/technicians/${encodeURIComponent(id)}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status, reason }),
  });
  notifyAdminDataUpdated();
}

export function fetchAdminUsers(params: {
  search?: string;
  status?: string;
  page?: number;
  limit?: number;
}): Promise<{
  total: number;
  page: number;
  limit: number;
  users: AdminUserApiItem[];
}> {
  const q = new URLSearchParams();
  if (params.search) q.set("search", params.search);
  if (params.status && params.status !== "ALL") q.set("status", params.status);
  if (params.page) q.set("page", String(params.page));
  if (params.limit) q.set("limit", String(params.limit));
  return apiFetch(`/api/v1/admin/users?${q.toString()}`);
}

export async function toggleAdminUserActive(
  id: string,
  isActive: boolean
): Promise<void> {
  await apiFetch(`/api/v1/admin/users/${encodeURIComponent(id)}/status`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });
  notifyAdminDataUpdated();
}

export function fetchAdminBookings(params: {
  search?: string;
  status?: string;
  page?: number;
  limit?: number;
}): Promise<{
  total: number;
  page: number;
  limit: number;
  bookings: AdminBookingApiItem[];
}> {
  const q = new URLSearchParams();
  if (params.search) q.set("search", params.search);
  if (params.status && params.status !== "ALL") q.set("status", params.status);
  if (params.page) q.set("page", String(params.page));
  if (params.limit) q.set("limit", String(params.limit));
  return apiFetch(`/api/v1/admin/bookings?${q.toString()}`);
}

export async function resolveAdminDispute(id: string): Promise<void> {
  await apiFetch(`/api/v1/admin/bookings/${encodeURIComponent(id)}/resolve`, {
    method: "PATCH",
    body: JSON.stringify({}),
  });
  notifyAdminDataUpdated();
}

export function fetchAdminPayments(params: {
  search?: string;
  status?: string;
  page?: number;
  limit?: number;
}): Promise<{
  total: number;
  page: number;
  limit: number;
  payments: AdminPaymentApiItem[];
}> {
  const q = new URLSearchParams();
  if (params.search) q.set("search", params.search);
  if (params.status && params.status !== "ALL") q.set("status", params.status);
  if (params.page) q.set("page", String(params.page));
  if (params.limit) q.set("limit", String(params.limit));
  return apiFetch(`/api/v1/admin/payments?${q.toString()}`);
}

export async function verifyAdminQrPayment(id: string): Promise<void> {
  await apiFetch(`/api/v1/admin/payments/${encodeURIComponent(id)}/verify-qr`, {
    method: "PATCH",
  });
  notifyAdminDataUpdated();
}

/* ---------- Consultations, Bookings & Real Chat ---------- */

export interface ApprovedTechnicianApiItem {
  id: string;
  name: string;
  specialization: string;
  experienceYears: number;
  consultationFee: number;
  province: string;
  district: string;
  availabilityStatus: string;
  rating: number;
  reviewCount: number;
  availableSlots: string[];
}

export interface BookingApiItem {
  id: string;
  farmerId: string;
  farmerName: string;
  farmerDistrict: string;
  technicianId: string;
  technicianName: string;
  technicianSpecialization: string;
  technicianDistrict: string;
  scheduledStartAt: string;
  consultationFeeSnapshot: number;
  advanceAmount: number;
  finalAmount: number;
  status: string;
  farmerNote: string;
  chatRoomId: string | null;
  advancePaid: boolean;
  finalPaid: boolean;
  createdAt: string;
}

export interface ChatRoomApiItem {
  roomId: string;
  bookingId: string;
  farmerId: string;
  farmerName: string;
  technicianId: string;
  technicianName: string;
  bookingStatus: string;
  scheduledStartAt: string;
  farmerNote: string;
  lastMessage: string | null;
  lastMessageAt: string | null;
}

export interface ChatMessageApiItem {
  id: string;
  senderId: string;
  senderRole: UserRole;
  senderName: string;
  messageType: "TEXT" | "IMAGE";
  content: string;
  createdAt: string;
}

export function fetchApprovedTechnicians(filters?: {
  specialization?: string;
  district?: string;
}): Promise<{ technicians: ApprovedTechnicianApiItem[] }> {
  const q = new URLSearchParams();
  if (filters?.specialization && filters.specialization !== "ALL") {
    q.set("specialization", filters.specialization);
  }
  if (filters?.district && filters.district !== "ALL") {
    q.set("district", filters.district);
  }
  const qs = q.toString();
  return apiFetch(`/api/v1/technicians${qs ? `?${qs}` : ""}`);
}

export function createBookingApi(payload: {
  technicianId: string;
  scheduledDate: string;
  scheduledSlot: string;
  farmerNote?: string;
}): Promise<{ id: string; status: string }> {
  return apiFetch("/api/v1/bookings", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchMyBookings(): Promise<{ bookings: BookingApiItem[] }> {
  return apiFetch("/api/v1/bookings/my");
}

export function acceptBookingApi(id: string): Promise<{ id: string; status: string }> {
  return apiFetch(`/api/v1/bookings/${encodeURIComponent(id)}/accept`, {
    method: "PATCH",
  });
}

export function rejectBookingApi(id: string): Promise<{ id: string; status: string }> {
  return apiFetch(`/api/v1/bookings/${encodeURIComponent(id)}/reject`, {
    method: "PATCH",
  });
}

export function payBookingApi(
  id: string,
  payload: {
    paymentType: "ADVANCE" | "FINAL";
    provider: "ESEWA" | "KHALTI" | "QR";
    referenceId?: string;
  }
): Promise<{
  bookingId: string;
  paymentType: string;
  provider: string;
  status: string;
  bookingStatus: string;
}> {
  return apiFetch(`/api/v1/bookings/${encodeURIComponent(id)}/pay`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function completeBookingApi(
  id: string,
  outcomeNote: string
): Promise<{ id: string; status: string }> {
  return apiFetch(`/api/v1/bookings/${encodeURIComponent(id)}/complete`, {
    method: "PATCH",
    body: JSON.stringify({ outcomeNote }),
  });
}

export function fetchMyChatRooms(): Promise<{ rooms: ChatRoomApiItem[] }> {
  return apiFetch("/api/v1/chat-rooms");
}

export function fetchBookingMessages(bookingId: string): Promise<{
  roomId: string;
  bookingId: string;
  messages: ChatMessageApiItem[];
}> {
  return apiFetch(`/api/v1/chat-rooms/${encodeURIComponent(bookingId)}/messages`);
}

export function sendBookingMessage(
  bookingId: string,
  content: string
): Promise<{ message: ChatMessageApiItem }> {
  return apiFetch(`/api/v1/chat-rooms/${encodeURIComponent(bookingId)}/messages`, {
    method: "POST",
    body: JSON.stringify({ content }),
  });
}

/* ---------- Farmer Profile ---------- */

export interface FarmerProfileApiItem {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  avatarUrl: string | null;
  province: string;
  district: string;
  farmSize: string;
  farmSizeUnit: string;
  crops: string[];
  updatedAt: string;
}

export interface CropCatalogApiItem {
  id: string;
  code: string;
  name: string;
  subjectType: "CROP" | "ANIMAL";
}

export function fetchFarmerProfile(): Promise<{
  profile: FarmerProfileApiItem;
  cropOptions: CropCatalogApiItem[];
}> {
  return apiFetch("/api/v1/farmer/profile");
}

export function updateFarmerProfileApi(payload: {
  fullName: string;
  phone: string;
  province: string;
  district: string;
  farmSize: string;
  farmSizeUnit: string;
  crops: string[];
  avatarUrl?: string | null;
}): Promise<{ message: string; missingCropCodes: string[] }> {
  return apiFetch("/api/v1/farmer/profile", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

/* ---------- Technician Profile, Verification & Availability ---------- */

export interface TechnicianProfileApiItem {
  id: string;
  fullName: string;
  email: string;
  specialization: string;
  experienceYears: number;
  consultationFee: number;
  province: string;
  district: string;
  verificationStatus:
    | "NOT_SUBMITTED"
    | "PENDING"
    | "APPROVED"
    | "REJECTED"
    | "SUSPENDED";
  availabilityStatus: "AVAILABLE" | "UNAVAILABLE";
  reviewNote: string | null;
  reviewedAt: string | null;
  submittedAt: string | null;
}

export interface TechnicianDocApiItem {
  id: string;
  name: string;
  docType: string;
  mimeType: string;
  sizeBytes: number;
  hasFile: boolean;
  uploadedAt: string;
}

export interface TechnicianSlotApiItem {
  id: string;
  dayOfWeek: string;
  dayNumber?: number;
  startTime: string;
  endTime: string;
}

export const TECH_PROFILE_UPDATED_EVENT = "agrifarm:technician-profile-updated";

export function notifyTechnicianProfileUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(TECH_PROFILE_UPDATED_EVENT));
  }
}

export function fetchTechnicianProfile(): Promise<{
  profile: TechnicianProfileApiItem;
  documents: TechnicianDocApiItem[];
}> {
  return apiFetch("/api/v1/technician/profile");
}

export async function updateTechnicianProfileApi(payload: {
  fullName: string;
  specialization: string;
  experienceYears: number;
  consultationFee: number;
  province: string;
  district: string;
  availabilityStatus: "AVAILABLE" | "UNAVAILABLE";
}): Promise<{ message: string }> {
  const res = await apiFetch<{ message: string }>("/api/v1/technician/profile", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
  notifyTechnicianProfileUpdated();
  return res;
}

export async function submitTechnicianVerificationApi(payload: {
  fullName: string;
  specialization: string;
  experienceYears: number;
  consultationFee: number;
  province: string;
  district: string;
  documents: Array<{
    id?: string;
    name: string;
    mimeType: string;
    sizeBytes: number;
    docType?: string;
    dataUrl?: string;
  }>;
}): Promise<{ message: string; verificationStatus: "PENDING" }> {
  const res = await apiFetch<{ message: string; verificationStatus: "PENDING" }>(
    "/api/v1/technician/verification",
    {
      method: "POST",
      body: JSON.stringify(payload),
    }
  );
  notifyTechnicianProfileUpdated();
  return res;
}

export function fetchTechnicianAvailability(): Promise<{
  slots: TechnicianSlotApiItem[];
}> {
  return apiFetch("/api/v1/technician/availability");
}

export function saveTechnicianAvailabilityApi(
  slots: Array<{ dayOfWeek: string; startTime: string; endTime: string }>
): Promise<{ message: string; count: number }> {
  return apiFetch("/api/v1/technician/availability", {
    method: "PUT",
    body: JSON.stringify({ slots }),
  });
}

/* ---------- Notifications ---------- */

export interface NotificationApiItem {
  id: string;
  type: string;
  title: string;
  body: string;
  channel: string;
  status: string;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export const NOTIFICATIONS_SYNC_EVENT = "agrifarm:notifications-sync";

export function notifyNotificationsChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(NOTIFICATIONS_SYNC_EVENT));
  }
}

export function fetchMyNotifications(): Promise<{
  unreadCount: number;
  notifications: NotificationApiItem[];
}> {
  return apiFetch("/api/v1/notifications");
}

export async function markNotificationReadApi(id: string): Promise<void> {
  await apiFetch(`/api/v1/notifications/${encodeURIComponent(id)}/read`, {
    method: "PATCH",
  });
  notifyNotificationsChanged();
}

export async function markAllNotificationsReadApi(): Promise<void> {
  await apiFetch("/api/v1/notifications/read-all", {
    method: "PATCH",
  });
  notifyNotificationsChanged();
}

/* ---------- AI Diagnosis & Crops ---------- */

export interface AiDiagnosisFields {
  possibleProblem: string;
  observations: string;
  safeNextSteps: string;
  missingInformation: string;
}

export interface AiRequestApiItem {
  id: string;
  cropCode: string;
  cropName: string;
  subjectType: "CROP" | "ANIMAL";
  description: string;
  status: string;
  approvedAt: string | null;
  createdAt: string;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" | "UNKNOWN";
  recommendTechnician: boolean;
  confidence?: number | null;
  answerText: string;
  fields: AiDiagnosisFields;
  imageCount?: number;
  images?: Array<{
    id: string;
    name: string;
    bucket: string;
    mimeType: string;
    sizeBytes: number;
  }>;
}

export function fetchCropCatalog(): Promise<{ crops: CropCatalogApiItem[] }> {
  return apiFetch("/api/v1/ai/crops");
}

export function createAiRequestApi(payload: {
  cropCode: string;
  description: string;
  images: Array<{ name: string; dataUrl: string }>;
}): Promise<{
  id: string;
  status: string;
  severity: string;
  recommendTechnician: boolean;
  fields: AiDiagnosisFields;
}> {
  return apiFetch("/api/v1/ai/requests", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchMyAiRequests(): Promise<{ requests: AiRequestApiItem[] }> {
  return apiFetch("/api/v1/ai/requests");
}

export function fetchAiRequestById(
  id: string
): Promise<{ request: AiRequestApiItem }> {
  return apiFetch(`/api/v1/ai/requests/${encodeURIComponent(id)}`);
}

export function approveAiRequestApi(
  id: string
): Promise<{ id: string; status: string }> {
  return apiFetch(`/api/v1/ai/requests/${encodeURIComponent(id)}/approve`, {
    method: "PATCH",
  });
}
