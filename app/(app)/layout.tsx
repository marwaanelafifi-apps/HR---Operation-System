"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getSession, loadEmployees } from "@/lib/employees-store";

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  // Nothing under app/(app) renders until the session check has passed.
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    const sid = getSession();
    if (!sid) { router.replace("/login"); return; }
    // Force the first-login password change before any app route is served.
    const emp = loadEmployees().find(e => e.id === sid);
    if (emp?.mustChangePassword) { router.replace("/change-password"); return; }
    setAllowed(true);
  }, [router]);

  return <AppShell>{allowed ? children : null}</AppShell>;
}
