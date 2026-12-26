import type { Metadata } from "next";
import { ChangePasswordCard } from "@/components/ChangePasswordCard";
import { FarmerProfileForm } from "@/components/FarmerProfileForm";
import { FarmerShell } from "@/components/FarmerShell";

export const metadata: Metadata = {
  title: "My Profile — Farmer | AgriFarm",
};

export default function FarmerProfilePage() {
  return (
    <FarmerShell activeKey="profile">
      <FarmerProfileForm />
      <ChangePasswordCard />
    </FarmerShell>
  );
}
