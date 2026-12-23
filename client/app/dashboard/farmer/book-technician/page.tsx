import type { Metadata } from "next";
import { Suspense } from "react";
import { BookTechnicianView } from "@/components/BookTechnicianView";
import { FarmerShell } from "@/components/FarmerShell";

export const metadata: Metadata = {
  title: "Book Technician — Farmer | AgriFarm",
};

function BookTechnicianFallback() {
  return (
    <div className="space-y-4">
      <div className="h-12 animate-pulse rounded-2xl bg-surface-tint" />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_340px]">
        <div className="h-72 animate-pulse rounded-3xl bg-surface-tint" />
        <div className="h-96 animate-pulse rounded-3xl bg-surface-tint" />
      </div>
    </div>
  );
}

export default function BookTechnicianPage() {
  return (
    <FarmerShell activeKey="bookings">
      <Suspense fallback={<BookTechnicianFallback />}>
        <BookTechnicianView />
      </Suspense>
    </FarmerShell>
  );
}
