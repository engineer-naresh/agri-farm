"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import {
  BOOKINGS_KEY,
  BookingRecord,
  saveBookings,
  updateBooking,
} from "@/lib/farmer";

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

function getServerSnapshot(): string {
  return "[]";
}

function parseBookings(raw: string): BookingRecord[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as BookingRecord[]) : [];
  } catch {
    return [];
  }
}

function createDemoBookings(): BookingRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: "demo_pending",
      diagnosisId: null,
      cropLabel: "Crops — Dhan (Rice)",
      description: "Yellow streaks on rice leaves",
      imageCount: 2,
      technicianId: "tech_1",
      technicianName: "Dr. Ramesh Adhikari",
      technicianSpecialization: "Rice & Grain Crops",
      technicianDistrict: "Chitwan",
      scheduledDate: "2026-12-25",
      scheduledSlot: "09:00 AM - 09:30 AM",
      farmerNote: "",
      consultationFeeSnapshot: 500,
      advanceAmount: 100,
      finalAmount: 400,
      status: "PENDING_TECHNICIAN",
      advancePaid: false,
      finalPaid: false,
      reviewed: false,
      resolutionOutcome: null,
      createdAt: now,
    },
    {
      id: "demo_accepted",
      diagnosisId: null,
      cropLabel: "Crops — Makai (Maize)",
      description: "Leaf spots spreading on lower stalks",
      imageCount: 1,
      technicianId: "tech_2",
      technicianName: "Anita Sharma",
      technicianSpecialization: "Vegetables & Horticulture",
      technicianDistrict: "Kaski",
      scheduledDate: "2026-12-26",
      scheduledSlot: "10:00 AM - 10:30 AM",
      farmerNote: "",
      consultationFeeSnapshot: 400,
      advanceAmount: 80,
      finalAmount: 320,
      status: "ACCEPTED_AWAITING_ADVANCE",
      advancePaid: false,
      finalPaid: false,
      reviewed: false,
      resolutionOutcome: null,
      createdAt: now,
    },
    {
      id: "demo_confirmed",
      diagnosisId: null,
      cropLabel: "Animals — Cow",
      description: "Low appetite since yesterday morning",
      imageCount: 2,
      technicianId: "tech_3",
      technicianName: "Suresh Chaudhary",
      technicianSpecialization: "Livestock & Poultry",
      technicianDistrict: "Rupandehi",
      scheduledDate: "2026-12-24",
      scheduledSlot: "12:00 PM - 12:30 PM",
      farmerNote: "",
      consultationFeeSnapshot: 600,
      advanceAmount: 120,
      finalAmount: 480,
      status: "CONFIRMED",
      advancePaid: true,
      finalPaid: false,
      reviewed: false,
      resolutionOutcome: null,
      createdAt: now,
    },
    {
      id: "demo_completed",
      diagnosisId: null,
      cropLabel: "Crops — Gehu (Wheat)",
      description: "Rust-like powder on upper leaves",
      imageCount: 3,
      technicianId: "tech_4",
      technicianName: "Prakash Tamang",
      technicianSpecialization: "Soil & Pest Control",
      technicianDistrict: "Jhapa",
      scheduledDate: "2026-12-20",
      scheduledSlot: "02:00 PM - 02:30 PM",
      farmerNote: "",
      consultationFeeSnapshot: 450,
      advanceAmount: 90,
      finalAmount: 360,
      status: "COMPLETED",
      advancePaid: true,
      finalPaid: false,
      reviewed: false,
      resolutionOutcome: "Confirmed mild rust; safe treatment plan shared in chat.",
      createdAt: now,
    },
    {
      id: "demo_rejected",
      diagnosisId: null,
      cropLabel: "Crops — Vegetables",
      description: "Tomato leaves curling inward",
      imageCount: 1,
      technicianId: "tech_2",
      technicianName: "Anita Sharma",
      technicianSpecialization: "Vegetables & Horticulture",
      technicianDistrict: "Kaski",
      scheduledDate: "2026-12-18",
      scheduledSlot: "04:30 PM - 05:00 PM",
      farmerNote: "",
      consultationFeeSnapshot: 400,
      advanceAmount: 80,
      finalAmount: 320,
      status: "REJECTED",
      advancePaid: false,
      finalPaid: false,
      reviewed: false,
      resolutionOutcome: null,
      createdAt: now,
    },
  ];
}

function getStatusMeta(booking: BookingRecord): {
  label: string;
  badgeClass: string;
} {
  switch (booking.status) {
    case "PENDING_TECHNICIAN":
      return {
        label: "Pending (Technician ko jawaf parkheko)",
        badgeClass: "border-amber-300 bg-amber-50 text-amber-800",
      };
    case "ACCEPTED_AWAITING_ADVANCE":
      return {
        label: "Accepted, advance pending",
        badgeClass: "border-orange-300 bg-orange-50 text-orange-800",
      };
    case "CONFIRMED":
    case "IN_PROGRESS":
      return {
        label: "Confirmed / In progress",
        badgeClass: "border-primary/30 bg-surface-tint text-primary",
      };
    case "COMPLETED":
      return booking.finalPaid
        ? {
            label: booking.reviewed ? "Completed · Reviewed" : "Completed · Paid",
            badgeClass: "border-emerald-300 bg-emerald-50 text-emerald-800",
          }
        : {
            label: "Completed / Final payment pending",
            badgeClass: "border-amber-300 bg-amber-50 text-amber-800",
          };
    case "REJECTED":
      return {
        label: "Rejected",
        badgeClass: "border-red-200 bg-red-50 text-red-700",
      };
    case "EXPIRED":
      return {
        label: "Expired",
        badgeClass: "border-red-200 bg-red-50 text-red-700",
      };
    case "CANCELLED":
    default:
      return {
        label: "Cancelled",
        badgeClass: "border-border bg-background text-muted",
      };
  }
}

export function FarmerBookingsView() {
  const rawBookings = useSyncExternalStore(
    subscribeStorage,
    getBookingsSnapshot,
    getServerSnapshot
  );
  // Version bump keeps same-tab writes reflected immediately
  const [, setVersion] = useState(0);
  const bookings = parseBookings(rawBookings);

  function bump() {
    setVersion((v) => v + 1);
  }

  function handleCancel(id: string) {
    updateBooking(id, { status: "CANCELLED" });
    bump();
  }

  function handleSimulateAccept(id: string) {
    updateBooking(id, { status: "ACCEPTED_AWAITING_ADVANCE" });
    bump();
  }

  function handleSimulateComplete(id: string) {
    updateBooking(id, {
      status: "COMPLETED",
      resolutionOutcome: "Consultation completed and resolution shared.",
    });
    bump();
  }

  function handleLoadDemo() {
    saveBookings(createDemoBookings());
    bump();
  }

  return (
    <div className="space-y-6">
      {/* Header Row matching wireframe: My Bookings | + New Booking */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            My Bookings
          </h1>
          <p className="mt-1 text-sm text-muted">
            Track technician approvals, pay installments, open consultation chats, and leave reviews.
          </p>
        </div>

        <Link
          href="/dashboard/farmer/book-technician"
          className="btn-agri btn-agri-primary px-5 py-2.5 text-sm font-semibold text-white"
        >
          + New Booking
        </Link>
      </div>

      {bookings.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border bg-surface-solid/85 p-10 text-center">
          <h2 className="text-lg font-bold text-foreground">
            No bookings yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-muted">
            Request a consultation with a verified technician, or load all 5 sample booking states to preview the full payment, chat, and review flow.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/dashboard/farmer/book-technician"
              className="btn-agri btn-agri-primary px-6 py-3 text-sm font-semibold text-white"
            >
              Book Technician
            </Link>
            <button
              type="button"
              onClick={handleLoadDemo}
              className="btn-agri btn-agri-outline border border-border bg-surface-solid px-6 py-3 text-sm font-semibold text-primary hover:border-primary/40 hover:bg-surface-tint"
            >
              Load All 5 Sample States
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const meta = getStatusMeta(booking);
            const isTerminal =
              booking.status === "REJECTED" ||
              booking.status === "EXPIRED" ||
              booking.status === "CANCELLED";

            return (
              <article
                key={booking.id}
                className="rounded-3xl border border-border bg-surface-solid/90 p-5 shadow-xs transition-all hover:border-accent/45 sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h2 className="text-base font-bold text-foreground">
                      {booking.technicianName}{" "}
                      <span className="font-normal text-muted">
                        · {booking.scheduledDate}, {booking.scheduledSlot}
                      </span>
                    </h2>
                    <p className="text-xs text-muted">
                      {booking.cropLabel} · {booking.technicianDistrict} · Fee Rs{" "}
                      {booking.consultationFeeSnapshot}
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${meta.badgeClass}`}
                  >
                    Status: {meta.label}
                  </span>
                </div>

                {/* Action Row matching all 5 wireframe states */}
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  {booking.status === "PENDING_TECHNICIAN" && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleCancel(booking.id)}
                        className="btn-agri btn-agri-outline border border-border bg-surface-solid px-5 py-2 text-xs font-semibold text-foreground hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                      >
                        Cancel Request
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSimulateAccept(booking.id)}
                        className="btn-agri px-3.5 py-1.5 text-[11px] font-semibold text-primary underline underline-offset-2 hover:bg-surface-tint"
                      >
                        Preview: Simulate Tech Accept
                      </button>
                    </>
                  )}

                  {booking.status === "ACCEPTED_AWAITING_ADVANCE" && (
                    <Link
                      href={`/dashboard/farmer/payment?bookingId=${encodeURIComponent(
                        booking.id
                      )}&type=advance`}
                      className="btn-agri btn-agri-primary px-6 py-2.5 text-xs font-semibold text-white"
                    >
                      Pay 20% Advance (Rs {booking.advanceAmount})
                    </Link>
                  )}

                  {(booking.status === "CONFIRMED" ||
                    booking.status === "IN_PROGRESS") && (
                    <>
                      <Link
                        href={`/dashboard/farmer/chats?bookingId=${encodeURIComponent(
                          booking.id
                        )}`}
                        className="btn-agri btn-agri-primary px-6 py-2.5 text-xs font-semibold text-white"
                      >
                        Open Chat
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleSimulateComplete(booking.id)}
                        className="btn-agri px-3.5 py-1.5 text-[11px] font-semibold text-primary underline underline-offset-2 hover:bg-surface-tint"
                      >
                        Preview: Mark Completed
                      </button>
                    </>
                  )}

                  {booking.status === "COMPLETED" && !booking.finalPaid && (
                    <Link
                      href={`/dashboard/farmer/payment?bookingId=${encodeURIComponent(
                        booking.id
                      )}&type=final`}
                      className="btn-agri btn-agri-primary px-6 py-2.5 text-xs font-semibold text-white"
                    >
                      Pay 80% Final (Rs {booking.finalAmount})
                    </Link>
                  )}

                  {booking.status === "COMPLETED" &&
                    booking.finalPaid &&
                    !booking.reviewed && (
                      <Link
                        href={`/dashboard/farmer/review?bookingId=${encodeURIComponent(
                          booking.id
                        )}`}
                        className="btn-agri btn-agri-primary px-6 py-2.5 text-xs font-semibold text-white"
                      >
                        Leave Review
                      </Link>
                    )}

                  {isTerminal && (
                    <Link
                      href="/dashboard/farmer/book-technician"
                      className="btn-agri btn-agri-outline border border-primary/35 bg-surface-solid px-5 py-2 text-xs font-semibold text-primary hover:bg-surface-tint"
                    >
                      Book Another Technician
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
