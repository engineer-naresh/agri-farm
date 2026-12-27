"use client";

import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { setLocale } from "@/i18n/actions";
import type { Locale } from "@/i18n/config";

interface LanguageSwitcherProps {
  compact?: boolean;
  className?: string;
}

const OPTIONS: Array<{ code: Locale; label: string; shortLabel: string; ariaLabel: string }> = [
  { code: "ne", label: "नेपाली", shortLabel: "ने", ariaLabel: "भाषा नेपालीमा परिवर्तन गर्नुहोस्" },
  { code: "en", label: "EN", shortLabel: "EN", ariaLabel: "Switch language to English" },
];

export function LanguageSwitcher({
  compact = false,
  className = "",
}: LanguageSwitcherProps) {
  const locale = useLocale();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  function handleSwitch(nextLocale: Locale) {
    if (nextLocale === locale || isPending) return;
    startTransition(async () => {
      await setLocale(nextLocale);
      document.documentElement.lang = nextLocale;
      router.refresh();
    });
  }

  return (
    <div
      role="group"
      aria-label="Language switcher"
      className={`inline-flex shrink-0 items-center rounded-full border border-border bg-surface-solid/90 p-0.5 shadow-2xs ${
        isPending ? "opacity-70" : ""
      } ${className}`}
    >
      {OPTIONS.map((option) => {
        const active = locale === option.code;
        return (
          <button
            key={option.code}
            type="button"
            disabled={isPending}
            aria-pressed={active}
            aria-label={option.ariaLabel}
            onClick={() => handleSwitch(option.code)}
            className={`cursor-pointer rounded-full font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
              compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1 text-xs"
            } ${
              active
                ? "bg-primary text-white shadow-2xs"
                : "text-muted hover:bg-surface-tint hover:text-primary"
            }`}
          >
            {compact ? option.shortLabel : option.label}
          </button>
        );
      })}
    </div>
  );
}
