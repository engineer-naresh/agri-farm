import type { Metadata } from "next";
import { TechnicianVerificationView } from "@/components/TechnicianVerificationView";

export const metadata: Metadata = {
  title: "Get Verified — Technician | AgriFarm",
};

export default function TechnicianVerificationPage() {
  return <TechnicianVerificationView />;
}
