import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { SignupForm } from "@/components/SignupForm";

export const metadata: Metadata = {
  title: "Sign Up — AgriFarm",
  description:
    "Create your AgriFarm account using your Gmail address and Nepal phone number to get AI crop and livestock guidance or connect with verified technicians.",
};

function SignupFormFallback() {
  return (
    <div className="space-y-4 py-6">
      <div className="h-6 w-36 animate-pulse rounded-full bg-surface-tint" />
      <div className="h-9 w-52 animate-pulse rounded-xl bg-surface-tint" />
      <div className="h-12 w-full animate-pulse rounded-2xl bg-surface-tint" />
      <div className="h-12 w-full animate-pulse rounded-2xl bg-surface-tint" />
      <div className="h-12 w-full animate-pulse rounded-2xl bg-surface-tint" />
      <div className="h-12 w-full animate-pulse rounded-full bg-surface-tint" />
    </div>
  );
}

export default async function SignupPage() {
  const t = await getTranslations("signup");
  const tc = await getTranslations("common");

  return (
    <div className="agri-contour-bg flex min-h-dvh flex-col items-center justify-center px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
      <div className="w-full max-w-5xl">
        {/* Top-left Brand Header matching wireframe */}
        <div className="mb-3 flex items-center justify-between gap-2 sm:mb-4">
          <Link
            href="/"
            className="btn-agri inline-flex shrink-0 items-center gap-2 whitespace-nowrap px-1.5 py-1 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 sm:gap-2.5 sm:px-2"
          >
            <span className="flex h-9 w-9 shrink-0 aspect-square items-center justify-center rounded-full bg-gradient-to-br from-accent to-primary text-white shadow-sm">
              <svg
                aria-hidden="true"
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 22V12" />
                <path d="M12 12C12 7 7.5 4 3 4c0 4.5 3 8 9 8Z" />
                <path d="M12 14c0-5 4.5-8 9-8 0 4.5-3 8-9 8Z" />
              </svg>
            </span>
            <span className="text-lg font-bold tracking-tight">
              Agri<span className="text-primary">Farm</span>
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-2">
            <LanguageSwitcher />
            <Link
              href="/"
              aria-label={tc("backToHome")}
              className="btn-agri btn-agri-outline shrink-0 whitespace-nowrap border border-border bg-surface-solid/85 px-3 py-1.5 text-xs font-semibold text-muted hover:border-primary/40 hover:bg-surface-tint hover:text-primary sm:px-4"
            >
              <span aria-hidden="true">←</span>
              <span className="hidden sm:inline"> {tc("backToHome")}</span>
            </Link>
          </div>
        </div>

        {/* Split Card: Left Crop Image (desktop), Right Create Account Form */}
        <div className="agri-card grid overflow-hidden rounded-[2rem] p-2.5 sm:p-3.5 lg:grid-cols-[1.05fr_1fr] lg:gap-4">
          {/* Left Column: Image / Crop */}
          <div className="group relative hidden overflow-hidden rounded-[1.5rem] bg-surface-tint ring-1 ring-primary/10 lg:block">
            <Image
              src="/images/hero-farm.jpg"
              alt="Green terraced rice crops in Nepal"
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 50vw"
              className="object-cover object-left transition-transform duration-700 ease-out group-hover:scale-[1.03]"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#123320]/75 via-[#123320]/20 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-6 text-white">
              <p className="text-xs font-semibold uppercase tracking-widest text-emerald-200">
                {t("sideLabel")}
              </p>
              <p className="mt-1.5 text-lg font-bold leading-snug sm:text-xl">
                {t("sideTitle")}
              </p>
            </div>
          </div>

          {/* Right Column: Form */}
          <div className="px-3 py-4 sm:px-6 sm:py-5 lg:px-7">
            <Suspense fallback={<SignupFormFallback />}>
              <SignupForm />
            </Suspense>
          </div>
        </div>
      </div>
    </div>
  );
}
