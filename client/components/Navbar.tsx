"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { LanguageSwitcher } from "./LanguageSwitcher";

export function Navbar() {
  const t = useTranslations("nav");
  const tc = useTranslations("common");
  const [menuOpen, setMenuOpen] = useState(false);

  const navLinks = [
    { href: "/#about", label: t("about") },
    { href: "/#technicians", label: t("technicians") },
    { href: "/#contact", label: t("contact") },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-[#f1f7ee]/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Logo */}
        <Link
          href="/"
          className="btn-agri inline-flex shrink-0 items-center gap-2 whitespace-nowrap px-1.5 py-1 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 sm:gap-2.5"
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

        {/* Center Navigation */}
        <nav aria-label={t("mainNavLabel")} className="hidden md:flex items-center gap-2">
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="btn-agri btn-agri-outline px-4 py-1.5 text-sm font-medium text-muted hover:bg-surface-tint hover:text-primary"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Auth Actions + Language Switcher */}
        <div className="hidden md:flex items-center gap-2.5">
          <LanguageSwitcher />
          <Link
            href="/login"
            className="btn-agri btn-agri-outline border border-border bg-surface-solid/90 px-5 py-2 text-sm font-semibold text-foreground hover:border-primary/40 hover:bg-surface-tint hover:text-primary"
          >
            {tc("login")}
          </Link>
          <Link
            href="/signup"
            className="btn-agri btn-agri-primary px-5 py-2 text-sm font-semibold text-white"
          >
            {tc("signup")}
          </Link>
        </div>

        {/* Mobile Switcher + Menu Toggle */}
        <div className="flex shrink-0 items-center gap-2 md:hidden">
          <LanguageSwitcher />
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-label={t("toggleMenu")}
            className="btn-agri btn-agri-outline inline-flex h-10 w-10 items-center justify-center border border-border bg-surface-solid text-foreground"
          >
            {menuOpen ? (
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            ) : (
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M4 7h16" />
                <path d="M4 12h16" />
                <path d="M4 17h16" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown */}
      {menuOpen && (
        <div className="animate-pop-in border-t border-border bg-[#f4f9f1]/95 px-4 py-4 backdrop-blur-md md:hidden">
          <nav className="flex flex-col gap-2">
            {navLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="btn-agri btn-agri-outline px-4 py-2.5 text-sm font-medium text-foreground hover:bg-surface-tint hover:text-primary"
              >
                {link.label}
              </a>
            ))}
          </nav>
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4">
            <Link
              href="/login"
              onClick={() => setMenuOpen(false)}
              className="btn-agri btn-agri-outline border border-border bg-surface-solid px-4 py-2.5 text-center text-sm font-semibold text-foreground"
            >
              {tc("login")}
            </Link>
            <Link
              href="/signup"
              onClick={() => setMenuOpen(false)}
              className="btn-agri btn-agri-primary px-4 py-2.5 text-center text-sm font-semibold text-white"
            >
              {tc("signup")}
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
