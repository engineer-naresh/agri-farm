"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, useEffect, useRef, useState } from "react";
import {
  ApiError,
  ChatMessageApiItem,
  ChatRoomApiItem,
  fetchBookingMessages,
  fetchMyChatRooms,
  sendBookingMessage,
} from "@/lib/api";

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function FarmerChatsView() {
  const searchParams = useSearchParams();
  const bookingIdParam = searchParams.get("bookingId");
  const bottomRef = useRef<HTMLDivElement>(null);

  const [rooms, setRooms] = useState<ChatRoomApiItem[]>([]);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(
    bookingIdParam
  );
  const [messages, setMessages] = useState<ChatMessageApiItem[]>([]);
  const [draftText, setDraftText] = useState("");
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeBookingId =
    selectedBookingId ?? bookingIdParam ?? rooms[0]?.bookingId ?? null;
  const activeRoom = rooms.find((r) => r.bookingId === activeBookingId) ?? null;

  // Load & poll rooms every 4s
  useEffect(() => {
    let active = true;
    const loadRooms = () => {
      fetchMyChatRooms()
        .then((res) => {
          if (!active) return;
          setRooms(res.rooms);
          setError(null);
          setLoadingRooms(false);
        })
        .catch((err: unknown) => {
          if (!active) return;
          setError(
            err instanceof ApiError
              ? err.message
              : "Please log in as a Farmer to view live chats."
          );
          setLoadingRooms(false);
        });
    };

    loadRooms();
    const timer = window.setInterval(loadRooms, 4000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  // Load & poll active room messages every 2.5s for live cross-device sync
  useEffect(() => {
    if (!activeBookingId) return;
    let active = true;

    const loadMessages = () => {
      fetchBookingMessages(activeBookingId)
        .then((res) => {
          if (!active) return;
          setMessages(res.messages);
        })
        .catch(() => {
          // Keep current view on transient poll error
        });
    };

    loadMessages();
    const timer = window.setInterval(loadMessages, 2500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [activeBookingId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  async function handleSendText(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeBookingId) return;
    setError(null);

    const trimmed = draftText.trim();
    if (!trimmed) return;

    setSending(true);
    try {
      const res = await sendBookingMessage(activeBookingId, trimmed);
      setMessages((prev) => [...prev, res.message]);
      setDraftText("");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to send message."
      );
    } finally {
      setSending(false);
    }
  }

  if (loadingRooms) {
    return (
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_1fr]">
        <div className="h-64 animate-pulse rounded-3xl bg-surface-tint" />
        <div className="h-[540px] animate-pulse rounded-3xl bg-surface-tint" />
      </div>
    );
  }

  if (rooms.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-border bg-surface-solid/85 p-10 text-center">
        <h1 className="text-xl font-bold text-foreground">
          {error ? "Login required for live chat" : "No active chats yet"}
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted">
          {error ??
            "A chat room opens automatically once a technician accepts your booking and your 20% advance is confirmed."}
        </p>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <Link
            href={error ? "/login" : "/dashboard/farmer/bookings"}
            className="btn-agri btn-agri-primary px-6 py-3 text-sm font-semibold text-white"
          >
            {error ? "Go to Login" : "Go to My Bookings"}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_1fr]">
      {/* Left Chat Room List */}
      <aside className="rounded-3xl border border-border bg-surface-solid/80 p-3.5">
        <div className="mb-3 flex items-center justify-between px-2">
          <h1 className="text-base font-extrabold text-foreground">Chats</h1>
          <span className="inline-flex items-center gap-1 rounded-full bg-surface-tint px-2 py-0.5 text-[10px] font-semibold text-primary">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
            Live
          </span>
        </div>

        <div className="space-y-2">
          {rooms.map((room) => {
            const isSelected = room.bookingId === activeBookingId;
            return (
              <button
                key={room.roomId}
                type="button"
                onClick={() => {
                  setSelectedBookingId(room.bookingId);
                  setError(null);
                }}
                className={`w-full rounded-2xl border p-3 text-left transition-all cursor-pointer active:scale-[0.98] ${
                  isSelected
                    ? "border-primary bg-surface-tint shadow-xs"
                    : "border-border bg-surface-solid/80 hover:border-accent/60 hover:bg-surface-solid"
                }`}
              >
                <p className="truncate text-sm font-bold text-foreground">
                  {room.technicianName}
                </p>
                <p className="mt-0.5 truncate text-xs text-muted">
                  {room.lastMessage ?? "Open conversation"}
                </p>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Active Conversation */}
      {activeRoom && (
        <section className="flex min-h-[540px] flex-col overflow-hidden rounded-3xl border border-border bg-surface-solid/95 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-tint/45 px-5 py-3.5">
            <div>
              <h2 className="text-base font-bold text-foreground">
                {activeRoom.technicianName}
              </h2>
              <p className="text-xs text-muted">
                Synced live with Supabase Postgres
              </p>
            </div>
            <span className="inline-flex items-center rounded-full border border-primary/30 bg-surface-tint px-3 py-1 text-xs font-semibold text-primary">
              {activeRoom.bookingStatus.replaceAll("_", " ")}
            </span>
          </div>

          {activeRoom.farmerNote && (
            <div className="border-b border-border/70 bg-background/60 px-5 py-2.5 text-xs text-muted">
              <span className="font-semibold text-primary">Case:</span>{" "}
              {activeRoom.farmerNote}
            </div>
          )}

          <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
            {messages.length === 0 ? (
              <p className="py-10 text-center text-xs text-muted">
                No messages yet. Say hello to start the consultation!
              </p>
            ) : (
              messages.map((msg) => {
                const isFarmer = msg.senderRole === "FARMER";
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isFarmer ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`animate-pop-in max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-xs ${
                        isFarmer
                          ? "rounded-br-sm bg-gradient-to-br from-[#217344] to-primary text-white"
                          : "rounded-bl-sm border border-border bg-background text-foreground"
                      }`}
                    >
                      <p>{msg.content}</p>
                      <p
                        className={`mt-1 text-[10px] ${
                          isFarmer ? "text-emerald-100/80 text-right" : "text-muted"
                        }`}
                      >
                        {formatTime(msg.createdAt)}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
            <div ref={bottomRef} />
          </div>

          {error && (
            <p role="alert" className="mx-5 mb-2 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          <form
            onSubmit={handleSendText}
            className="flex items-center gap-2 border-t border-border bg-surface-solid p-3.5"
          >
            <input
              type="text"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              placeholder="Type your message..."
              aria-label="Chat message"
              className="min-w-0 flex-1 rounded-full border border-border bg-background/85 px-4 py-2.5 text-sm text-foreground placeholder:text-muted/70 outline-none focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
            />
            <button
              type="submit"
              disabled={sending || !draftText.trim()}
              className="btn-agri btn-agri-primary shrink-0 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {sending ? "..." : "Send"}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
