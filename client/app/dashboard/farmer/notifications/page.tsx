import type { Metadata } from "next";
import { FarmerNotificationsView } from "@/components/FarmerNotificationsView";
import { FarmerShell } from "@/components/FarmerShell";

export const metadata: Metadata = {
  title: "Notifications — Farmer | AgriFarm",
};

export default function FarmerNotificationsPage() {
  return (
    <FarmerShell activeKey="notifications">
      <FarmerNotificationsView />
    </FarmerShell>
  );
}
