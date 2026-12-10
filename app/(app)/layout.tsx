"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { clearSession, getSession, loadEmployees } from "@/lib/employees-store";
import { sessionGate } from "@/lib/sign-in";
import { logAuthEvent } from "@/lib/auth-audit";

/** How often an open tab re-checks that its employee is still active. */
const SESSION_RECHECK_MS = 30_000;

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  // Nothing under app/(app) renders until the session check has passed.
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    let ended = false;
    function check() {
      if (ended) return;
      const sid = getSession();
      const employees = loadEmployees();
      const gate = sessionGate(sid, employees);
      if (gate === "ok") { setAllowed(true); return; }
      ended = true;
      setAllowed(false);
      if (gate === "inactive" && sid) {
        // Deactivated while signed in: end the session on this device.
        const emp = employees.find(e => e.id === sid);
        clearSession();
        logAuthEvent({ employeeId: sid, employeeName: emp?.name, action: "session_ended_inactive" });
        router.replace("/login?ended=1");
        return;
      }
      if (gate === "signed_out") { if (sid) clearSession(); router.replace("/login"); return; }
      // Force the first-login password change before any app route is served.
      router.replace("/change-password");
    }

    check();
    // Re-check when another tab changes employees or the session, when the tab comes back, and
    // periodically (a deactivation in this browser happens in another tab).
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === "opshub_employees" || e.key === "opshub_session") check();
    };
    const onVisible = () => { if (document.visibilityState === "visible") check(); };
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(check, SESSION_RECHECK_MS);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
    };
  }, [router]);

  return <AppShell>{allowed ? children : null}</AppShell>;
}
