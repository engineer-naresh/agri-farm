"use client";

import { useTranslations } from "next-intl";
import { ChangeEvent, FormEvent, ReactNode, useRef, useState } from "react";

const ALLOWED_IMAGE_TYPES = new Set(["image/png", "image/jpeg"]);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_CHAT_IMAGES = 5;

export interface PendingChatImage {
  id: string;
  name: string;
  dataUrl: string;
}

export interface ChatSendResult {
  ok: boolean;
  remainingImages: PendingChatImage[];
}

function readFileAsDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === "string" ? reader.result : null);
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

function createImageId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function ChatComposer({
  disabled,
  disabledReason,
  disabledAction,
  sending,
  placeholder,
  ariaLabel,
  onSend,
  onValidationError,
}: {
  disabled: boolean;
  disabledReason?: string;
  disabledAction?: ReactNode;
  sending: boolean;
  placeholder: string;
  ariaLabel: string;
  onSend: (payload: {
    content: string;
    images: PendingChatImage[];
  }) => Promise<ChatSendResult>;
  onValidationError: (message: string | null) => void;
}) {
  const t = useTranslations("chatComposer");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [draftText, setDraftText] = useState("");
  const [pendingImages, setPendingImages] = useState<PendingChatImage[]>([]);

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;

    onValidationError(null);

    const remainingSlots = MAX_CHAT_IMAGES - pendingImages.length;
    if (remainingSlots <= 0) {
      onValidationError(t("errMaxImages", { max: MAX_CHAT_IMAGES }));
      return;
    }

    const errors: string[] = [];
    const validFiles: File[] = [];
    for (const file of files) {
      if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
        errors.push(t("errOnlyPngJpeg", { name: file.name }));
        continue;
      }
      if (file.size <= 0 || file.size > MAX_IMAGE_BYTES) {
        errors.push(t("errMaxSize", { name: file.name }));
        continue;
      }
      if (validFiles.length >= remainingSlots) {
        errors.push(t("errMaxAttach", { max: MAX_CHAT_IMAGES }));
        break;
      }
      validFiles.push(file);
    }

    if (validFiles.length > 0) {
      const loaded = await Promise.all(
        validFiles.map(async (file) => {
          const dataUrl = await readFileAsDataUrl(file);
          if (!dataUrl) return null;
          return {
            id: createImageId(),
            name: file.name,
            dataUrl,
          };
        })
      );
      const nextItems = loaded.filter(
        (item): item is PendingChatImage => item !== null
      );
      if (nextItems.length > 0) {
        setPendingImages((prev) => [...prev, ...nextItems].slice(0, MAX_CHAT_IMAGES));
      }
    }

    if (errors.length > 0) {
      onValidationError(errors[0] ?? null);
    }
  }

  function handleRemoveImage(id: string) {
    setPendingImages((prev) => prev.filter((item) => item.id !== id));
    onValidationError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || sending) return;

    const trimmed = draftText.trim();
    if (!trimmed && pendingImages.length === 0) return;

    const result = await onSend({ content: trimmed, images: pendingImages });
    setPendingImages(result.remainingImages);
    if (result.ok) {
      setDraftText("");
    }
  }

  if (disabled) {
    return (
      <div className="border-t border-border bg-background/80 px-5 py-3.5 text-center">
        <div className="flex flex-wrap items-center justify-center gap-3">
          <p className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-1.5 text-xs font-semibold text-emerald-800">
            <svg
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="3" y="11" width="18" height="11" rx="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
            <span>
              {disabledReason ?? t("disabledDefault")}
            </span>
          </p>
          {disabledAction}
        </div>
      </div>
    );
  }

  const imageCount = pendingImages.length;
  const canSend = Boolean(draftText.trim() || imageCount > 0) && !sending;

  return (
    <div className="border-t border-border bg-surface-solid p-3.5">
      {imageCount > 0 && (
        <div className="mb-2.5 rounded-2xl border border-accent/35 bg-surface-tint/60 p-2.5">
          <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
            <p className="text-[11px] font-semibold text-primary">
              {imageCount === 1
                ? t("selectedOne", { count: imageCount, max: MAX_CHAT_IMAGES })
                : t("selectedMany", { count: imageCount, max: MAX_CHAT_IMAGES })}
              <span className="ml-1 font-normal text-muted">
                {t("captionHint")}
              </span>
            </p>
            {imageCount > 1 && (
              <button
                type="button"
                onClick={() => {
                  setPendingImages([]);
                  onValidationError(null);
                }}
                disabled={sending}
                className="btn-agri px-2 py-0.5 text-[11px] font-semibold text-muted hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
              >
                {t("clearAll")}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
            {pendingImages.map((img) => (
              <div
                key={img.id}
                className="relative shrink-0"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.dataUrl}
                  alt={img.name}
                  title={img.name}
                  className="h-16 w-16 rounded-xl border border-border object-cover"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveImage(img.id)}
                  disabled={sending}
                  aria-label={t("removeAria", { name: img.name })}
                  className="absolute -right-1.5 -top-1.5 inline-flex h-5 w-5 items-center justify-center rounded-full border border-border bg-surface-solid text-xs font-bold leading-none text-muted shadow-xs hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg"
          multiple
          onChange={handleFileChange}
          className="sr-only"
          aria-label={t("attachAria")}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={sending || imageCount >= MAX_CHAT_IMAGES}
          title={t("shareTitle", { max: MAX_CHAT_IMAGES })}
          aria-label={t("shareAria")}
          className="btn-agri btn-agri-outline inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-border bg-background/85 text-primary hover:border-primary/40 hover:bg-surface-tint disabled:opacity-60"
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
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <circle cx="8.5" cy="8.5" r="1.5" />
            <path d="m21 15-5-5L5 21" />
          </svg>
        </button>

        <input
          type="text"
          value={draftText}
          onChange={(e) => setDraftText(e.target.value)}
          placeholder={
            imageCount > 0 ? t("captionPlaceholder") : placeholder
          }
          aria-label={ariaLabel}
          className="min-w-0 flex-1 rounded-full border border-border bg-background/85 px-4 py-2.5 text-sm text-foreground placeholder:text-muted/70 outline-none focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
        />

        <button
          type="submit"
          disabled={!canSend}
          className="btn-agri btn-agri-primary shrink-0 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
        >
          {sending
            ? "..."
            : imageCount > 1
              ? t("sendCount", { count: imageCount })
              : t("send")}
        </button>
      </form>
    </div>
  );
}
