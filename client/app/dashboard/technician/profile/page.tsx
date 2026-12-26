import type { Metadata } from "next";
import { ChangePasswordCard } from "@/components/ChangePasswordCard";
import { TechnicianProfileAvailabilityView } from "@/components/TechnicianProfileAvailabilityView";
import { TechnicianShell } from "@/components/TechnicianShell";

export const metadata: Metadata = {
  title: "Profile & Availability — Technician | AgriFarm",
};

export default function TechnicianProfilePage() {
  return (
    <TechnicianShell activeKey="profile">
      <TechnicianProfileAvailabilityView />
      <ChangePasswordCard />
    </TechnicianShell>
  );
}
