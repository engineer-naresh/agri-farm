import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { LoginForm } from "@/components/LoginForm";

export const metadata: Metadata = {
  title: "Login — AgriFarm",
  description:
    "Sign in to AgriFarm with your Gmail account to access your Farmer, Technician, or Admin dashboard.",
};

export default async function LoginPage() {
  const tc = await getTranslations("common");

  return (
    <div className="agri-contour-bg flex min-h-screen flex-col items-center justify-center px-4 py-8 sm:px-6 lg:px-8">
      <div className="w-full max-w-md">
        {/* Brand header */}
        <div className="mb-5 flex items-center justify-between gap-3">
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

          <div className="flex items-center gap-2">
            <LanguageSwitcher compact />
            <Link
              href="/"
              className="btn-agri btn-agri-outline border border-border bg-surface-solid/85 px-3.5 py-1.5 text-xs font-semibold text-muted hover:border-primary/40 hover:bg-surface-tint hover:text-primary"
            >
              ← {tc("home")}
            </Link>
          </div>
        </div>

        {/* Centered Single-Column Login Card */}
        <div className="agri-card rounded-[2rem] px-6 py-8 sm:px-8 sm:py-10">
          <LoginForm />
        </div>
      </div>
    </div>
  );
}
