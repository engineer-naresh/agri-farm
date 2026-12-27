"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from "react";
import {
  AiChatMessageApiItem,
  AiRequestApiItem,
  ApiError,
  approveAiRequestApi,
  deleteAiRequestApi,
  fetchAiRequestById,
  fetchMyAiRequests,
  getAiRequestImageUrl,
  sendAiFollowUpMessageApi,
} from "@/lib/api";
import { ConfirmDeleteModal, TrashIcon } from "@/components/ConfirmDeleteModal";
import { ProtectedImage } from "@/components/ProtectedImage";
import { VoiceInputButton } from "@/components/VoiceInputButton";
import { ReadAloudButton } from "@/components/ReadAloudButton";

const SEVERITY_BADGES: Record<AiRequestApiItem["severity"], string> = {
  LOW: "border-emerald-300 bg-emerald-50 text-emerald-800",
  MEDIUM: "border-amber-300 bg-amber-50 text-amber-800",
  HIGH: "border-orange-300 bg-orange-50 text-orange-800",
  CRITICAL: "border-red-300 bg-red-50 text-red-700",
  UNKNOWN: "border-border bg-background text-muted",
};

export function FarmerAiResponseView() {
  const t = useTranslations("farmerAiResponse");
  const tc = useTranslations("common");
  const tCrops = useTranslations("crops");
  const locale = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedId = searchParams.get("id");
  const chatEndRef = useRef<HTMLDivElement>(null);

  const [record, setRecord] = useState<AiRequestApiItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);
  const [actionTaken, setActionTaken] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [followUpMessages, setFollowUpMessages] = useState<AiChatMessageApiItem[]>([]);
  const [followUpInput, setFollowUpInput] = useState("");
  const [pendingUserMessage, setPendingUserMessage] = useState<string | null>(null);
  const [isSendingFollowUp, setIsSendingFollowUp] = useState(false);
  const [followUpError, setFollowUpError] = useState<string | null>(null);
  const [audioError, setAudioError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        if (requestedId) {
          const res = await fetchAiRequestById(requestedId);
          if (!active) return;
          setError(null);
          setFollowUpError(null);
          setPendingUserMessage(null);
          setFollowUpInput("");
          setRecord(res.request);
          setFollowUpMessages(res.request.messages ?? []);
        } else {
          const list = await fetchMyAiRequests();
          const latest = list.requests[0];
          if (latest) {
            const detail = await fetchAiRequestById(latest.id);
            if (!active) return;
            setError(null);
            setFollowUpError(null);
            setPendingUserMessage(null);
            setFollowUpInput("");
            setRecord(detail.request);
            setFollowUpMessages(detail.request.messages ?? []);
          } else if (active) {
            setError(null);
            setFollowUpError(null);
            setPendingUserMessage(null);
            setFollowUpInput("");
            setRecord(null);
            setFollowUpMessages([]);
          }
        }
      } catch (err: unknown) {
        if (!active) return;
        setError(
          err instanceof ApiError
            ? err.message
            : t("errLoad")
        );
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [requestedId, t]);

  useEffect(() => {
    if (followUpMessages.length === 0 && !pendingUserMessage) return;
    chatEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [followUpMessages.length, pendingUserMessage]);

  const isSwitchingRecord =
    requestedId !== null && !error && record !== null && record.id !== requestedId;

  if (loading || isSwitchingRecord) {
    return (
      <div className="space-y-4">
        <div className="h-12 w-56 animate-pulse rounded-2xl bg-surface-tint" />
        <div className="h-64 animate-pulse rounded-3xl bg-surface-tint" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-3xl border border-red-200 bg-red-50 p-6 text-sm font-medium text-red-700">
        {error}
      </div>
    );
  }

  if (!record) {
    return (
      <div className="rounded-3xl border border-dashed border-border bg-surface-solid/80 p-10 text-center">
        <h1 className="text-xl font-bold text-foreground">
          {t("emptyTitle")}
        </h1>
        <p className="mt-2 text-sm text-muted">
          {t("emptyDesc")}
        </p>
        <div className="mt-5">
          <Link
            href="/dashboard/farmer"
            className="btn-agri btn-agri-primary inline-flex items-center px-6 py-3 text-sm font-semibold text-white"
          >
            {t("goToDashboard")}
          </Link>
        </div>
      </div>
    );
  }

  const photos = record.images ?? [];
  const safeIdx = Math.min(selectedPhotoIdx, Math.max(photos.length - 1, 0));
  const activePhoto = photos[safeIdx];
  const severityBadge = SEVERITY_BADGES[record.severity] ?? SEVERITY_BADGES.UNKNOWN;
  const severityLabel = t(`severity.${record.severity ?? "UNKNOWN"}`);

  async function handleApprove() {
    if (!record) return;
    setActionTaken(true);
    try {
      await approveAiRequestApi(record.id);
      router.push("/dashboard/farmer/history");
    } catch (err: unknown) {
      setError(
        err instanceof ApiError
          ? err.message
          : t("errApprove")
      );
      setActionTaken(false);
    }
  }

  async function handleConfirmDelete() {
    if (!record) return;
    setDeleting(true);
    try {
      await deleteAiRequestApi(record.id);
      setConfirmDeleteOpen(false);
      router.push("/dashboard/farmer/history");
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : t("errDelete"));
      setConfirmDeleteOpen(false);
      setDeleting(false);
    }
  }

  function handleBookTechnician() {
    if (!record) return;
    router.push(
      `/dashboard/farmer/book-technician?diagnosisId=${encodeURIComponent(record.id)}`
    );
  }

  const maxFollowUps = record.maxFollowUpMessages ?? 2;
  const farmerMessagesSent = followUpMessages.filter(
    (m) => m.sender === "FARMER"
  ).length;
  const remainingFollowUps = Math.max(0, maxFollowUps - farmerMessagesSent);
  const isFollowUpLimitReached = remainingFollowUps <= 0;

  async function submitFollowUp(rawText: string) {
    if (!record || isSendingFollowUp || isFollowUpLimitReached) return;
    const text = rawText.trim();
    if (!text) return;

    setFollowUpError(null);
    setFollowUpInput("");
    setPendingUserMessage(text);
    setIsSendingFollowUp(true);

    try {
      const res = await sendAiFollowUpMessageApi(record.id, {
        message: text,
        language: locale === "en" ? "en" : "ne",
      });
      setFollowUpMessages((prev) => [
        ...prev,
        res.userMessage,
        res.assistantMessage,
      ]);
      setPendingUserMessage(null);
    } catch (err: unknown) {
      setPendingUserMessage(null);
      setFollowUpInput(text);
      setFollowUpError(
        err instanceof ApiError ? err.message : t("chatErrSend")
      );
    } finally {
      setIsSendingFollowUp(false);
    }
  }

  function handleFollowUpSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submitFollowUp(followUpInput);
  }

  function handleFollowUpKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void submitFollowUp(followUpInput);
    }
  }

  function formatTime(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleTimeString(locale === "ne" ? "ne-NP" : "en-US", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  const mainAnswerSpeechText = [
    `${t("possibleProblem")} ${record.fields.possibleProblem}`,
    `${t("observations")} ${record.fields.observations}`,
    `${t("safeNextSteps")} ${record.fields.safeNextSteps}`,
    `${t("missingInformation")} ${record.fields.missingInformation}`,
  ].join("\n");

  const suggestionChips = [
    t("chatSuggestions.s1"),
    t("chatSuggestions.s2"),
    t("chatSuggestions.s3"),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-surface-tint px-3 py-0.5 text-xs font-semibold text-primary">
            {t("badge")}
          </span>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-foreground">
            {t("title")}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            className="btn-agri inline-flex items-center gap-1.5 border border-red-200 bg-surface-solid px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
          >
            <TrashIcon className="h-3.5 w-3.5" />
            <span>{tc("delete")}</span>
          </button>
          <Link
            href="/dashboard/farmer"
            className="btn-agri btn-agri-outline border border-border bg-surface-solid px-4 py-2 text-xs font-semibold text-muted hover:border-primary/40 hover:bg-surface-tint hover:text-primary"
          >
            {t("newDiagnosis")}
          </Link>
        </div>
      </div>

      {photos.length > 0 && activePhoto && (
        <>
          <div className="relative overflow-hidden rounded-3xl border border-border bg-surface-solid/90 shadow-xs">
            <button
              type="button"
              disabled={!activePhoto.hasFile}
              onClick={() => activePhoto.hasFile && setZoomed(true)}
              className={`group relative block w-full overflow-hidden ${activePhoto.hasFile ? "cursor-zoom-in" : "cursor-default"}`}
            >
              <ProtectedImage
                key={activePhoto.id}
                url={getAiRequestImageUrl(record.id, activePhoto.id)}
                alt={activePhoto.name}
                hasFile={activePhoto.hasFile}
                className="h-72 w-full object-contain bg-surface-tint/40 sm:h-80"
                fallbackText={t("previewUnavailable")}
              />
            </button>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-foreground/65 to-transparent px-4 py-3 text-xs font-medium text-white">
              <span className="truncate">{activePhoto.name}</span>
              <span className="shrink-0 rounded-full bg-foreground/65 px-2.5 py-0.5">
                {t("photoOf", { current: safeIdx + 1, total: photos.length })}
              </span>
            </div>
          </div>

          {photos.length > 1 && (
            <div className="flex flex-wrap gap-3">
              {photos.map((photo, idx) => (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => setSelectedPhotoIdx(idx)}
                  className={`relative h-20 w-20 overflow-hidden rounded-2xl border-2 bg-surface-tint/50 transition-all cursor-pointer ${
                    idx === safeIdx
                      ? "border-primary ring-2 ring-primary/25"
                      : "border-border hover:border-accent"
                  }`}
                  aria-label={t("viewPhotoAria", { index: idx + 1, name: photo.name })}
                >
                  <ProtectedImage
                    url={getAiRequestImageUrl(record.id, photo.id)}
                    alt={photo.name}
                    hasFile={photo.hasFile}
                    className="h-full w-full object-cover"
                    fallbackText="N/A"
                  />
                </button>
              ))}
            </div>
          )}

          {zoomed && activePhoto.hasFile && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Zoomed preview of ${activePhoto.name}`}
              onClick={() => setZoomed(false)}
              className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/75 p-4 backdrop-blur-xs"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="animate-pop-in flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-border bg-surface-solid shadow-2xl"
              >
                <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3.5">
                  <p className="truncate text-sm font-bold text-foreground">
                    {activePhoto.name}
                  </p>
                  <div className="flex items-center gap-2">
                    <a
                      href={getAiRequestImageUrl(record.id, activePhoto.id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-agri btn-agri-outline border border-primary/25 bg-surface-tint px-3.5 py-1.5 text-xs font-semibold text-primary"
                    >
                      {t("openTab")}
                    </a>
                    <button
                      type="button"
                      onClick={() => setZoomed(false)}
                      className="btn-agri btn-agri-primary px-4 py-1.5 text-xs font-semibold text-white"
                    >
                      {t("close")}
                    </button>
                  </div>
                </div>
                <div className="flex flex-1 items-center justify-center overflow-auto bg-background/70 p-4">
                  <ProtectedImage
                    url={getAiRequestImageUrl(record.id, activePhoto.id)}
                    alt={activePhoto.name}
                    hasFile={activePhoto.hasFile}
                    className="max-h-[72vh] max-w-full rounded-2xl object-contain"
                  />
                </div>
              </div>
            </div>
          )}
        </>
      )}

      <div className="rounded-3xl border border-border bg-surface-solid/90 p-5 shadow-xs">
        <p className="text-sm text-foreground">
          <span className="font-semibold text-muted">
            {record.subjectType === "ANIMAL" ? t("labelAnimal") : t("labelCrop")}
          </span>{" "}
          <span className="font-semibold text-primary">
            {tCrops.has(record.cropCode) ? tCrops(record.cropCode) : record.cropName}
          </span>
        </p>
        <p className="mt-2 text-sm leading-relaxed text-foreground">
          <span className="font-semibold text-muted">{t("labelDescription")}</span>{" "}
          {record.description}
        </p>
      </div>

      {record.recommendTechnician && (
        <div
          role="alert"
          className="animate-pop-in rounded-2xl border border-orange-200 bg-orange-50/90 px-4 py-3 text-xs font-medium text-orange-900"
        >
          {t("highSeverityPrefix")} <span className="font-bold">{severityLabel}</span> {t("highSeveritySuffix")}
        </div>
      )}

      <section className="rounded-3xl border border-border bg-surface-solid/95 p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
          <h2 className="text-base font-bold text-foreground">
            {t("conditionTitle")}{" "}
            <span
              className={`ml-1.5 inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-bold ${severityBadge}`}
            >
              {severityLabel}
            </span>
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <ReadAloudButton
              text={mainAnswerSpeechText}
              onError={(msg) => setAudioError(msg)}
            />
            {record.status === "RESOLVED" && (
              <span className="rounded-full border border-accent/35 bg-surface-tint px-3 py-0.5 text-xs font-semibold text-primary">
                {t("approvedBadge")}
              </span>
            )}
          </div>
        </div>

        {audioError && (
          <p
            role="alert"
            className="mb-4 animate-pop-in rounded-2xl border border-red-200 bg-red-50/95 px-4 py-2 text-xs font-medium text-red-700"
          >
            {audioError}
          </p>
        )}

        <dl className="space-y-3 text-sm leading-relaxed">
          <div>
            <dt className="font-bold text-foreground">{t("possibleProblem")}</dt>
            <dd className="text-muted">{record.fields.possibleProblem}</dd>
          </div>
          <div>
            <dt className="font-bold text-foreground">{t("observations")}</dt>
            <dd className="text-muted">{record.fields.observations}</dd>
          </div>
          <div>
            <dt className="font-bold text-foreground">{t("safeNextSteps")}</dt>
            <dd className="text-muted">{record.fields.safeNextSteps}</dd>
          </div>
          <div>
            <dt className="font-bold text-foreground">{t("missingInformation")}</dt>
            <dd className="text-muted">{record.fields.missingInformation}</dd>
          </div>
        </dl>

        <p className="mt-5 rounded-2xl border border-border bg-background/80 px-4 py-2.5 text-sm font-bold italic text-muted">
          {t("disclaimer")}
        </p>
      </section>

      <section className="rounded-3xl border border-border bg-surface-solid/95 p-5 shadow-sm sm:p-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
          <div>
            <h2 className="text-base font-bold text-foreground">
              {t("chatTitle")}
            </h2>
            <p className="mt-1 text-xs text-muted">{t("chatSubtitle")}</p>
          </div>
          <span
            className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold ${
              isFollowUpLimitReached
                ? "border-amber-300 bg-amber-50 text-amber-800"
                : "border-accent/30 bg-surface-tint text-primary"
            }`}
          >
            {isFollowUpLimitReached
              ? t("chatLimitBadge", { max: maxFollowUps })
              : t("chatRemaining", { remaining: remainingFollowUps, max: maxFollowUps })}
          </span>
        </div>

        <div className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
          {followUpMessages.length === 0 && !pendingUserMessage ? (
            isFollowUpLimitReached ? null : (
              <div className="space-y-3 rounded-2xl border border-dashed border-border bg-background/60 p-4">
                <p className="text-xs font-medium text-muted">{t("chatEmpty")}</p>
                <div className="flex flex-wrap gap-2">
                  {suggestionChips.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      disabled={isSendingFollowUp}
                      onClick={() => void submitFollowUp(chip)}
                      className="btn-agri btn-agri-outline rounded-full border border-primary/25 bg-surface-tint px-3.5 py-1.5 text-left text-xs font-semibold text-primary hover:border-primary hover:bg-primary/10 disabled:opacity-60"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            )
          ) : (
            <>
              {followUpMessages.map((msg) => {
                const isFarmer = msg.sender === "FARMER";
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isFarmer ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-xs sm:max-w-[80%] ${
                        isFarmer
                          ? "rounded-br-md bg-primary text-white"
                          : "rounded-bl-md border border-accent/25 bg-surface-tint text-foreground"
                      }`}
                    >
                      <div
                        className={`mb-1 flex items-center justify-between gap-3 text-[11px] font-semibold ${
                          isFarmer ? "text-white/80" : "text-primary"
                        }`}
                      >
                        <span>{isFarmer ? t("chatFarmerLabel") : t("chatAiLabel")}</span>
                        <div className="flex items-center gap-2">
                          {!isFarmer && (
                            <ReadAloudButton
                              text={msg.content}
                              compact
                              onError={(err) => setFollowUpError(err)}
                            />
                          )}
                          <span className="font-normal opacity-80">
                            {formatTime(msg.createdAt)}
                          </span>
                        </div>
                      </div>
                      <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                      {!isFarmer && (
                        <p className="mt-2.5 border-t border-accent/20 pt-2 text-xs font-bold italic text-muted">
                          {t("disclaimer")}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}

              {pendingUserMessage && (
                <>
                  <div className="flex justify-end">
                    <div className="max-w-[88%] rounded-2xl rounded-br-md bg-primary/90 px-4 py-3 text-sm leading-relaxed text-white shadow-xs sm:max-w-[80%]">
                      <div className="mb-1 text-[11px] font-semibold text-white/80">
                        {t("chatFarmerLabel")}
                      </div>
                      <p className="whitespace-pre-wrap break-words">
                        {pendingUserMessage}
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-start">
                    <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-md border border-accent/25 bg-surface-tint px-4 py-3 text-xs font-medium text-primary">
                      <span className="inline-flex gap-1" aria-hidden="true">
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.2s]" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary [animation-delay:-0.1s]" />
                        <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary" />
                      </span>
                      <span>{t("chatThinking")}</span>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
          <div ref={chatEndRef} />
        </div>

        {followUpError && (
          <p
            role="alert"
            className="mt-3 animate-pop-in rounded-2xl border border-red-200 bg-red-50/95 px-4 py-2.5 text-xs font-medium text-red-700"
          >
            {followUpError}
          </p>
        )}

        {isFollowUpLimitReached ? (
          <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-900">
            <p className="font-bold">{t("chatLimitReachedTitle")}</p>
            <p className="mt-0.5 leading-relaxed">
              {t("chatLimitReachedDesc", { max: maxFollowUps })}
            </p>
          </div>
        ) : (
          <form onSubmit={handleFollowUpSubmit} className="mt-4 space-y-2.5">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
              <textarea
                rows={2}
                value={followUpInput}
                onChange={(e) => {
                  setFollowUpInput(e.target.value);
                  if (followUpError) setFollowUpError(null);
                }}
                onKeyDown={handleFollowUpKeyDown}
                disabled={isSendingFollowUp}
                maxLength={2000}
                placeholder={t("chatPlaceholder")}
                aria-label={t("chatTitle")}
                className="w-full resize-none rounded-2xl border border-border bg-background/80 px-4 py-3 text-sm text-foreground placeholder:text-muted/70 outline-none transition-all focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
              />
              <div className="flex shrink-0 items-center gap-2 sm:flex-col sm:items-stretch">
                <VoiceInputButton
                  mode="gemini"
                  compact
                  disabled={isSendingFollowUp}
                  className="flex-1 sm:h-[32px] sm:flex-none"
                  onTranscript={(text) => {
                    setFollowUpInput((prev) => {
                      const next = prev.trim() ? `${prev.trimEnd()} ${text}` : text;
                      return next.slice(0, 2000);
                    });
                    if (followUpError) setFollowUpError(null);
                  }}
                  onError={(msg) => setFollowUpError(msg)}
                />
                <button
                  type="submit"
                  disabled={isSendingFollowUp || !followUpInput.trim()}
                  className="btn-agri btn-agri-primary flex flex-1 shrink-0 items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60 sm:h-[32px] sm:flex-none"
                >
                  <span>{isSendingFollowUp ? t("chatSending") : t("chatSend")}</span>
                  <svg
                    aria-hidden="true"
                    className="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.25"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M22 2 11 13" />
                    <path d="m22 2-7 20-4-9-9-4Z" />
                  </svg>
                </button>
              </div>
            </div>
            <p className="text-[11px] text-muted">{t("chatHint")}</p>
          </form>
        )}
      </section>

      <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2 sm:gap-5">
        <button
          type="button"
          onClick={handleApprove}
          disabled={actionTaken || record.status === "RESOLVED"}
          className="btn-agri btn-agri-outline flex w-full items-center justify-center gap-2 border-2 border-primary/35 bg-surface-solid px-6 py-3.5 text-sm font-semibold text-primary hover:border-primary hover:bg-surface-tint disabled:opacity-60"
        >
          <svg
            aria-hidden="true"
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
          <span>{record.status === "RESOLVED" ? t("approvedButton") : t("approveButton")}</span>
        </button>

        <button
          type="button"
          onClick={handleBookTechnician}
          className="btn-agri btn-agri-primary flex w-full items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-white"
        >
          <span>{t("bookTechnician")}</span>
          <svg
            aria-hidden="true"
            className="h-4 w-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M5 12h14" />
            <path d="m12 5 7 7-7 7" />
          </svg>
        </button>
      </div>

      <ConfirmDeleteModal
        open={confirmDeleteOpen}
        title={t("deleteTitle")}
        description={t("deleteDesc")}
        confirmLabel={tc("delete")}
        cancelLabel={tc("cancel")}
        deletingLabel={tc("deleting")}
        busy={deleting}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
