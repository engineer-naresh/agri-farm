import type { Metadata } from "next";
import { Suspense } from "react";
import { FarmerReviewView } from "@/components/FarmerReviewView";
import { FarmerShell } from "@/components/FarmerShell";

export const metadata: Metadata = {
  title: "Review Technician — Farmer | AgriFarm",
};

function ReviewFallback() {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="h-32 animate-pulse rounded-3xl bg-surface-tint" />
      <div className="h-56 animate-pulse rounded-3xl bg-surface-tint" />
    </div>
  );
}

export default function FarmerReviewPage() {
  return (
    <FarmerShell activeKey="bookings">
      <Suspense fallback={<ReviewFallback />}>
        <FarmerReviewView />
      </Suspense>
    </FarmerShell>
  );
}
