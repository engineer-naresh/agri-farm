"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ApiError,
  BookingApiItem,
  CHATS_SYNC_EVENT,
  acceptBookingApi,
  fetchMyBookings,
  fetchMyChatRooms,
  getAiRequestImageUrl,
  rejectBookingApi,
} from "@/lib/api";
import { ProtectedImage } from "@/components/ProtectedImage";

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function TechnicianRequestDetailView({
  requestId,
}: {
  requestId: string;
}) {
  const router = useRouter();
  const [booking, setBooking] = useState<BookingApiItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  useEffect(() => {
    let active = true;
    fetchMyBookings()
      .then((res) => {
        if (!active) return;
        setBooking(res.bookings.find((b) => b.id === requestId) ?? null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof ApiError ? err.message : "Failed to load booking."
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [requestId]);

  const bookingStatus = booking?.status;
  useEffect(() => {
    if (bookingStatus !== "CONFIRMED" && bookingStatus !== "IN_PROGRESS") {
      return;
    }
    let active = true;
    const loadUnread = () => {
      fetchMyChatRooms()
        .then((res) => {
          if (!active) return;
          const room = res.rooms.find((r) => r.bookingId === requestId);
          setUnreadChatCount(room?.unreadCount ?? 0);
        })
        .catch(() => {});
    };

    loadUnread();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        loadUnread();
      }
    }, 10000);
    window.addEventListener(CHATS_SYNC_EVENT, loadUnread);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener(CHATS_SYNC_EVENT, loadUnread);
    };
  }, [bookingStatus, requestId]);

  async function handleAccept() {
    if (!booking) return;
    setBusy(true);
    setError(null);
    try {
      await acceptBookingApi(booking.id);
      setBooking({ ...booking, status: "ACCEPTED_AWAITING_ADVANCE" });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to accept.");
    } finally {
      setBusy(false);
    }
  }

  async function handleReject() {
    if (!booking) return;
    setBusy(true);
    setError(null);
    try {
      await rejectBookingApi(booking.id);
      router.push("/dashboard/technician");
    } catch (err) {
      setBusy(false);
      setError(err instanceof ApiError ? err.message : "Failed to reject.");
    }
  }

  if (loading) {
    return <div className="h-72 animate-pulse rounded-3xl bg-surface-tint" />;
  }

  if (!booking) {
    return (
      <div className="rounded-3xl border border-dashed border-border bg-surface-solid/85 p-10 text-center">
        <h1 className="text-xl font-bold text-foreground">
          Booking request not found
        </h1>
        <Link
          href="/dashboard/technician"
          className="btn-agri btn-agri-primary mt-5 inline-flex px-6 py-3 text-sm font-semibold text-white"
        >
          Back to Dashboard
        </Link>
      </div>
    );
  }

  const isPending = booking.status === "PENDING_TECHNICIAN";
  const isConfirmed =
    booking.status === "CONFIRMED" || booking.status === "IN_PROGRESS";
  const photos = booking.images ?? [];
  const safeIdx = Math.min(selectedPhotoIdx, Math.max(photos.length - 1, 0));
  const activePhoto = photos[safeIdx];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
          Booking Request
        </h1>
        <Link
          href="/dashboard/technician"
          className="btn-agri btn-agri-outline border border-border bg-surface-solid px-4 py-2 text-xs font-semibold text-muted hover:text-primary"
        >
          ← Back to Dashboard
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          {booking.aiRequestId && photos.length > 0 && activePhoto ? (
            <>
              <div className="relative overflow-hidden rounded-3xl border border-border bg-surface-solid/95 shadow-xs">
                <button
                  type="button"
                  disabled={!activePhoto.hasFile}
                  onClick={() => activePhoto.hasFile && setZoomed(true)}
                  className={`block w-full overflow-hidden ${activePhoto.hasFile ? "cursor-zoom-in" : "cursor-default"}`}
                >
                  <ProtectedImage
                    key={activePhoto.id}
                    url={getAiRequestImageUrl(booking.aiRequestId, activePhoto.id)}
                    alt={activePhoto.name}
                    hasFile={activePhoto.hasFile}
                    className="h-72 w-full bg-surface-tint/40 object-contain sm:h-80"
                    fallbackText="Image preview unavailable — submitted before image storage was enabled."
                  />
                </button>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-foreground/65 to-transparent px-4 py-3 text-xs font-medium text-white">
                  <span className="truncate">{activePhoto.name}</span>
                  <span className="shrink-0 rounded-full bg-foreground/65 px-2.5 py-0.5">
                    Photo {safeIdx + 1} of {photos.length}
                  </span>
                </div>
              </div>

              {photos.length > 1 && (
                <div className="flex flex-wrap gap-2.5">
                  {photos.map((photo, idx) => (
                    <button
                      key={photo.id}
                      type="button"
                      onClick={() => setSelectedPhotoIdx(idx)}
                      className={`relative h-16 w-16 overflow-hidden rounded-2xl border-2 bg-surface-tint/50 transition-all cursor-pointer ${
                        idx === safeIdx
                          ? "border-primary ring-2 ring-primary/25"
                          : "border-border hover:border-accent"
                      }`}
                    >
                      <ProtectedImage
                        url={getAiRequestImageUrl(booking.aiRequestId!, photo.id)}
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
                  aria-label={`Zoomed view of ${activePhoto.name}`}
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
                          href={getAiRequestImageUrl(booking.aiRequestId, activePhoto.id)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-agri btn-agri-outline border border-primary/25 bg-surface-tint px-3.5 py-1.5 text-xs font-semibold text-primary"
                        >
                          Open Tab
                        </a>
                        <button
                          type="button"
                          onClick={() => setZoomed(false)}
                          className="btn-agri btn-agri-primary px-4 py-1.5 text-xs font-semibold text-white"
                        >
                          Close
                        </button>
                      </div>
                    </div>
                    <div className="flex flex-1 items-center justify-center overflow-auto bg-background/70 p-4">
                      <ProtectedImage
                        url={getAiRequestImageUrl(booking.aiRequestId, activePhoto.id)}
                        alt={activePhoto.name}
                        hasFile={activePhoto.hasFile}
                        className="max-h-[72vh] max-w-full rounded-2xl object-contain"
                      />
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex min-h-[260px] flex-col items-center justify-center rounded-3xl border border-dashed border-border bg-surface-tint/45 p-6 text-center">
              <p className="text-sm font-bold text-foreground">
                No photos attached
              </p>
              <p className="mt-1 text-xs text-muted">
                The farmer did not attach photos with this booking request.
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <section className="rounded-3xl border border-border bg-surface-solid/95 p-6 shadow-xs">
            <dl className="space-y-3 text-sm">
              <div>
                <dt className="inline font-bold text-foreground">Farmer: </dt>
                <dd className="inline text-muted">
                  {booking.farmerName}, {booking.farmerDistrict}
                </dd>
              </div>
              {booking.cropName && (
                <div>
                  <dt className="inline font-bold text-foreground">Crop / Animal: </dt>
                  <dd className="inline font-semibold text-primary">
                    {booking.cropName}
                  </dd>
                </div>
              )}
              <div>
                <dt className="font-bold text-foreground">Description / Note:</dt>
                <dd className="mt-0.5 text-muted">
                  {booking.farmerNote || "No extra note provided."}
                </dd>
              </div>
              <div>
                <dt className="inline font-bold text-foreground">Schedule: </dt>
                <dd className="inline text-muted">
                  {formatDate(booking.scheduledStartAt)}
                </dd>
              </div>
              <div>
                <dt className="inline font-bold text-foreground">Fee: </dt>
                <dd className="inline font-bold text-foreground">
                  Rs {booking.consultationFeeSnapshot}
                </dd>
                <p className="mt-0.5 text-xs text-muted">
                  Advance 20%: Rs {booking.advanceAmount} · Final 80%: Rs{" "}
                  {booking.finalAmount}
                </p>
              </div>
            </dl>
          </section>

          {error && (
            <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          {isPending && (
            <div className="space-y-3">
              {booking.techHasPayoutAccount === false && (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                  Add your receiving payout account in{" "}
                  <Link
                    href="/dashboard/technician/profile"
                    className="font-bold underline"
                  >
                    Profile &amp; Availability
                  </Link>{" "}
                  before accepting this booking.
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleReject}
                  className="btn-agri btn-agri-outline border-2 border-border bg-surface-solid px-5 py-3.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                >
                  Reject
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleAccept}
                  className="btn-agri btn-agri-primary px-5 py-3.5 text-sm font-semibold text-white disabled:opacity-60"
                >
                  Accept
                </button>
              </div>
            </div>
          )}

          {booking.status === "ACCEPTED_AWAITING_ADVANCE" && (
            <div className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-900">
              <p>
                Accepted — farmer pays the 20% advance (Rs {booking.advanceAmount}) to the single admin account first. Admin verifies it and transfers it to you. Chat unlocks once you confirm receipt in{" "}
                <Link href="/dashboard/technician" className="underline">
                  Dashboard &rarr; Payouts
                </Link>
                .
              </p>
              {booking.advancePayoutStatus === "SENT_AWAITING_TECH_CONFIRM" && (
                <p className="text-emerald-900">
                  Admin has transferred your advance! Open Payouts to inspect the screenshot and confirm receipt.
                </p>
              )}
            </div>
          )}

          {isConfirmed && (
            <Link
              href={`/dashboard/technician/chat?bookingId=${encodeURIComponent(
                booking.id
              )}`}
              className="btn-agri btn-agri-primary flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-semibold text-white"
            >
              {unreadChatCount > 0 && (
                <span aria-hidden="true" className="relative flex h-2 w-2 shrink-0">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-harvest opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-harvest" />
                </span>
              )}
              <span>Open Chat</span>
              {unreadChatCount > 0 && (
                <span
                  aria-label={`${unreadChatCount} unread ${unreadChatCount === 1 ? "message" : "messages"}`}
                  className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-harvest px-1.5 py-0.5 text-[10px] font-bold leading-none text-white shadow-xs"
                >
                  {unreadChatCount}
                </span>
              )}
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
