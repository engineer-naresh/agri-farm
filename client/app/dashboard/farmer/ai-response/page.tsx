import type { Metadata } from "next";
import { Suspense } from "react";
import { FarmerAiResponseView } from "@/components/FarmerAiResponseView";
import { FarmerShell } from "@/components/FarmerShell";

export const metadata: Metadata = {
  title: "AI Response — Farmer | AgriFarm",
};

function AiResponseFallback() {
  return (
    <div className="space-y-4">
      <div className="h-64 animate-pulse rounded-3xl bg-surface-tint sm:h-80" />
      <div className="h-24 animate-pulse rounded-3xl bg-surface-tint" />
      <div className="h-52 animate-pulse rounded-3xl bg-surface-tint" />
    </div>
  );
}

export default function FarmerAiResponsePage() {
  return (
    <FarmerShell activeKey="dashboard">
      <Suspense fallback={<AiResponseFallback />}>
        <FarmerAiResponseView />
      </Suspense>
    </FarmerShell>
  );
}
