import type { Metadata } from "next";
import { Suspense } from "react";
import { TechnicianChatView } from "@/components/TechnicianChatView";
import { TechnicianShell } from "@/components/TechnicianShell";

export const metadata: Metadata = {
  title: "Consultation Chat — Technician | AgriFarm",
};

function ChatFallback() {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[240px_1fr]">
      <div className="h-64 animate-pulse rounded-3xl bg-surface-tint" />
      <div className="h-[520px] animate-pulse rounded-3xl bg-surface-tint" />
    </div>
  );
}

export default function TechnicianChatPage() {
  return (
    <TechnicianShell activeKey="chat" verificationStatusOverride="APPROVED">
      <Suspense fallback={<ChatFallback />}>
        <TechnicianChatView />
      </Suspense>
    </TechnicianShell>
  );
}
