import type { Metadata } from "next";
import { TechnicianDashboardView } from "@/components/TechnicianDashboardView";
import { TechnicianShell } from "@/components/TechnicianShell";

export const metadata: Metadata = {
  title: "Technician Dashboard — AgriFarm",
};

export default function TechnicianDashboardPage() {
  return (
    <TechnicianShell activeKey="dashboard" verificationStatusOverride="APPROVED">
      <TechnicianDashboardView defaultTab="requests" />
    </TechnicianShell>
  );
}
