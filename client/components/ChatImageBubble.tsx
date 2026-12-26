"use client";

import { useEffect, useState } from "react";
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
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);

  const url = getChatMessageImageUrl(bookingId, messageId);
  const alt = imageName || "Shared consultation photo";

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
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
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
        <span>Image preview unavailable</span>
      </div>
    );
  }

  if (!blobUrl) {
    return (
      <div
        aria-label="Loading image"
        className={`h-40 w-56 animate-pulse rounded-xl ${
          isMine ? "bg-white/20" : "bg-surface-tint/80"
        }`}
      />
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group relative block overflow-hidden rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        title="Click to view full image"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={blobUrl}
          alt={alt}
          className="max-h-60 max-w-[260px] rounded-xl object-cover transition-transform group-hover:scale-[1.02]"
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={alt}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-h-[90vh] max-w-[90vw] overflow-hidden rounded-2xl bg-surface-solid p-2 shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close image preview"
              className="btn-agri absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface-solid/95 text-foreground shadow-md hover:bg-surface-tint"
            >
              ×
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={blobUrl}
              alt={alt}
              className="max-h-[82vh] max-w-[85vw] rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </>
  );
}
