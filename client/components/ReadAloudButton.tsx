"use client";

import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { speakAiTextApi } from "@/lib/api";

let activeStopCallback: (() => void) | null = null;

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

function findMatchingVoice(language: "ne" | "en"): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return null;
  }
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return null;
  const prefix = language === "ne" ? "ne" : "en";
  return (
    voices.find((v) => v.lang.toLowerCase() === (language === "ne" ? "ne-np" : "en-us")) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(prefix)) ??
    null
  );
}

export interface ReadAloudButtonProps {
  text: string;
  onError?: (message: string | null) => void;
  compact?: boolean;
  className?: string;
}

export function ReadAloudButton({
  text,
  onError,
  compact = false,
  className = "",
}: ReadAloudButtonProps) {
  const t = useTranslations("readAloud");
  const locale = useLocale();
  const language: "ne" | "en" = locale === "en" ? "en" : "ne";

  const [status, setStatus] = useState<"idle" | "loading" | "playing">("idle");

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cacheRef = useRef<{ text: string; url: string } | null>(null);
  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const stopSelfRef = useRef<() => void>(() => {});

  const stopPlayback = useCallback(() => {
    requestIdRef.current += 1;
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    if (activeStopCallback === stopSelfRef.current) {
      activeStopCallback = null;
    }
    if (mountedRef.current) {
      setStatus("idle");
    }
  }, []);

  useEffect(() => {
    stopSelfRef.current = stopPlayback;
  }, [stopPlayback]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestIdRef.current += 1;
      if (audioRef.current) {
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (activeStopCallback === stopSelfRef.current) {
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          window.speechSynthesis.cancel();
        }
        activeStopCallback = null;
      }
      if (cacheRef.current) {
        URL.revokeObjectURL(cacheRef.current.url);
        cacheRef.current = null;
      }
    };
  }, []);

  async function playFromUrl(url: string, reqId: number): Promise<boolean> {
    if (!mountedRef.current || requestIdRef.current !== reqId) return false;
    const audio = new Audio(url);
    audioRef.current = audio;

    audio.onended = () => {
      if (requestIdRef.current !== reqId) return;
      audioRef.current = null;
      if (activeStopCallback === stopSelfRef.current) {
        activeStopCallback = null;
      }
      if (mountedRef.current) setStatus("idle");
    };

    audio.onerror = () => {
      if (requestIdRef.current !== reqId) return;
      audioRef.current = null;
      if (activeStopCallback === stopSelfRef.current) {
        activeStopCallback = null;
      }
      if (mountedRef.current) {
        setStatus("idle");
        onError?.(t("errFailed"));
      }
    };

    await audio.play();
    if (!mountedRef.current || requestIdRef.current !== reqId) {
      audio.pause();
      return false;
    }
    setStatus("playing");
    return true;
  }

  function tryBrowserFallback(cleanText: string, reqId: number): boolean {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return false;
    }
    const voice = findMatchingVoice(language);
    // Avoid garbled Nepali readout when no Nepali system voice is installed.
    if (language === "ne" && !voice) {
      return false;
    }

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = voice?.lang || (language === "ne" ? "ne-NP" : "en-US");
      if (voice) utterance.voice = voice;

      utterance.onend = () => {
        if (requestIdRef.current !== reqId) return;
        if (activeStopCallback === stopSelfRef.current) {
          activeStopCallback = null;
        }
        if (mountedRef.current) setStatus("idle");
      };
      utterance.onerror = () => {
        if (requestIdRef.current !== reqId) return;
        if (activeStopCallback === stopSelfRef.current) {
          activeStopCallback = null;
        }
        if (mountedRef.current) {
          setStatus("idle");
          onError?.(t("errFailed"));
        }
      };

      setStatus("playing");
      window.speechSynthesis.speak(utterance);
      return true;
    } catch {
      return false;
    }
  }

  async function handleClick() {
    onError?.(null);

    if (status === "playing" || status === "loading") {
      stopPlayback();
      return;
    }

    const cleanText = text.trim();
    if (!cleanText) return;

    if (activeStopCallback && activeStopCallback !== stopSelfRef.current) {
      activeStopCallback();
    }
    activeStopCallback = stopSelfRef.current;

    const reqId = requestIdRef.current + 1;
    requestIdRef.current = reqId;

    if (cacheRef.current && cacheRef.current.text === cleanText) {
      try {
        await playFromUrl(cacheRef.current.url, reqId);
        return;
      } catch {
        // Fall through to re-fetch if cached playback failed
      }
    }

    setStatus("loading");
    try {
      const res = await speakAiTextApi({ text: cleanText.slice(0, 4000) });
      if (!mountedRef.current || requestIdRef.current !== reqId) return;

      const blob = base64ToBlob(res.audioBase64, res.mimeType || "audio/wav");
      const url = URL.createObjectURL(blob);

      if (cacheRef.current) {
        URL.revokeObjectURL(cacheRef.current.url);
      }
      cacheRef.current = { text: cleanText, url };

      await playFromUrl(url, reqId);
    } catch {
      if (!mountedRef.current || requestIdRef.current !== reqId) return;
      const spoke = tryBrowserFallback(cleanText, reqId);
      if (!spoke) {
        if (activeStopCallback === stopSelfRef.current) {
          activeStopCallback = null;
        }
        setStatus("idle");
        onError?.(t("errFailed"));
      }
    }
  }

  const isPlaying = status === "playing";
  const isLoading = status === "loading";

  const toneClasses = isPlaying
    ? "border-primary bg-primary text-white hover:bg-primary/90"
    : isLoading
      ? "border-primary/30 bg-surface-tint text-primary opacity-80"
      : "border-primary/25 bg-surface-solid text-primary hover:border-primary/50 hover:bg-surface-tint";

  const sizeClasses = compact
    ? "px-2.5 py-0.5 text-[11px]"
    : "px-3 py-1 text-xs";

  return (
    <button
      type="button"
      onClick={() => void handleClick()}
      aria-label={isPlaying ? t("stopAria") : t("listenAria")}
      aria-pressed={isPlaying}
      className={`btn-agri inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 ${toneClasses} ${sizeClasses} ${className}`}
    >
      {isLoading ? (
        <svg
          aria-hidden="true"
          className="h-3.5 w-3.5 animate-spin"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
        >
          <path d="M12 3a9 9 0 1 0 9 9" strokeLinecap="round" />
        </svg>
      ) : isPlaying ? (
        <svg
          aria-hidden="true"
          className="h-3 w-3 fill-current"
          viewBox="0 0 24 24"
        >
          <rect x="6" y="6" width="12" height="12" rx="2" />
        </svg>
      ) : (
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
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
          <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
          <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
        </svg>
      )}
      <span>
        {isLoading ? t("loading") : isPlaying ? t("stop") : t("listen")}
      </span>
    </button>
  );
}
