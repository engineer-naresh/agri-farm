import type { Metadata } from "next";
import { TechnicianNotificationsView } from "@/components/TechnicianNotificationsView";
import { TechnicianShell } from "@/components/TechnicianShell";

export const metadata: Metadata = {
  title: "Notifications — Technician | AgriFarm",
};

export default function TechnicianNotificationsPage() {
  return (
    <TechnicianShell activeKey="notifications">
      <TechnicianNotificationsView />
    </TechnicianShell>
  );
}
