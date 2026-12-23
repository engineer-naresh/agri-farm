import type { Metadata } from "next";
import { TechnicianDashboardView } from "@/components/TechnicianDashboardView";
import { TechnicianShell } from "@/components/TechnicianShell";

export const metadata: Metadata = {
  title: "Booking Requests — Technician | AgriFarm",
};

export default function TechnicianRequestsPage() {
  return (
    <TechnicianShell activeKey="requests" verificationStatusOverride="APPROVED">
      <TechnicianDashboardView defaultTab="requests" />
    </TechnicianShell>
  );
}
