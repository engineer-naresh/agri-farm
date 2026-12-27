"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import {
  ChatComposer,
  type ChatSendResult,
  type PendingChatImage,
} from "@/components/ChatComposer";
import { ChatImageBubble } from "@/components/ChatImageBubble";
import {
  ApiError,
  ChatMessageApiItem,
  ChatRoomApiItem,
  completeBookingApi,
  deleteChatRoomApi,
  fetchBookingMessages,
  fetchMyChatRooms,
  notifyChatsUpdated,
  sendBookingMessage,
} from "@/lib/api";
import { ConfirmDeleteModal, TrashIcon } from "@/components/ConfirmDeleteModal";

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export function TechnicianChatView() {
  const t = useTranslations("techChat");
  const tc = useTranslations("common");
  const searchParams = useSearchParams();
  const bookingIdParam = searchParams.get("bookingId");
  const bottomRef = useRef<HTMLDivElement>(null);
  const lastTotalUnreadRef = useRef<number | null>(null);

  const [rooms, setRooms] = useState<ChatRoomApiItem[]>([]);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(
    bookingIdParam
  );
  const [messages, setMessages] = useState<ChatMessageApiItem[]>([]);
  const [outcomeNote, setOutcomeNote] = useState("");
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ChatRoomApiItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const activeBookingId = selectedBookingId ?? bookingIdParam ?? null;
  const activeRoom = rooms.find((r) => r.bookingId === activeBookingId) ?? null;

  useEffect(() => {
    let active = true;
    const loadRooms = () => {
      fetchMyChatRooms()
        .then((res) => {
          if (!active) return;
          setRooms(res.rooms);
          setError(null);
          setLoadingRooms(false);
          const nextTotal =
            res.totalUnreadCount ??
            res.rooms.reduce((sum, r) => sum + (r.unreadCount ?? 0), 0);
          if (
            lastTotalUnreadRef.current !== null &&
            lastTotalUnreadRef.current !== nextTotal
          ) {
            notifyChatsUpdated();
          }
          lastTotalUnreadRef.current = nextTotal;
        })
        .catch((err: unknown) => {
          if (!active) return;
          setError(
            err instanceof ApiError
              ? err.message
              : t("loginError")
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
  }, [t]);

  useEffect(() => {
    if (!activeBookingId) return;
    let active = true;

    const loadMessages = () => {
      const canMarkRead =
        document.visibilityState === "visible" && document.hasFocus();
      fetchBookingMessages(activeBookingId, { markRead: canMarkRead })
        .then((res) => {
          if (!active) return;
          setMessages(res.messages);
          const markedRead = (res.markedReadCount ?? 0) > 0;
          setRooms((prev) =>
            prev.map((r) =>
              r.bookingId === activeBookingId
                ? {
                    ...r,
                    finalPaid: Boolean(res.finalPaid),
                    ...(markedRead ? { unreadCount: 0 } : {}),
                  }
                : r
            )
          );
          if (markedRead) {
            notifyChatsUpdated();
          }
        })
        .catch(() => {
          // Ignore transient poll failure
        });
    };

    loadMessages();
    const timer = window.setInterval(loadMessages, 2500);
    window.addEventListener("focus", loadMessages);
    document.addEventListener("visibilitychange", loadMessages);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", loadMessages);
      document.removeEventListener("visibilitychange", loadMessages);
    };
  }, [activeBookingId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  async function handleSend({
    content,
    images,
  }: {
    content: string;
    images: PendingChatImage[];
  }): Promise<ChatSendResult> {
    if (!activeBookingId) {
      return { ok: false, remainingImages: images };
    }
    setChatError(null);

    setSending(true);
    try {
      if (images.length === 0) {
        const res = await sendBookingMessage(activeBookingId, {
          messageType: "TEXT",
          content,
        });
        setMessages((prev) => [...prev, res.message]);
        return { ok: true, remainingImages: [] };
      }

      for (let i = 0; i < images.length; i += 1) {
        const img = images[i]!;
        const isLast = i === images.length - 1;
        try {
          const res = await sendBookingMessage(activeBookingId, {
            messageType: "IMAGE",
            content: isLast ? content : "",
            image: { name: img.name, dataUrl: img.dataUrl },
          });
          setMessages((prev) => [...prev, res.message]);
        } catch (err) {
          setChatError(
            err instanceof ApiError ? err.message : t("sendImageError")
          );
          return { ok: false, remainingImages: images.slice(i) };
        }
      }

      return { ok: true, remainingImages: [] };
    } catch (err) {
      setChatError(
        err instanceof ApiError ? err.message : t("sendMsgError")
      );
      return { ok: false, remainingImages: images };
    } finally {
      setSending(false);
    }
  }

  async function handleMarkComplete() {
    if (!activeBookingId) return;
    setError(null);
    setStatusNote(null);

    const note = outcomeNote.trim();
    if (!note) {
      setError(t("outcomeRequired"));
      return;
    }

    try {
      await completeBookingApi(activeBookingId, note);
      setRooms((prev) =>
        prev.map((r) =>
          r.bookingId === activeBookingId
            ? { ...r, bookingStatus: "COMPLETED" }
            : r
        )
      );
      setStatusNote(t("completeSuccess"));
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : t("completeError")
      );
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setError(null);
    setChatError(null);
    setDeleting(true);
    try {
      await deleteChatRoomApi(deleteTarget.bookingId);
      setRooms((prev) => prev.filter((r) => r.bookingId !== deleteTarget.bookingId));
      if (activeBookingId === deleteTarget.bookingId) {
        setSelectedBookingId(null);
        setMessages([]);
      }
      setDeleteTarget(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("deleteError"));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  if (loadingRooms) {
    return (
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[240px_1fr]">
        <div className="h-64 animate-pulse rounded-3xl bg-surface-tint" />
        <div className="h-[520px] animate-pulse rounded-3xl bg-surface-tint" />
      </div>
    );
  }

  if (rooms.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-border bg-surface-solid/85 p-10 text-center">
        <h1 className="text-xl font-bold text-foreground">
          {error ? t("emptyTitleLogin") : t("emptyTitle")}
        </h1>
        <p className="mt-2 text-sm text-muted">
          {error ?? t("emptyDesc")}
        </p>
        <div className="mt-5">
          <Link
            href={error ? "/login" : "/dashboard/technician"}
            className="btn-agri btn-agri-primary inline-flex px-6 py-3 text-sm font-semibold text-white"
          >
            {error ? t("goToLogin") : t("goToDashboard")}
          </Link>
        </div>
      </div>
    );
  }

  const isCompleted = activeRoom?.bookingStatus === "COMPLETED";

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[240px_1fr]">
      <aside className="rounded-3xl border border-border bg-surface-solid/80 p-3.5">
        <div className="mb-3 flex items-center justify-between px-2">
          <h1 className="text-base font-extrabold text-foreground">
            {t("consultations")}
          </h1>
          <span className="inline-flex items-center gap-1 rounded-full bg-surface-tint px-2 py-0.5 text-[10px] font-semibold text-primary">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
            {t("live")}
          </span>
        </div>

        <div className="space-y-2">
          {rooms.map((room) => {
            const isSelected = room.bookingId === activeBookingId;
            const hasUnread = (room.unreadCount ?? 0) > 0;
            return (
              <div
                key={room.roomId}
                className={`group flex items-start gap-1 rounded-2xl border p-2.5 transition-all ${
                  isSelected
                    ? "border-primary bg-surface-tint shadow-xs"
                    : hasUnread
                      ? "border-harvest/60 bg-amber-50/50 hover:border-harvest"
                      : "border-border bg-surface-solid/80 hover:border-accent/60"
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSelectedBookingId(room.bookingId);
                    setMessages([]);
                    setError(null);
                    setChatError(null);
                    setStatusNote(null);
                  }}
                  className="min-w-0 flex-1 text-left cursor-pointer active:scale-[0.98]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-bold text-foreground">
                      {room.farmerName}
                    </p>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {room.finalPaid && (
                        <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                          {t("paid")}
                        </span>
                      )}
                      {hasUnread && (
                        <span className="inline-flex items-center gap-1.5">
                          <span aria-hidden="true" className="relative flex h-2 w-2">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-harvest opacity-75" />
                            <span className="relative inline-flex h-2 w-2 rounded-full bg-harvest" />
                          </span>
                          <span
                            aria-label={t("unreadMessages", { count: room.unreadCount ?? 0 })}
                            className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-harvest px-1.5 py-0.5 text-[10px] font-bold leading-none text-white shadow-xs"
                          >
                            {room.unreadCount}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                  <p
                    className={`mt-0.5 truncate text-xs ${
                      hasUnread ? "font-semibold text-foreground" : "text-muted"
                    }`}
                  >
                    {room.lastMessage ?? t("openConversation")}
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(room)}
                  aria-label={tc("delete")}
                  title={tc("delete")}
                  className="shrink-0 rounded-xl p-1.5 text-muted transition-colors hover:bg-red-50 hover:text-red-600 cursor-pointer"
                >
                  <TrashIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </aside>

      {activeRoom ? (
        <div className="space-y-4">
          <section className="flex min-h-[430px] flex-col overflow-hidden rounded-3xl border border-border bg-surface-solid/95 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-tint/45 px-5 py-3.5">
              <div>
                <h2 className="text-base font-bold text-foreground">
                  {activeRoom.farmerName}
                </h2>
                <p className="text-xs text-muted">
                  {t("syncedLive")}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${
                    activeRoom.finalPaid
                      ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                      : "border-primary/30 bg-surface-tint text-primary"
                  }`}
                >
                  {activeRoom.finalPaid
                    ? t("paid")
                    : activeRoom.bookingStatus.replaceAll("_", " ")}
                </span>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(activeRoom)}
                  aria-label={tc("delete")}
                  title={tc("delete")}
                  className="btn-agri inline-flex items-center gap-1 border border-red-200 bg-surface-solid px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                >
                  <TrashIcon className="h-3.5 w-3.5" />
                  <span>{tc("delete")}</span>
                </button>
              </div>
            </div>

            {activeRoom.farmerNote && (
              <div className="border-b border-border/70 bg-background/60 px-5 py-2.5 text-xs text-muted">
                <span className="font-semibold text-primary">{t("caseLabel")}</span>{" "}
                {activeRoom.farmerNote}
              </div>
            )}

            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
              {messages.length === 0 ? (
                <p className="py-10 text-center text-xs text-muted">
                  {t("noMessages")}
                </p>
              ) : (
                messages.map((msg) => {
                  const isTech = msg.senderRole === "TECHNICIAN";
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isTech ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`animate-pop-in max-w-[80%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-xs ${
                          isTech
                            ? "rounded-br-sm bg-gradient-to-br from-[#217344] to-primary text-white"
                            : "rounded-bl-sm border border-border bg-background text-foreground"
                        }`}
                      >
                        {msg.messageType === "IMAGE" && activeBookingId && (
                          <div className={msg.content ? "mb-2" : ""}>
                            <ChatImageBubble
                              bookingId={activeBookingId}
                              messageId={msg.id}
                              imageName={msg.imageName}
                              hasImage={msg.hasImage !== false}
                              isMine={isTech}
                            />
                          </div>
                        )}
                        {msg.content && <p className="whitespace-pre-wrap break-words">{msg.content}</p>}
                        <p
                          className={`mt-1 text-[10px] ${
                            isTech ? "text-emerald-100/80 text-right" : "text-muted"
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

            {chatError && (
              <p role="alert" className="mx-5 mb-2 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700">
                {chatError}
              </p>
            )}

            <ChatComposer
              key={activeBookingId ?? "empty"}
              disabled={false}
              sending={sending}
              placeholder={t("composerPlaceholder")}
              ariaLabel={t("composerAriaLabel")}
              onSend={handleSend}
              onValidationError={setChatError}
            />
          </section>

          <section className="rounded-3xl border border-border bg-surface-solid/95 p-5 shadow-xs">
            <h2 className="text-base font-bold text-foreground">
              {t("resolutionTitle")}
            </h2>
            <textarea
              rows={3}
              value={outcomeNote}
              disabled={isCompleted}
              onChange={(e) => {
                setOutcomeNote(e.target.value);
                setError(null);
              }}
              placeholder={t("resolutionPlaceholder")}
              className="mt-3 w-full resize-none rounded-2xl border border-border bg-background/80 px-4 py-2.5 text-sm text-foreground outline-none disabled:opacity-75 focus:border-primary focus:bg-surface-solid focus:ring-2 focus:ring-primary/20"
            />

            {error && (
              <p role="alert" className="mt-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-medium text-red-700">
                {error}
              </p>
            )}
            {statusNote && (
              <p role="status" className="mt-3 rounded-2xl border border-accent/35 bg-surface-tint px-4 py-2 text-xs font-medium text-primary">
                {statusNote}
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-3">
              {!isCompleted ? (
                <button
                  type="button"
                  onClick={handleMarkComplete}
                  className="btn-agri btn-agri-primary px-6 py-2.5 text-sm font-semibold text-white"
                >
                  {t("markCompleteBtn")}
                </button>
              ) : (
                <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-50 px-4 py-1.5 text-xs font-semibold text-emerald-800">
                  {t("completedBadge")}
                </span>
              )}
            </div>
          </section>
        </div>
      ) : (
        <section className="flex min-h-[430px] flex-col items-center justify-center rounded-3xl border border-dashed border-border bg-surface-solid/85 p-10 text-center">
          <h2 className="text-lg font-bold text-foreground">
            {t("selectTitle")}
          </h2>
          <p className="mt-1.5 max-w-sm text-sm text-muted">
            {t("selectDesc")}
          </p>
        </section>
      )}

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title={t("deleteTitle")}
        description={t("deleteDesc")}
        confirmLabel={tc("delete")}
        cancelLabel={tc("cancel")}
        deletingLabel={tc("deleting")}
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
