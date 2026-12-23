"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { getAuthSession, getDashboardPathForRole } from "@/lib/auth";

export default function DashboardRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    const session = getAuthSession();
    if (!session) {
      router.replace("/login");
      return;
    }
    router.replace(getDashboardPathForRole(session.role));
  }, [router]);

  return (
    <div className="agri-contour-bg flex min-h-screen items-center justify-center px-4">
      <div className="agri-card rounded-3xl px-8 py-6 text-center text-sm font-medium text-muted">
        Redirecting to your dashboard...
      </div>
    </div>
  );
}
