"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { loadIdentity, saveIdentity, IDENTITY_EVENT, type GlobalIdentity } from "@/lib/identity-store";
import { seedDemoData } from "@/lib/demo-seed";

const FALLBACK: GlobalIdentity = {
  employeeId: "karim-mansour",
  employeeName: "Karim Mansour",
  employeeRole: "CEO / Owner",
  department: "Management",
};

const IdentityContext = createContext<GlobalIdentity>(FALLBACK);

export function IdentityProvider({ children }: { children: ReactNode }) {
  const [identity, setIdentity] = useState<GlobalIdentity>(FALLBACK);

  useEffect(() => {
    seedDemoData();
    setIdentity(loadIdentity());
    const handler = () => setIdentity(loadIdentity());
    window.addEventListener(IDENTITY_EVENT, handler);
    return () => window.removeEventListener(IDENTITY_EVENT, handler);
  }, []);

  return <IdentityContext.Provider value={identity}>{children}</IdentityContext.Provider>;
}

export function useIdentity(): GlobalIdentity {
  return useContext(IdentityContext);
}

export { saveIdentity };
