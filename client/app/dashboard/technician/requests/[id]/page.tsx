import type { Metadata } from "next";
import { TechnicianRequestDetailView } from "@/components/TechnicianRequestDetailView";
import { TechnicianShell } from "@/components/TechnicianShell";

export const metadata: Metadata = {
  title: "Booking Request — Technician | AgriFarm",
};

export default async function TechnicianRequestDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <TechnicianShell activeKey="requests" verificationStatusOverride="APPROVED">
      <TechnicianRequestDetailView requestId={id} />
    </TechnicianShell>
  );
}
