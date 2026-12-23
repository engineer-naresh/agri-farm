"use client";

import Link from "next/link";
import { useState } from "react";

const navLinks = [
  { href: "#about", label: "About" },
  { href: "#technicians", label: "Technicians" },
  { href: "#contact", label: "Contact" },
];

export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-[#f1f7ee]/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Logo */}
        <Link
          href="/"
          className="btn-agri inline-flex items-center gap-2.5 px-1.5 py-1 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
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

        {/* Center Navigation */}
        <nav aria-label="Main navigation" className="hidden md:flex items-center gap-2">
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

        {/* Auth Actions */}
        <div className="hidden md:flex items-center gap-3">
          <Link
            href="/login"
            className="btn-agri btn-agri-outline border border-border bg-surface-solid/90 px-5 py-2 text-sm font-semibold text-foreground hover:border-primary/40 hover:bg-surface-tint hover:text-primary"
          >
            Login
          </Link>
          <Link
            href="/signup"
            className="btn-agri btn-agri-primary px-5 py-2 text-sm font-semibold text-white"
          >
            Signup
          </Link>
        </div>

        {/* Mobile Menu Toggle */}
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-label="Toggle navigation menu"
          className="btn-agri btn-agri-outline inline-flex h-10 w-10 items-center justify-center border border-border bg-surface-solid text-foreground md:hidden"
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
              Login
            </Link>
            <Link
              href="/signup"
              onClick={() => setMenuOpen(false)}
              className="btn-agri btn-agri-primary px-4 py-2.5 text-center text-sm font-semibold text-white"
            >
              Signup
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
