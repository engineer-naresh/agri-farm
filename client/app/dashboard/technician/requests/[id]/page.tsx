import type { Metadata } from "next";
import { Suspense } from "react";
import { TechnicianRequestDetailView } from "@/components/TechnicianRequestDetailView";
import { TechnicianShell } from "@/components/TechnicianShell";

export const metadata: Metadata = {
  title: "Booking Request — Technician | AgriFarm",
};

function RequestDetailFallback() {
  return (
    <div className="space-y-4">
      <div className="h-24 animate-pulse rounded-3xl bg-surface-tint" />
      <div className="h-80 animate-pulse rounded-3xl bg-surface-tint" />
    </div>
  );
}

async function RequestDetailContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <TechnicianRequestDetailView requestId={id} />;
}

export default function TechnicianRequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <TechnicianShell activeKey="requests" verificationStatusOverride="APPROVED">
      <Suspense fallback={<RequestDetailFallback />}>
        <RequestDetailContent params={params} />
      </Suspense>
    </TechnicianShell>
  );
}
