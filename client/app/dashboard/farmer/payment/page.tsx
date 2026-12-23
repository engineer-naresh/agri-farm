import type { Metadata } from "next";
import { Suspense } from "react";
import { FarmerPaymentView } from "@/components/FarmerPaymentView";
import { FarmerShell } from "@/components/FarmerShell";

export const metadata: Metadata = {
  title: "Payment — Farmer | AgriFarm",
};

function PaymentFallback() {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="h-36 animate-pulse rounded-3xl bg-surface-tint" />
      <div className="h-24 animate-pulse rounded-2xl bg-surface-tint" />
      <div className="h-14 animate-pulse rounded-full bg-surface-tint" />
    </div>
  );
}

export default function FarmerPaymentPage() {
  return (
    <FarmerShell activeKey="bookings">
      <Suspense fallback={<PaymentFallback />}>
        <FarmerPaymentView />
      </Suspense>
    </FarmerShell>
  );
}
