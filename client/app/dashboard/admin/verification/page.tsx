import type { Metadata } from "next";
import { AdminShell } from "@/components/AdminShell";
import { AdminVerificationView } from "@/components/AdminVerificationView";

export const metadata: Metadata = {
  title: "Technician Verification — Admin | AgriFarm",
};

export default function AdminVerificationPage() {
  return (
    <AdminShell activeKey="verification">
      <AdminVerificationView />
    </AdminShell>
  );
}
