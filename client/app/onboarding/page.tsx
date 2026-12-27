import type { Metadata } from "next";
import Link from "next/link";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { OnboardingRoleSelector } from "@/components/OnboardingRoleSelector";

export const metadata: Metadata = {
  title: "Onboarding — Choose Your Role | AgriFarm",
  description:
    "Choose whether to continue on AgriFarm as a Farmer or a verified Agricultural Technician.",
};

export default function OnboardingPage() {
  return (
    <div className="agri-contour-bg flex min-h-screen flex-col items-center justify-center px-4 py-8 sm:px-6 lg:px-8">
      <div className="w-full max-w-4xl">
        <div className="agri-card rounded-[2rem] px-5 py-7 sm:px-10 sm:py-10">
          {/* Top Brand Header */}
          <div className="mb-8 flex items-center justify-between gap-3">
            <Link
              href="/"
              className="btn-agri inline-flex items-center gap-2.5 px-2 py-1 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-accent to-primary text-white shadow-sm">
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
            <LanguageSwitcher />
          </div>

          <OnboardingRoleSelector />
        </div>
      </div>
    </div>
  );
}
