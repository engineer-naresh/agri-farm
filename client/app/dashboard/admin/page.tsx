import type { Metadata } from "next";
import { AdminDashboardView } from "@/components/AdminDashboardView";
import { AdminShell } from "@/components/AdminShell";

export const metadata: Metadata = {
  title: "Admin Dashboard — AgriFarm",
};

export default function AdminDashboardPage() {
  return (
    <AdminShell activeKey="dashboard">
      <AdminDashboardView />
    </AdminShell>
  );
}
