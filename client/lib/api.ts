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
    sizeBytes: number | null;
    bucket: string;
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
