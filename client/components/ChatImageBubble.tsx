"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { fetchProtectedDocumentBlob, getChatMessageImageUrl } from "@/lib/api";

export function ChatImageBubble({
  bookingId,
  messageId,
  imageName,
  hasImage = true,
  isMine,
}: {
  bookingId: string;
  messageId: string;
  imageName?: string | null;
  hasImage?: boolean;
  isMine: boolean;
}) {
  const t = useTranslations("chatImageBubble");
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);

  const url = getChatMessageImageUrl(bookingId, messageId);
  const alt = imageName || t("altDefault");

  useEffect(() => {
    if (!hasImage) return;
    let active = true;
    let createdUrl: string | null = null;

    fetchProtectedDocumentBlob(url)
      .then(({ blobUrl: nextUrl }) => {
        if (!active) {
          URL.revokeObjectURL(nextUrl);
          return;
        }
        createdUrl = nextUrl;
        setBlobUrl(nextUrl);
        setFailed(false);
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [url, hasImage]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!hasImage || failed) {
    return (
      <div
        className={`flex h-28 w-48 flex-col items-center justify-center gap-1 rounded-xl border text-center text-[11px] ${
          isMine
            ? "border-white/25 bg-white/10 text-emerald-50"
            : "border-border bg-surface-tint/60 text-muted"
        }`}
      >
        <span>{t("previewUnavailable")}</span>
      </div>
    );
  }

  if (!blobUrl) {
    return (
      <div
        aria-label={t("loadingAria")}
        className={`h-40 w-56 animate-pulse rounded-xl ${
          isMine ? "bg-white/20" : "bg-surface-tint/80"
        }`}
      />
    );
  }

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group relative block cursor-pointer overflow-hidden rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        title={t("viewTitle")}
        aria-label={t("viewAria", { alt })}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={blobUrl}
          alt={alt}
          className="max-h-60 max-w-[260px] rounded-xl object-cover transition-transform duration-200 group-hover:scale-[1.02]"
        />
        <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center bg-gradient-to-t from-black/65 via-black/30 to-transparent px-2.5 pb-2 pt-6 text-[11px] font-semibold text-white opacity-0 transition-opacity group-hover:opacity-100">
          {t("clickToView")}
        </span>
      </button>

      <div className="flex items-center justify-between gap-3 px-0.5 text-[11px]">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`cursor-pointer font-semibold underline-offset-2 hover:underline ${
            isMine ? "text-emerald-50/90 hover:text-white" : "text-primary"
          }`}
        >
          {t("viewFull")}
        </button>
        <a
          href={blobUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex items-center gap-1 font-semibold underline-offset-2 hover:underline ${
            isMine ? "text-emerald-50/90 hover:text-white" : "text-primary"
          }`}
        >
          <span>{t("openInTab")}</span>
          <svg
            aria-hidden="true"
            className="h-3 w-3"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M15 3h6v6" />
            <path d="M10 14 21 3" />
            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
          </svg>
        </a>
      </div>

      {open &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={alt}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-[2px]"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[92vh] max-w-[92vw] flex-col overflow-hidden rounded-2xl border border-border bg-surface-solid shadow-2xl"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-tint/45 px-4 py-2.5">
                <p className="max-w-[240px] truncate text-xs font-semibold text-foreground sm:max-w-sm">
                  {alt}
                </p>
                <div className="flex items-center gap-2">
                  <a
                    href={blobUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-agri btn-agri-outline inline-flex items-center gap-1.5 border border-primary/30 bg-surface-solid px-3.5 py-1.5 text-xs font-semibold text-primary hover:bg-surface-tint"
                  >
                    <span>{t("openInTabTitle")}</span>
                    <svg
                      aria-hidden="true"
                      className="h-3.5 w-3.5"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M15 3h6v6" />
                      <path d="M10 14 21 3" />
                      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                    </svg>
                  </a>
                  <a
                    href={blobUrl}
                    download={alt}
                    className="btn-agri btn-agri-outline inline-flex items-center gap-1 border border-border bg-surface-solid px-3.5 py-1.5 text-xs font-semibold text-foreground hover:bg-surface-tint"
                  >
                    {t("download")}
                  </a>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    aria-label={t("closeAria")}
                    className="btn-agri inline-flex h-8 w-8 items-center justify-center rounded-full border border-border bg-surface-solid text-base font-semibold leading-none text-foreground hover:bg-surface-tint"
                  >
                    ×
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-center overflow-auto bg-soil/5 p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={blobUrl}
                  alt={alt}
                  className="max-h-[78vh] max-w-[88vw] rounded-xl object-contain"
                />
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
