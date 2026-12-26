"use client";

import { useEffect, useState } from "react";
import { fetchProtectedDocumentBlob } from "@/lib/api";

export function ProtectedImage({
  url,
  alt,
  hasFile = true,
  className = "",
  fallbackText = "Image preview unavailable (submitted before image storage was enabled).",
  onLoaded,
}: {
  url: string;
  alt: string;
  hasFile?: boolean;
  className?: string;
  fallbackText?: string;
  onLoaded?: (blobUrl: string) => void;
}) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!hasFile) return;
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
        onLoaded?.(nextUrl);
      })
      .catch(() => {
        if (active) {
          setFailed(true);
        }
      });

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [url, hasFile, onLoaded]);

  if (!hasFile || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-1.5 bg-surface-tint/60 p-4 text-center text-xs text-muted ${className}`}
      >
        <svg
          aria-hidden="true"
          className="h-7 w-7 text-primary/40"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        >
          <rect x="3" y="3" width="18" height="18" rx="3" />
          <circle cx="8.5" cy="8.5" r="1.5" />
          <path d="m21 15-5-5L5 21" />
        </svg>
        <span className="max-w-[240px]">{fallbackText}</span>
      </div>
    );
  }

  if (!blobUrl) {
    return (
      <div
        aria-label={`Loading ${alt}`}
        className={`animate-pulse bg-surface-tint/70 ${className}`}
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={blobUrl} alt={alt} className={className} />
  );
}
