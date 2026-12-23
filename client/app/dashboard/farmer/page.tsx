import type { Metadata } from "next";
import { FarmerDashboard } from "@/components/FarmerDashboard";
import { FarmerShell } from "@/components/FarmerShell";

export const metadata: Metadata = {
  title: "Farmer Dashboard — AgriFarm",
};

export default function FarmerDashboardPage() {
  return (
    <FarmerShell activeKey="dashboard">
      <FarmerDashboard />
    </FarmerShell>
  );
}
