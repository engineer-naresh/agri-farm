export const locales = ["ne", "en"] as const;

export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "ne";

export const LOCALE_COOKIE = "NEXT_LOCALE";

export function isLocale(value: string | undefined | null): value is Locale {
  return value === "ne" || value === "en";
}
