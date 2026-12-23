"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ChangeEvent, FormEvent, useRef, useState, useSyncExternalStore } from "react";
import {
  BOOKINGS_KEY,
  BookingRecord,
  CHAT_MESSAGES_KEY,
  ChatMessageRecord,
  appendChatMessage,
  createChatMessageId,
  updateBooking,
} from "@/lib/farmer";

const ALLOWED_MIME_TYPES = new Set(["image/png", "image/jpeg"]);
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

function subscribeStorage(callback: () => void) {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
}

function getBookingsSnapshot(): string {
  try {
    return window.localStorage.getItem(BOOKINGS_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function getMessagesSnapshot(): string {
  try {
    return window.localStorage.getItem(CHAT_MESSAGES_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function getServerSnapshot(): string {
  return "[]";
}

function parseList<T>(raw: string): T[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function getStatusPill(status: BookingRecord["status"]): {
  label: string;
  className: string;
} {
  if (status === "COMPLETED") {
    return {
      label: "Completed",
      className: "border-emerald-300 bg-emerald-50 text-emerald-800",
    };
  }
  return {
    label: "In Progress",
    className: "border-primary/30 bg-surface-tint text-primary",
  };
}

function getDefaultGreeting(booking: BookingRecord): ChatMessageRecord {
  return {
    id: `greet_${booking.id}`,
    bookingId: booking.id,
    senderRole: "TECHNICIAN",
    messageType: "TEXT",
    content: `Namaste! I received your ${booking.cropLabel} case and photos. Please share how long these symptoms have appeared and any recent sprays or weather changes.`,
    createdAt: booking.createdAt,
  };
}

export function FarmerChatsView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const bookingIdParam = searchParams.get("bookingId");
  const imageInputRef = useRef<HTMLInputElement>(null);

  const rawBookings = useSyncExternalStore(
    subscribeStorage,
    getBookingsSnapshot,
    getServerSnapshot
  );
  const rawMessages = useSyncExternalStore(
    subscribeStorage,
    getMessagesSnapshot,
    getServerSnapshot
  );

  const [version, setVersion] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(bookingIdParam);
  const [draftText, setDraftText] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Re-read on local write bump so same-tab messages appear immediately
  const allBookings = parseList<BookingRecord>(rawBookings);
  const chatRooms = allBookings.filter(
    (b) =>
      b.status === "CONFIRMED" ||
      b.status === "IN_PROGRESS" ||
      b.status === "COMPLETED"
  );

  const storedMessages =
    version >= 0 ? parseList<ChatMessageRecord>(rawMessages) : [];

  const activeBooking =
    chatRooms.find((r) => r.id === selectedId) ??
    (bookingIdParam ? chatRooms.find((r) => r.id === bookingIdParam) : undefined) ??
    chatRooms[0] ??
    null;

  const activeMessages: ChatMessageRecord[] = activeBooking
    ? [
        getDefaultGreeting(activeBooking),
        ...storedMessages.filter((m) => m.bookingId === activeBooking.id),
      ]
    : [];

  function handleSendText(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeBooking) return;
    setError(null);

    const trimmed = draftText.trim();
    if (!trimmed) {
      setError("Type a message before sending.");
      return;
    }

    appendChatMessage({
      id: createChatMessageId(),
      bookingId: activeBooking.id,
      senderRole: "FARMER",
      messageType: "TEXT",
      content: trimmed,
      createdAt: new Date().toISOString(),
    });
    setDraftText("");
    setVersion((v) => v + 1);
  }

  function handleSendImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !activeBooking) return;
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
          bookingId: activeBooking.id,
          senderRole: "FARMER",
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

  function handleMarkCompleted() {
    if (!activeBooking) return;
    updateBooking(activeBooking.id, {
      status: "COMPLETED",
      resolutionOutcome: "Consultation completed in chat.",
    });
    setVersion((v) => v + 1);
    router.push(
      `/dashboard/farmer/payment?bookingId=${encodeURIComponent(
        activeBooking.id
      )}&type=final`
    );
  }

  if (chatRooms.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-border bg-surface-solid/85 p-10 text-center">
        <h1 className="text-xl font-bold text-foreground">
          No active chats yet
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted">
          A consultation chat room opens automatically once a technician accepts your booking and your 20% advance payment is confirmed.
        </p>
        <div className="mt-5">
          <Link
            href="/dashboard/farmer/bookings"
            className="btn-agri btn-agri-primary inline-flex items-center px-6 py-3 text-sm font-semibold text-white"
          >
            Go to My Bookings
          </Link>
        </div>
      </div>
    );
  }

  const activePill = activeBooking ? getStatusPill(activeBooking.status) : null;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_1fr]">
      {/* Left Chat Room List matching wireframe */}
      <aside className="rounded-3xl border border-border bg-surface-solid/80 p-3.5">
        <h1 className="mb-3 px-2 text-base font-extrabold text-foreground">
          Chats
        </h1>
        <div className="space-y-2">
          {chatRooms.map((room) => {
            const isSelected = activeBooking?.id === room.id;
            const roomMsgs = storedMessages.filter((m) => m.bookingId === room.id);
            const lastMsg = roomMsgs[roomMsgs.length - 1];
            const previewText = lastMsg
              ? lastMsg.messageType === "IMAGE"
                ? "Photo sent"
                : lastMsg.content
              : "1 unread message";

            return (
              <button
                key={room.id}
                type="button"
                onClick={() => {
                  setSelectedId(room.id);
                  setError(null);
                }}
                className={`w-full rounded-2xl border p-3 text-left transition-all cursor-pointer active:scale-[0.98] ${
                  isSelected
                    ? "border-primary bg-surface-tint shadow-xs"
                    : "border-border bg-surface-solid/80 hover:border-accent/60 hover:bg-surface-solid"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-bold text-foreground">
                    {room.technicianName}
                  </p>
                  {!lastMsg && (
                    <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-white">
                      1
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate text-xs text-muted">
                  {previewText}
                </p>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Active Conversation Panel matching wireframe */}
      {activeBooking && activePill && (
        <section className="flex min-h-[540px] flex-col overflow-hidden rounded-3xl border border-border bg-surface-solid/95 shadow-xs">
          {/* Room Header */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-tint/45 px-5 py-3.5">
            <div>
              <h2 className="text-base font-bold text-foreground">
                {activeBooking.technicianName}
              </h2>
              <p className="text-xs text-muted">
                {activeBooking.scheduledDate}, {activeBooking.scheduledSlot}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${activePill.className}`}
              >
                {activePill.label}
              </span>
              {activeBooking.status !== "COMPLETED" && (
                <button
                  type="button"
                  onClick={handleMarkCompleted}
                  className="btn-agri px-3 py-1 text-[11px] font-semibold text-primary underline underline-offset-2 hover:bg-surface-tint"
                >
                  End &amp; Pay 80%
                </button>
              )}
              {activeBooking.status === "COMPLETED" && !activeBooking.finalPaid && (
                <Link
                  href={`/dashboard/farmer/payment?bookingId=${encodeURIComponent(
                    activeBooking.id
                  )}&type=final`}
                  className="btn-agri btn-agri-primary px-3.5 py-1.5 text-xs font-semibold text-white"
                >
                  Pay 80% Final
                </Link>
              )}
            </div>
          </div>

          {/* Case Context Bar matching wireframe */}
          <div className="border-b border-border/70 bg-background/60 px-5 py-2.5 text-xs text-muted">
            <span className="font-semibold text-primary">Case:</span>{" "}
            {activeBooking.cropLabel} · {activeBooking.imageCount}{" "}
            {activeBooking.imageCount === 1 ? "photo" : "photos"} · &ldquo;
            {activeBooking.description}&rdquo;
          </div>

          {/* Message List */}
          <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
            {activeMessages.map((msg) => {
              const isFarmer = msg.senderRole === "FARMER";
              return (
                <div
                  key={msg.id}
                  className={`flex ${isFarmer ? "justify-end" : "justify-start"}`}
                >
                  {msg.messageType === "IMAGE" && msg.imageDataUrl ? (
                    <div
                      className={`animate-pop-in relative h-44 w-56 overflow-hidden rounded-2xl border shadow-xs ${
                        isFarmer ? "border-primary/40" : "border-border"
                      }`}
                    >
                      <Image
                        src={msg.imageDataUrl}
                        alt={msg.imageName ?? "Chat image attachment"}
                        fill
                        unoptimized
                        className="object-cover"
                      />
                    </div>
                  ) : (
                    <div
                      className={`animate-pop-in max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-xs ${
                        isFarmer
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

          {error && (
            <p
              role="alert"
              className="mx-5 mb-2 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700"
            >
              {error}
            </p>
          )}

          {/* Composer Bar matching wireframe: + Img | Message | Send */}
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
              placeholder="Message"
              aria-label="Chat message"
              className="min-w-0 flex-1 rounded-full border border-border bg-background/85 px-4 py-2.5 text-sm text-foreground placeholder:text-muted/70 outline-none transition-all focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
            />

            <button
              type="submit"
              className="btn-agri btn-agri-primary shrink-0 px-5 py-2.5 text-xs font-semibold text-white sm:text-sm"
            >
              Send
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
