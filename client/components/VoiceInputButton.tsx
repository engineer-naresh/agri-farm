"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ApiError, transcribeAiAudioApi } from "@/lib/api";

const MAX_RECORDING_SECONDS = 60;
const MAX_AUDIO_BYTES = 5 * 1024 * 1024;
const PREFERRED_AUDIO_MIME_TYPES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/ogg;codecs=opus",
  "audio/mp4",
];

interface SpeechRecognitionResultAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  0: SpeechRecognitionResultAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

interface WindowWithSpeechRecognition extends Window {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as WindowWithSpeechRecognition;
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

function pickAudioMimeType(): string {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return "";
  }
  for (const mime of PREFERRED_AUDIO_MIME_TYPES) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return "";
}

function readBlobAsDataUrl(blob: Blob): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === "string" ? reader.result : null);
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

function subscribeNoop() {
  return () => {};
}

function checkVoiceInputSupport(mode: "gemini" | "browser"): boolean {
  if (typeof window === "undefined") return false;
  return mode === "browser"
    ? Boolean(getSpeechRecognitionCtor())
    : typeof navigator !== "undefined" &&
        Boolean(navigator.mediaDevices?.getUserMedia) &&
        typeof MediaRecorder !== "undefined";
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

export interface VoiceInputButtonProps {
  mode: "gemini" | "browser";
  onTranscript: (text: string) => void;
  onError?: (message: string | null) => void;
  disabled?: boolean;
  compact?: boolean;
  className?: string;
}

export function VoiceInputButton({
  mode,
  onTranscript,
  onError,
  disabled = false,
  compact = false,
  className = "",
}: VoiceInputButtonProps) {
  const t = useTranslations("voiceInput");
  const locale = useLocale();
  const language: "ne" | "en" = locale === "en" ? "en" : "ne";

  const isSupported = useSyncExternalStore(
    subscribeNoop,
    () => checkVoiceInputSupport(mode),
    () => false
  );
  const [status, setStatus] = useState<"idle" | "recording" | "transcribing">("idle");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const cancelTranscriptionRef = useRef(false);
  const onTranscriptRef = useRef(onTranscript);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
    onErrorRef.current = onError;
  }, [onTranscript, onError]);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      cancelTranscriptionRef.current = true;
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
        recognitionRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      mediaRecorderRef.current = null;
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
      }
    };
  }, [mode]);

  function clearTimer() {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  function releaseMediaStream() {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  }

  function reportError(message: string | null) {
    if (!mountedRef.current) return;
    onErrorRef.current?.(message);
  }

  function startBrowserRecognition() {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      reportError(t("errFailed"));
      return;
    }

    reportError(null);
    let heardSpeech = false;

    try {
      const recognition = new Ctor();
      recognition.lang = language === "en" ? "en-US" : "ne-NP";
      recognition.continuous = true;
      recognition.interimResults = false;

      recognition.onresult = (event) => {
        const parts: string[] = [];
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          if (result?.isFinal) {
            const transcript = result[0]?.transcript?.trim() ?? "";
            if (transcript) {
              parts.push(transcript);
            }
          }
        }
        if (parts.length > 0) {
          heardSpeech = true;
          onTranscriptRef.current(parts.join(" "));
        }
      };

      recognition.onerror = (event) => {
        if (!mountedRef.current) return;
        const code = event.error;
        if (code === "aborted") return;
        if (code === "not-allowed" || code === "service-not-allowed") {
          reportError(t("errPermissionDenied"));
        } else if (code === "audio-capture") {
          reportError(t("errNoMic"));
        } else if (code === "no-speech") {
          if (!heardSpeech) {
            reportError(t("errNoSpeech"));
          }
        } else {
          reportError(t("errFailed"));
        }
      };

      recognition.onend = () => {
        clearTimer();
        recognitionRef.current = null;
        if (mountedRef.current) {
          setStatus("idle");
          setElapsedSeconds(0);
        }
      };

      recognitionRef.current = recognition;
      setElapsedSeconds(0);
      setStatus("recording");
      recognition.start();

      timerRef.current = window.setInterval(() => {
        setElapsedSeconds((prev) => {
          const next = prev + 1;
          if (next >= MAX_RECORDING_SECONDS) {
            try {
              recognitionRef.current?.stop();
            } catch {
              // ignore
            }
            return MAX_RECORDING_SECONDS;
          }
          return next;
        });
      }, 1000);
    } catch {
      clearTimer();
      recognitionRef.current = null;
      setStatus("idle");
      reportError(t("errFailed"));
    }
  }

  async function startGeminiRecording() {
    reportError(null);
    cancelTranscriptionRef.current = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      const preferredMime = pickAudioMimeType();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        clearTimer();
        releaseMediaStream();
        mediaRecorderRef.current = null;
        if (mountedRef.current) {
          setStatus("idle");
          setElapsedSeconds(0);
          reportError(t("errFailed"));
        }
      };

      recorder.onstop = async () => {
        clearTimer();
        const recordedMime = recorder.mimeType || preferredMime || "audio/webm";
        const chunks = audioChunksRef.current;
        audioChunksRef.current = [];
        mediaRecorderRef.current = null;
        releaseMediaStream();

        if (!mountedRef.current || cancelTranscriptionRef.current) return;

        const blob = new Blob(chunks, { type: recordedMime });
        if (blob.size === 0) {
          setStatus("idle");
          setElapsedSeconds(0);
          reportError(t("errNoSpeech"));
          return;
        }
        if (blob.size > MAX_AUDIO_BYTES) {
          setStatus("idle");
          setElapsedSeconds(0);
          reportError(t("errTooLarge"));
          return;
        }

        setStatus("transcribing");
        try {
          const dataUrl = await readBlobAsDataUrl(blob);
          if (!mountedRef.current || cancelTranscriptionRef.current) return;
          if (!dataUrl) {
            reportError(t("errFailed"));
            return;
          }

          const res = await transcribeAiAudioApi({
            audioDataUrl: dataUrl,
            language,
          });
          if (!mountedRef.current || cancelTranscriptionRef.current) return;

          const clean = res.transcript.trim();
          if (!clean) {
            reportError(t("errNoSpeech"));
            return;
          }
          onTranscriptRef.current(clean);
        } catch (err: unknown) {
          if (!mountedRef.current || cancelTranscriptionRef.current) return;
          if (err instanceof ApiError) {
            reportError(err.message);
          } else {
            reportError(t("errFailed"));
          }
        } finally {
          if (mountedRef.current) {
            setStatus("idle");
            setElapsedSeconds(0);
          }
        }
      };

      setElapsedSeconds(0);
      setStatus("recording");
      recorder.start();

      timerRef.current = window.setInterval(() => {
        setElapsedSeconds((prev) => {
          const next = prev + 1;
          if (next >= MAX_RECORDING_SECONDS) {
            if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
              mediaRecorderRef.current.stop();
            }
            return MAX_RECORDING_SECONDS;
          }
          return next;
        });
      }, 1000);
    } catch (err: unknown) {
      clearTimer();
      releaseMediaStream();
      mediaRecorderRef.current = null;
      setStatus("idle");
      setElapsedSeconds(0);

      const errName = err instanceof DOMException ? err.name : "";
      if (errName === "NotAllowedError" || errName === "PermissionDeniedError") {
        reportError(t("errPermissionDenied"));
      } else if (errName === "NotFoundError" || errName === "DevicesNotFoundError") {
        reportError(t("errNoMic"));
      } else {
        reportError(t("errFailed"));
      }
    }
  }

  function stopActiveInput() {
    clearTimer();
    if (mode === "browser") {
      try {
        recognitionRef.current?.stop();
      } catch {
        setStatus("idle");
        setElapsedSeconds(0);
      }
      return;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
    } else {
      releaseMediaStream();
      setStatus("idle");
      setElapsedSeconds(0);
    }
  }

  function handleClick() {
    if (status === "transcribing" || disabled) return;
    if (status === "recording") {
      stopActiveInput();
      return;
    }
    if (mode === "browser") {
      startBrowserRecognition();
    } else {
      void startGeminiRecording();
    }
  }

  if (!isSupported) return null;

  const isRecording = status === "recording";
  const isTranscribing = status === "transcribing";

  const toneClasses = isRecording
    ? "border-red-300 bg-red-50 text-red-700 hover:bg-red-100"
    : isTranscribing
      ? "border-primary/25 bg-surface-tint text-primary opacity-80"
      : "border-primary/25 bg-surface-tint text-primary hover:border-primary/50 hover:bg-primary/10";

  const sizeClasses = compact
    ? "h-10 px-3 text-xs"
    : "px-3 py-1.5 text-xs";

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled || isTranscribing}
      aria-label={isRecording ? t("stopAria") : t("startAria")}
      aria-pressed={isRecording}
      className={`btn-agri inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/35 ${toneClasses} ${sizeClasses} ${className}`}
    >
      {isTranscribing ? (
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
      ) : isRecording ? (
        <>
          <span className="h-2 w-2 animate-pulse rounded-full bg-red-600" aria-hidden="true" />
          <svg
            aria-hidden="true"
            className="h-3 w-3 fill-current"
            viewBox="0 0 24 24"
          >
            <rect x="6" y="6" width="12" height="12" rx="2" />
          </svg>
        </>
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
          <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
          <line x1="12" x2="12" y1="19" y2="22" />
        </svg>
      )}
      <span>
        {isTranscribing
          ? t("transcribing")
          : isRecording
            ? `${compact ? "" : `${t("stop")} · `}${formatDuration(elapsedSeconds)}`
            : t("start")}
      </span>
    </button>
  );
}
