import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Footer } from "@/components/Footer";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "Privacy Policy — AgriFarm",
  description:
    "Learn how AgriFarm (Agro Clinic) collects, uses, and protects your account information, crop photos, and consultation data.",
};

export default async function PrivacyPolicyPage() {
  const t = await getTranslations("privacy");
  const tc = await getTranslations("common");

  const sections = [
    { title: t("sections.s1Title"), body: t("sections.s1Body") },
    { title: t("sections.s2Title"), body: t("sections.s2Body") },
    { title: t("sections.s3Title"), body: t("sections.s3Body") },
    { title: t("sections.s4Title"), body: t("sections.s4Body") },
    { title: t("sections.s5Title"), body: t("sections.s5Body") },
    { title: t("sections.s6Title"), body: t("sections.s6Body") },
  ];

  return (
    <div className="agri-contour-bg flex min-h-screen flex-col text-foreground">
      <Navbar />

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="btn-agri btn-agri-outline inline-flex items-center gap-1.5 border border-border bg-surface-solid/90 px-4 py-1.5 text-xs font-semibold text-muted hover:border-primary/40 hover:bg-surface-tint hover:text-primary"
        >
          <span aria-hidden="true">←</span>
          <span>{tc("backToHome")}</span>
        </Link>

        <article className="agri-card mt-6 rounded-[2rem] p-6 sm:p-10">
          <span className="text-xs font-semibold uppercase tracking-widest text-accent">
            {t("badge")}
          </span>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
            {t("title")}
          </h1>
          <p className="mt-2 text-sm text-muted">
            {t("updated")}
          </p>
          <p className="mt-4 text-sm leading-relaxed text-muted sm:text-base">
            {t("intro")}
          </p>

          <div className="mt-8 space-y-6">
            {sections.map((section) => (
              <section
                key={section.title}
                className="border-t border-border pt-6 first:border-t-0 first:pt-0"
              >
                <h2 className="text-lg font-bold text-foreground">
                  {section.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  {section.body}
                </p>
              </section>
            ))}
          </div>
        </article>
      </main>

      <Footer />
    </div>
  );
}
