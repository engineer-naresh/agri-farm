import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminRecordsView } from "@/components/AdminRecordsView";
import { AdminShell } from "@/components/AdminShell";

export const metadata: Metadata = {
  title: "Records — Admin | AgriFarm",
};

function RecordsFallback() {
  return (
    <div className="space-y-4">
      <div className="h-12 animate-pulse rounded-full bg-surface-tint" />
      <div className="h-72 animate-pulse rounded-3xl bg-surface-tint" />
    </div>
  );
}

export default function AdminRecordsPage() {
  return (
    <AdminShell activeKey="records">
      <Suspense fallback={<RecordsFallback />}>
        <AdminRecordsView />
      </Suspense>
    </AdminShell>
  );
}
