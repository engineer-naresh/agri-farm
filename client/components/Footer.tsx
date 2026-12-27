import Link from "next/link";
import { getTranslations } from "next-intl/server";

export async function Footer() {
  const t = await getTranslations("footer");

  return (
    <footer className="border-t border-white/10 bg-soil text-emerald-100/85">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-12">
          {/* About us */}
          <div className="sm:col-span-2 lg:col-span-3">
            <h3 className="text-sm font-bold tracking-wide text-white">
              {t("aboutTitle")}
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-emerald-100/75">
              {t("aboutBody")}
            </p>
          </div>

          {/* Contact */}
          <div id="contact" className="scroll-mt-24 lg:col-span-3">
            <h3 className="text-sm font-bold tracking-wide text-white">
              {t("contactTitle")}
            </h3>
            <ul className="mt-3 space-y-2.5 text-sm text-emerald-100/80">
              <li>
                <a
                  href="mailto:nareshcodes@gmail.com"
                  className="inline-flex items-center gap-2.5 transition-colors hover:text-white"
                >
                  <svg
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-accent"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <rect x="2" y="4" width="20" height="16" rx="2" />
                    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                  </svg>
                  <span className="break-all">nareshcodes@gmail.com</span>
                </a>
              </li>
              <li>
                <a
                  href="tel:+9779860601693"
                  className="inline-flex items-center gap-2.5 transition-colors hover:text-white"
                >
                  <svg
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-accent"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                  </svg>
                  <span>9860601693</span>
                </a>
              </li>
              <li className="inline-flex items-center gap-2.5">
                <svg
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-accent"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
                <span>{t("location")}</span>
              </li>
            </ul>
          </div>

          {/* Privacy Policy */}
          <div id="privacy" className="scroll-mt-24 lg:col-span-2">
            <h3 className="text-sm font-bold tracking-wide text-white">
              {t("privacyTitle")}
            </h3>
            <p className="mt-3 text-xs leading-relaxed text-emerald-100/75">
              {t("privacyBody")}
            </p>
            <Link
              href="/privacy"
              className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 transition-colors hover:text-white"
            >
              <span>{t("readPolicy")}</span>
              <span aria-hidden="true">→</span>
            </Link>
          </div>

          {/* Terms */}
          <div id="terms" className="scroll-mt-24 lg:col-span-2">
            <h3 className="text-sm font-bold tracking-wide text-white">
              {t("termsTitle")}
            </h3>
            <p className="mt-3 text-xs leading-relaxed text-emerald-100/75">
              {t("termsBody")}
            </p>
            <Link
              href="/terms"
              className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 transition-colors hover:text-white"
            >
              <span>{t("readTerms")}</span>
              <span aria-hidden="true">→</span>
            </Link>
          </div>

          {/* Social Links */}
          <div id="social" className="scroll-mt-24 lg:col-span-2">
            <h3 className="text-sm font-bold tracking-wide text-white">
              {t("socialTitle")}
            </h3>
            <p className="mt-3 text-xs leading-relaxed text-emerald-100/75">
              {t("socialBody")}
            </p>
            <div className="mt-3.5 flex items-center gap-2.5">
              <a
                href="https://www.facebook.com/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
                title="Facebook"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-emerald-100 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#1877F2]/60 hover:bg-[#1877F2] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
              >
                <svg
                  aria-hidden="true"
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  <path d="M13.5 22v-8.2h2.75l.41-3.2H13.5V8.56c0-.93.26-1.56 1.59-1.56h1.7V4.14A22.7 22.7 0 0 0 14.32 4c-2.45 0-4.12 1.5-4.12 4.24v2.36H7.44v3.2h2.76V22h3.3Z" />
                </svg>
              </a>

              <a
                href="https://www.instagram.com/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                title="Instagram"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-emerald-100 transition-all duration-200 hover:-translate-y-0.5 hover:border-pink-400/60 hover:bg-gradient-to-tr hover:from-[#f58529] hover:via-[#dd2a7b] hover:to-[#8134af] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
              >
                <svg
                  aria-hidden="true"
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                </svg>
              </a>

              <a
                href="https://wa.me/9779860601693"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="WhatsApp"
                title="WhatsApp"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/10 text-emerald-100 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#25D366]/60 hover:bg-[#25D366] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
              >
                <svg
                  aria-hidden="true"
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  <path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.69.62.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35ZM12.05 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.9-9.88 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 0 1 2.89 6.99c0 5.45-4.44 9.88-9.89 9.88Zm8.41-18.3A11.82 11.82 0 0 0 12.04 0C5.49 0 .16 5.33.16 11.88c0 2.09.55 4.14 1.59 5.94L.06 24l6.33-1.66a11.87 11.87 0 0 0 5.65 1.44h.01c6.55 0 11.88-5.33 11.88-11.88 0-3.17-1.24-6.16-3.47-8.4Z" />
                </svg>
              </a>
            </div>
          </div>
        </div>

        <div className="mt-10 border-t border-white/10 pt-6 text-center text-xs text-emerald-200/60">
          {t("copyright")}
        </div>
      </div>
    </footer>
  );
}
