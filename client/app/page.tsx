import Image from "next/image";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Footer } from "@/components/Footer";
import { HeroAiInput } from "@/components/HeroAiInput";
import { Navbar } from "@/components/Navbar";

export default async function Home() {
  const t = await getTranslations("home");

  const steps = [
    {
      number: "1",
      title: t("steps.s1Title"),
      description: t("steps.s1Desc"),
      icon: (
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
          <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z" />
          <circle cx="12" cy="13" r="3" />
        </svg>
      ),
    },
    {
      number: "2",
      title: t("steps.s2Title"),
      description: t("steps.s2Desc"),
      icon: (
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
          <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3L12 3Z" />
        </svg>
      ),
    },
    {
      number: "3",
      title: t("steps.s3Title"),
      description: t("steps.s3Desc"),
      icon: (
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
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
      ),
    },
    {
      number: "4",
      title: t("steps.s4Title"),
      description: t("steps.s4Desc"),
      icon: (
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
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      ),
    },
  ];

  const testimonials = [
    {
      name: t("testimonials.t1Name"),
      initials: "RT",
      avatarClass: "bg-gradient-to-br from-[#2a7d4a] to-[#16442a] text-[#eef7ed]",
      location: t("testimonials.t1Location"),
      quote: t("testimonials.t1Quote"),
    },
    {
      name: t("testimonials.t2Name"),
      initials: "SG",
      avatarClass: "bg-gradient-to-br from-[#4d8f58] to-[#285936] text-[#f4f9f1]",
      location: t("testimonials.t2Location"),
      quote: t("testimonials.t2Quote"),
    },
    {
      name: t("testimonials.t3Name"),
      initials: "BY",
      avatarClass: "bg-gradient-to-br from-[#c98e2c] to-[#875815] text-[#fdfaf2]",
      location: t("testimonials.t3Location"),
      quote: t("testimonials.t3Quote"),
    },
  ];

  return (
    <div className="agri-contour-bg flex min-h-screen flex-col text-foreground">
      <Navbar />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-20 pt-10 sm:px-6 sm:pt-12 lg:px-8">
        {/* Hero Section: Left heading + AI Input, Right large image */}
        <section className="grid items-stretch gap-8 lg:grid-cols-[minmax(340px,435px)_1fr] lg:gap-10">
          <div className="flex flex-col justify-center gap-5">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-surface-solid/80 px-3.5 py-1 text-xs font-semibold text-primary shadow-xs backdrop-blur-xs">
                <svg
                  aria-hidden="true"
                  className="h-3.5 w-3.5 text-accent"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                >
                  <path d="M17 8C8 10 5.9 16.17 3.82 21.34l1.89.66.95-2.3c.48.17.98.3 1.34.3C19 20 22 3 22 3c-1 2-8 2.25-13 3.25S2 11.5 2 13.5s1.75 3.75 1.75 3.75C7 8 17 8 17 8Z" />
                </svg>
                {t("badge")}
              </span>

              <h1 className="mt-3.5 text-3xl font-extrabold leading-tight tracking-tight text-foreground sm:text-[2.5rem]">
                {t("titleLine1")}
                <br />
                <span className="bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
                  {t("titleLine2")}
                </span>
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-muted sm:text-base">
                {t("subtitle")}
              </p>
            </div>

            <HeroAiInput />
          </div>

          <div className="group relative min-h-[340px] overflow-hidden rounded-[2rem] border border-white/70 bg-surface-tint shadow-[0_24px_60px_-24px_rgba(20,58,36,0.4)] ring-1 ring-primary/10 sm:min-h-[440px] lg:min-h-full">
            <Image
              src="/images/hero-farm.jpg"
              alt={t("heroImageAlt")}
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 55vw"
              className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#122f1f]/30 via-transparent to-transparent" />
          </div>
        </section>

        {/* How it works? */}
        <section id="about" className="mt-24 scroll-mt-24">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-widest text-accent">
                {t("howItWorksLabel")}
              </span>
              <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
                {t("howItWorksTitle")}
              </h2>
            </div>
          </div>

          <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((step) => (
              <div
                key={step.number}
                className="agri-card group flex flex-col gap-3 rounded-3xl p-5 transition-all duration-200 hover:-translate-y-1 hover:border-accent/40 hover:shadow-[0_20px_40px_-20px_rgba(27,94,56,0.38)] active:scale-[0.98]"
              >
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-surface-tint to-[#d3ebd0] text-primary shadow-xs transition-transform duration-200 group-hover:scale-105">
                    {step.icon}
                  </span>
                  <h3 className="text-base font-bold text-foreground">
                    {step.title}
                  </h3>
                </div>
                <p className="text-sm leading-relaxed text-muted">
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* What Farmers Say? */}
        <section className="mt-24">
          <div className="text-center sm:text-left">
            <span className="text-xs font-semibold uppercase tracking-widest text-accent">
              {t("storiesLabel")}
            </span>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
              {t("storiesTitle")}
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {testimonials.map((item) => (
              <article
                key={item.initials}
                className="agri-card flex flex-col items-center rounded-3xl px-6 py-8 text-center transition-all duration-200 hover:-translate-y-1 hover:border-accent/40 hover:shadow-[0_20px_40px_-20px_rgba(27,94,56,0.35)]"
              >
                <div
                  aria-hidden="true"
                  className={`flex h-24 w-24 items-center justify-center rounded-full border-4 border-white text-2xl font-bold tracking-wide shadow-md ring-2 ring-accent/20 ${item.avatarClass}`}
                >
                  {item.initials}
                </div>

                <div
                  aria-label={t("fiveStarsLabel")}
                  className="mt-4 flex items-center gap-1 text-harvest"
                >
                  {Array.from({ length: 5 }).map((_, idx) => (
                    <svg
                      key={idx}
                      aria-hidden="true"
                      className="h-4 w-4 fill-current"
                      viewBox="0 0 20 20"
                    >
                      <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.286 3.96a1 1 0 0 0 .95.69h4.162c.969 0 1.371 1.24.588 1.81l-3.367 2.447a1 1 0 0 0-.364 1.118l1.286 3.96c.3.921-.755 1.688-1.54 1.118l-3.367-2.447a1 1 0 0 0-1.175 0l-3.367 2.447c-.784.57-1.838-.197-1.539-1.118l1.285-3.96a1 1 0 0 0-.363-1.118L2.063 9.387c-.783-.57-.38-1.81.588-1.81h4.162a1 1 0 0 0 .95-.69l1.286-3.96Z" />
                    </svg>
                  ))}
                </div>

                <p className="mt-3 text-sm leading-relaxed text-muted">
                  &ldquo;{item.quote}&rdquo;
                </p>

                <div className="mt-4">
                  <p className="text-sm font-bold text-foreground">
                    {item.name}
                  </p>
                  <p className="text-xs font-medium text-primary/80">
                    {item.location}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Technician CTA Banner */}
        <section id="technicians" className="mt-24 scroll-mt-24">
          <div className="agri-banner-bg relative overflow-hidden rounded-[2rem] border border-white/20 px-6 py-14 text-center text-white shadow-[0_24px_60px_-24px_rgba(20,58,36,0.65)] sm:px-10 sm:py-16">
            <div className="pointer-events-none absolute -left-16 -top-16 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
            <div className="pointer-events-none absolute -bottom-20 -right-16 h-56 w-56 rounded-full bg-harvest/25 blur-3xl" />

            <div className="relative z-10">
              <span className="inline-flex items-center rounded-full border border-white/25 bg-white/10 px-4 py-1 text-xs font-semibold tracking-wide text-emerald-50 backdrop-blur-xs">
                {t("techBannerBadge")}
              </span>
              <h2 className="mt-4 text-2xl font-extrabold tracking-tight sm:text-4xl">
                {t("techBannerTitle")}
              </h2>
              <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-emerald-100 sm:text-base">
                {t("techBannerDesc")}
              </p>
              <div className="mt-7">
                <Link
                  href="/signup?role=technician"
                  className="btn-agri btn-agri-outline inline-flex items-center justify-center gap-2 bg-white px-8 py-3.5 text-sm font-bold text-primary shadow-lg hover:bg-[#f4f9f1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
                >
                  <span>{t("techBannerCta")}</span>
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
                    <path d="M5 12h14" />
                    <path d="m12 5 7 7-7 7" />
                  </svg>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Grounded Soil-Forest Footer */}
      <Footer />
    </div>
  );
}
