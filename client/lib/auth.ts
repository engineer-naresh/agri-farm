export const PENDING_DIAGNOSIS_KEY = "agrifarm_pending_diagnosis";
export const PENDING_SIGNUP_KEY = "agrifarm_pending_signup";
export const AUTH_SESSION_KEY = "agrifarm_auth_user";

export type UserRole = "FARMER" | "TECHNICIAN" | "ADMIN";

export interface PendingDiagnosisDraft {
  category: string;
  categoryLabel: string;
  description: string;
  imageCount: number;
  imageNames: string[];
  createdAt: string;
}

export interface PendingDiagnosisImage {
  id: string;
  name: string;
  mimeType: string;
  blob: Blob;
}

const PENDING_DIAGNOSIS_DB_NAME = "agrifarm_pending_diagnosis_db";
const PENDING_DIAGNOSIS_STORE = "images";
const PENDING_DIAGNOSIS_RECORD_KEY = "latest";

function openPendingDiagnosisDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(PENDING_DIAGNOSIS_DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(PENDING_DIAGNOSIS_STORE)) {
          db.createObjectStore(PENDING_DIAGNOSIS_STORE, { keyPath: "key" });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function savePendingDiagnosisImages(
  images: PendingDiagnosisImage[]
): Promise<void> {
  const db = await openPendingDiagnosisDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(PENDING_DIAGNOSIS_STORE, "readwrite");
      const store = tx.objectStore(PENDING_DIAGNOSIS_STORE);
      store.put({ key: PENDING_DIAGNOSIS_RECORD_KEY, items: images });
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function readPendingDiagnosisImages(): Promise<
  PendingDiagnosisImage[]
> {
  const db = await openPendingDiagnosisDb();
  if (!db) return [];

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(PENDING_DIAGNOSIS_STORE, "readonly");
      const store = tx.objectStore(PENDING_DIAGNOSIS_STORE);
      const request = store.get(PENDING_DIAGNOSIS_RECORD_KEY);
      request.onsuccess = () => {
        const record = request.result as
          | { key: string; items?: PendingDiagnosisImage[] }
          | undefined;
        const items = Array.isArray(record?.items)
          ? record.items.filter(
              (item): item is PendingDiagnosisImage =>
                typeof item === "object" &&
                item !== null &&
                typeof item.id === "string" &&
                typeof item.name === "string" &&
                item.blob instanceof Blob
            )
          : [];
        resolve(items);
      };
      request.onerror = () => resolve([]);
      tx.oncomplete = () => db.close();
      tx.onerror = () => {
        db.close();
        resolve([]);
      };
      tx.onabort = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

export async function clearPendingDiagnosisImages(): Promise<void> {
  const db = await openPendingDiagnosisDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(PENDING_DIAGNOSIS_STORE, "readwrite");
      const store = tx.objectStore(PENDING_DIAGNOSIS_STORE);
      store.delete(PENDING_DIAGNOSIS_RECORD_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export interface PendingSignupDraft {
  email: string;
  phone: string;
  role: "FARMER" | "TECHNICIAN";
  sentAt: string;
}

export interface AuthSession {
  email: string;
  role: UserRole;
}

/**
 * Maps each V1 role to its dedicated dashboard route.
 */
export function getDashboardPathForRole(role?: UserRole): string {
  switch (role) {
    case "TECHNICIAN":
      return "/dashboard/technician";
    case "ADMIN":
      return "/dashboard/admin";
    case "FARMER":
    default:
      return "/dashboard/farmer";
  }
}

/**
 * Lightweight client-side session helpers used until the backend auth API
 * (`/api/v1/auth/*`) is connected with real HTTP-only session cookies.
 */
export function getAuthSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthSession>;
    if (typeof parsed.email !== "string" || !parsed.email) return null;
    const role: UserRole =
      parsed.role === "TECHNICIAN" || parsed.role === "ADMIN"
        ? parsed.role
        : "FARMER";
    return { email: parsed.email, role };
  } catch {
    return null;
  }
}

export function isLoggedIn(): boolean {
  return getAuthSession() !== null;
}

export function saveAuthSession(session: AuthSession): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage errors
  }
}

export function clearAuthSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(AUTH_SESSION_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function savePendingDiagnosis(draft: PendingDiagnosisDraft): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(PENDING_DIAGNOSIS_KEY, JSON.stringify(draft));
  } catch {
    // Ignore storage quota / privacy-mode errors gracefully
  }
}

export function readPendingDiagnosis(): PendingDiagnosisDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(PENDING_DIAGNOSIS_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PendingDiagnosisDraft;
  } catch {
    return null;
  }
}

export function clearPendingDiagnosis(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(PENDING_DIAGNOSIS_KEY);
  } catch {
    // Ignore storage errors
  }
  void clearPendingDiagnosisImages();
}

export function savePendingSignup(draft: PendingSignupDraft): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(PENDING_SIGNUP_KEY, JSON.stringify(draft));
  } catch {
    // Ignore storage errors
  }
}

export function clearPendingSignup(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(PENDING_SIGNUP_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function maskNepalPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 6) return phone;
  const lastTwo = digits.slice(-2);
  const prefix = phone.startsWith("+977") ? "+977-" : "";
  const local = digits.startsWith("977") ? digits.slice(3) : digits;
  const start = local.slice(0, 2);
  return `${prefix}${start}XXXXXX${lastTwo}`;
}
