export const FARMER_NOTIFICATIONS_READ_KEY = "agrifarm_farmer_read_notifications";
export const TECH_NOTIFICATIONS_READ_KEY = "agrifarm_technician_read_notifications";
export const NOTIFICATIONS_UPDATED_EVENT = "agrifarm:notifications-updated";

export const FARMER_NOTIFICATION_IDS = [
  "notif_advance",
  "notif_chat",
  "notif_final",
  "notif_rejected",
] as const;

export const TECH_NOTIFICATION_IDS = [
  "tnotif_kyc",
  "tnotif_req",
  "tnotif_adv",
  "tnotif_final",
] as const;

export function subscribeNotifications(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, callback);
  };
}

export function getReadNotificationsSnapshot(key: string): string {
  try {
    return window.localStorage.getItem(key) ?? "[]";
  } catch {
    return "[]";
  }
}

export function parseReadNotificationIds(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

export function saveReadNotificationIds(key: string, ids: string[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(ids));
    window.dispatchEvent(new Event(NOTIFICATIONS_UPDATED_EVENT));
  } catch {
    // Ignore storage errors
  }
}

export function countUnreadNotifications(
  rawReadJson: string,
  allIds: readonly string[]
): number {
  const readSet = new Set(parseReadNotificationIds(rawReadJson));
  return allIds.filter((id) => !readSet.has(id)).length;
}
