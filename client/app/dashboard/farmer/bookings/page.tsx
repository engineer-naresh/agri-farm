import type { Metadata } from "next";
import { FarmerBookingsView } from "@/components/FarmerBookingsView";
import { FarmerShell } from "@/components/FarmerShell";

export const metadata: Metadata = {
  title: "My Bookings — Farmer | AgriFarm",
};

export default function FarmerBookingsPage() {
  return (
    <FarmerShell activeKey="bookings">
      <FarmerBookingsView />
    </FarmerShell>
  );
}
