"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChangeEvent, FormEvent, useRef, useState, useSyncExternalStore } from "react";
import {
  CHAT_MESSAGES_KEY,
  ChatMessageRecord,
  appendChatMessage,
  createChatMessageId,
} from "@/lib/farmer";
import {
  DEFAULT_TECH_REQUESTS,
  TECH_REQUESTS_KEY,
  TechBookingRequest,
  updateTechRequest,
} from "@/lib/technician";

const ALLOWED_MIME_TYPES = new Set(["image/png", "image/jpeg"]);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

function subscribeStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getRequestsSnapshot(): string {
  try {
    return (
      window.localStorage.getItem(TECH_REQUESTS_KEY) ??
      JSON.stringify(DEFAULT_TECH_REQUESTS)
    );
  } catch {
    return JSON.stringify(DEFAULT_TECH_REQUESTS);
  }
}

function getMessagesSnapshot(): string {
  try {
    return window.localStorage.getItem(CHAT_MESSAGES_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function getServerRequestsSnapshot(): string {
  return JSON.stringify(DEFAULT_TECH_REQUESTS);
}

function getServerMessagesSnapshot(): string {
  return "[]";
}

function parseList<T>(raw: string, fallback: T[]): T[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

function getDefaultFarmerMessage(req: TechBookingRequest): ChatMessageRecord {
  return {
    id: `fmsg_${req.id}`,
    bookingId: req.id,
    senderRole: "FARMER",
    messageType: "TEXT",
    content: req.description,
    createdAt: `${req.scheduledDate}T09:00:00.000Z`,
  };
}

export function TechnicianChatView() {
  const searchParams = useSearchParams();
  const bookingIdParam = searchParams.get("bookingId");
  const imageInputRef = useRef<HTMLInputElement>(null);

  const rawRequests = useSyncExternalStore(
    subscribeStorage,
    getRequestsSnapshot,
    getServerRequestsSnapshot
  );
  const rawMessages = useSyncExternalStore(
    subscribeStorage,
    getMessagesSnapshot,
    getServerMessagesSnapshot
  );

  const [selectedId, setSelectedId] = useState<string | null>(bookingIdParam);
  const [draftText, setDraftText] = useState("");
  const [outcomeDraft, setOutcomeDraft] = useState("");
  const [localPatchMap, setLocalPatchMap] = useState<
    Record<string, Partial<TechBookingRequest>>
  >({});
  const [version, setVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const allRequests = parseList<TechBookingRequest>(
    rawRequests,
    DEFAULT_TECH_REQUESTS
  ).map((req) => ({ ...req, ...localPatchMap[req.id] }));

  const chatRooms = allRequests.filter(
    (r) =>
      r.status === "ACCEPTED_AWAITING_ADVANCE" ||
      r.status === "CONFIRMED" ||
      r.status === "IN_PROGRESS" ||
      r.status === "COMPLETED"
  );

  const activeRequest =
    chatRooms.find((r) => r.id === selectedId) ??
    (bookingIdParam ? chatRooms.find((r) => r.id === bookingIdParam) : undefined) ??
    chatRooms[0] ??
    null;

  const storedMessages =
    version >= 0 ? parseList<ChatMessageRecord>(rawMessages, []) : [];

  const activeMessages: ChatMessageRecord[] = activeRequest
    ? [
        getDefaultFarmerMessage(activeRequest),
        ...storedMessages.filter((m) => m.bookingId === activeRequest.id),
      ]
    : [];

  function handleSendText(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeRequest) return;
    setError(null);

    const trimmed = draftText.trim();
    if (!trimmed) {
      setError("Type a message before sending.");
      return;
    }

    appendChatMessage({
      id: createChatMessageId(),
      bookingId: activeRequest.id,
      senderRole: "TECHNICIAN",
      messageType: "TEXT",
      content: trimmed,
      createdAt: new Date().toISOString(),
    });
    setDraftText("");
    setVersion((v) => v + 1);
  }

  function handleSendImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !activeRequest) return;
    setError(null);

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      setError("Only PNG and JPEG images can be sent in chat.");
      event.target.value = "";
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      setError("Chat image must be smaller than 10 MB.");
      event.target.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        appendChatMessage({
          id: createChatMessageId(),
          bookingId: activeRequest.id,
          senderRole: "TECHNICIAN",
          messageType: "IMAGE",
          content: "",
          imageDataUrl: reader.result,
          imageName: file.name,
          createdAt: new Date().toISOString(),
        });
        setVersion((v) => v + 1);
      }
    };
    reader.readAsDataURL(file);
    event.target.value = "";
  }

  function handleMarkComplete() {
    if (!activeRequest) return;
    setError(null);
    setStatusNote(null);

    const finalNote = outcomeDraft.trim() || activeRequest.outcomeNote.trim();
    if (!finalNote) {
      setError("Write a brief outcome note before marking the consultation complete.");
      return;
    }

    const patch: Partial<TechBookingRequest> = {
      status: "COMPLETED",
      outcomeNote: finalNote,
    };
    updateTechRequest(activeRequest.id, patch);
    setLocalPatchMap((prev) => ({ ...prev, [activeRequest.id]: patch }));
    setStatusNote("Consultation marked complete with outcome note.");
  }

  function handleRequestFinalPayment() {
    if (!activeRequest) return;
    setError(null);

    const patch: Partial<TechBookingRequest> = {
      finalRequested: true,
    };
    updateTechRequest(activeRequest.id, patch);
    setLocalPatchMap((prev) => ({ ...prev, [activeRequest.id]: patch }));
    setStatusNote(
      `Final 80% payment request (Rs ${activeRequest.finalAmount}) sent to ${activeRequest.farmerName}.`
    );
  }

  if (chatRooms.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-border bg-surface-solid/85 p-10 text-center">
        <h1 className="text-xl font-bold text-foreground">
          No active consultations yet
        </h1>
        <p className="mt-2 text-sm text-muted">
          Accept a booking request from your dashboard to open a consultation chat room.
        </p>
        <div className="mt-5">
          <Link
            href="/dashboard/technician"
            className="btn-agri btn-agri-primary inline-flex px-6 py-3 text-sm font-semibold text-white"
          >
            Go to Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const isCompleted = activeRequest?.status === "COMPLETED";

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[240px_1fr]">
      {/* Left Room List */}
      <aside className="rounded-3xl border border-border bg-surface-solid/80 p-3.5">
        <h1 className="mb-3 px-2 text-base font-extrabold text-foreground">
          Consultations
        </h1>
        <div className="space-y-2">
          {chatRooms.map((room) => {
            const isSelected = activeRequest?.id === room.id;
            return (
              <button
                key={room.id}
                type="button"
                onClick={() => {
                  setSelectedId(room.id);
                  setOutcomeDraft(room.outcomeNote);
                  setError(null);
                  setStatusNote(null);
                }}
                className={`w-full rounded-2xl border p-3 text-left transition-all cursor-pointer active:scale-[0.98] ${
                  isSelected
                    ? "border-primary bg-surface-tint shadow-xs"
                    : "border-border bg-surface-solid/80 hover:border-accent/60"
                }`}
              >
                <p className="truncate text-sm font-bold text-foreground">
                  {room.farmerName}
                </p>
                <p className="mt-0.5 truncate text-xs text-muted">
                  {room.crop} ·{" "}
                  {room.status === "ACCEPTED_AWAITING_ADVANCE"
                    ? "Preview (awaiting 20%)"
                    : room.status === "COMPLETED"
                      ? "Completed"
                      : "Confirmed"}
                </p>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Chat + Wrap-up Panel */}
      {activeRequest && (
        <div className="space-y-4">
          <section className="flex min-h-[430px] flex-col overflow-hidden rounded-3xl border border-border bg-surface-solid/95 shadow-xs">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-tint/45 px-5 py-3.5">
              <div>
                <h2 className="text-base font-bold text-foreground">
                  {activeRequest.farmerName}{" "}
                  <span className="font-normal text-muted">
                    ({activeRequest.farmerDistrict})
                  </span>
                </h2>
                <p className="text-xs text-muted">
                  {activeRequest.crop} · {activeRequest.scheduledDate},{" "}
                  {activeRequest.scheduledSlot}
                </p>
              </div>
              <span
                className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${
                  activeRequest.status === "COMPLETED"
                    ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                    : activeRequest.status === "ACCEPTED_AWAITING_ADVANCE"
                      ? "border-amber-300 bg-amber-50 text-amber-800"
                      : "border-primary/30 bg-surface-tint text-primary"
                }`}
              >
                {activeRequest.status === "ACCEPTED_AWAITING_ADVANCE"
                  ? "Preview · Awaiting 20%"
                  : activeRequest.status === "COMPLETED"
                    ? "Completed"
                    : "In Progress"}
              </span>
            </div>

            {/* Case Context Bar */}
            <div className="border-b border-border/70 bg-background/60 px-5 py-2.5 text-xs text-muted">
              <span className="font-semibold text-primary">AI Summary:</span>{" "}
              {activeRequest.aiSummary}
            </div>

            {/* Message Thread */}
            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
              {activeMessages.map((msg) => {
                const isTech = msg.senderRole === "TECHNICIAN";
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isTech ? "justify-end" : "justify-start"}`}
                  >
                    {msg.messageType === "IMAGE" && msg.imageDataUrl ? (
                      <div
                        className={`animate-pop-in relative h-44 w-56 overflow-hidden rounded-2xl border shadow-xs ${
                          isTech ? "border-primary/40" : "border-border"
                        }`}
                      >
                        <Image
                          src={msg.imageDataUrl}
                          alt={msg.imageName ?? "Chat image"}
                          fill
                          unoptimized
                          className="object-cover"
                        />
                      </div>
                    ) : (
                      <div
                        className={`animate-pop-in max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-xs ${
                          isTech
                            ? "rounded-br-sm bg-gradient-to-br from-[#217344] to-primary text-white"
                            : "rounded-bl-sm border border-border bg-background text-foreground"
                        }`}
                      >
                        {msg.content}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Composer */}
            <form
              onSubmit={handleSendText}
              className="flex items-center gap-2 border-t border-border bg-surface-solid p-3.5"
            >
              <input
                ref={imageInputRef}
                type="file"
                accept="image/png,image/jpeg"
                onChange={handleSendImage}
                className="sr-only"
              />
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="btn-agri btn-agri-outline shrink-0 border border-border bg-background px-3.5 py-2.5 text-xs font-semibold text-primary hover:border-primary/40 hover:bg-surface-tint"
              >
                + Img
              </button>

              <input
                type="text"
                value={draftText}
                onChange={(e) => {
                  setDraftText(e.target.value);
                  setError(null);
                }}
                placeholder="Write advice or reply..."
                aria-label="Technician chat message"
                className="min-w-0 flex-1 rounded-full border border-border bg-background/85 px-4 py-2.5 text-sm text-foreground placeholder:text-muted/70 outline-none focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
              />

              <button
                type="submit"
                className="btn-agri btn-agri-primary shrink-0 px-5 py-2.5 text-xs font-semibold text-white sm:text-sm"
              >
                Send
              </button>
            </form>
          </section>

          {/* Consultation Wrap-up: Outcome note + Mark Complete + Request Final 80% */}
          <section className="rounded-3xl border border-border bg-surface-solid/95 p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-foreground">
                Resolution &amp; Final Settlement
              </h2>
              <span className="text-xs font-semibold text-muted">
                Final 80%: Rs {activeRequest.finalAmount}
              </span>
            </div>

            <div className="mt-3">
              <label
                htmlFor="tech-outcome-note"
                className="mb-1.5 block text-xs font-semibold text-muted"
              >
                Outcome note
              </label>
              <textarea
                id="tech-outcome-note"
                rows={3}
                value={outcomeDraft || activeRequest.outcomeNote}
                disabled={isCompleted}
                onChange={(e) => {
                  setOutcomeDraft(e.target.value);
                  setError(null);
                }}
                placeholder="Summarize diagnosis, safe treatment guidance, and follow-up plan..."
                className="w-full resize-none rounded-2xl border border-border bg-background/80 px-4 py-2.5 text-sm text-foreground placeholder:text-muted/70 outline-none disabled:opacity-75 focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
              />
            </div>

            {error && (
              <p
                role="alert"
                className="animate-pop-in mt-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-medium text-red-700"
              >
                {error}
              </p>
            )}

            {statusNote && (
              <p
                role="status"
                className="animate-pop-in mt-3 rounded-2xl border border-accent/35 bg-surface-tint px-4 py-2 text-xs font-medium text-primary"
              >
                {statusNote}
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-3">
              {!isCompleted ? (
                <button
                  type="button"
                  onClick={handleMarkComplete}
                  className="btn-agri btn-agri-outline border-2 border-primary/40 bg-surface-solid px-6 py-2.5 text-sm font-semibold text-primary hover:border-primary hover:bg-surface-tint"
                >
                  Mark Complete
                </button>
              ) : (
                <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-4 py-1.5 text-xs font-semibold text-emerald-800">
                  ✓ Completed
                </span>
              )}

              <button
                type="button"
                onClick={handleRequestFinalPayment}
                disabled={!isCompleted || activeRequest.finalRequested}
                className="btn-agri btn-agri-primary px-6 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-55"
              >
                {activeRequest.finalPaid
                  ? "Final 80% Paid"
                  : activeRequest.finalRequested
                    ? "Final 80% Requested"
                    : `Request Final 80% (Rs ${activeRequest.finalAmount})`}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
