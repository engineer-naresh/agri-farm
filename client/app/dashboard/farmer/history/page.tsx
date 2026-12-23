import type { Metadata } from "next";
import { FarmerHistoryView } from "@/components/FarmerHistoryView";
import { FarmerShell } from "@/components/FarmerShell";

export const metadata: Metadata = {
  title: "History — Farmer | AgriFarm",
};

export default function FarmerHistoryPage() {
  return (
    <FarmerShell activeKey="history">
      <FarmerHistoryView />
    </FarmerShell>
  );
}
