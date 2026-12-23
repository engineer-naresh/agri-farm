import type { Metadata } from "next";
import { Suspense } from "react";
import { FarmerChatsView } from "@/components/FarmerChatsView";
import { FarmerShell } from "@/components/FarmerShell";

export const metadata: Metadata = {
  title: "Chats — Farmer | AgriFarm",
};

function ChatsFallback() {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_1fr]">
      <div className="h-64 animate-pulse rounded-3xl bg-surface-tint" />
      <div className="h-[540px] animate-pulse rounded-3xl bg-surface-tint" />
    </div>
  );
}

export default function FarmerChatsPage() {
  return (
    <FarmerShell activeKey="chats">
      <Suspense fallback={<ChatsFallback />}>
        <FarmerChatsView />
      </Suspense>
    </FarmerShell>
  );
}
