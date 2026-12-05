"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { loadIdentity, saveIdentity, IDENTITY_EVENT, type GlobalIdentity } from "@/lib/identity-store";
import { seedDemoData } from "@/lib/demo-seed";
import { migrateLegacyPasswords } from "@/lib/employees-store";

const FALLBACK: GlobalIdentity = {
  employeeId: "karim-mansour",
  employeeName: "Karim Mansour",
  employeeRole: "CEO / Owner",
  department: "Management",
};

const IdentityContext = createContext<GlobalIdentity>(FALLBACK);
// False during SSR and the first client render, while `identity` is still the fallback.
// Route guards must wait for it so the fallback's full access never leaks to another role.
const IdentityReadyContext = createContext(false);

export function IdentityProvider({ children }: { children: ReactNode }) {
  const [identity, setIdentity] = useState<GlobalIdentity>(FALLBACK);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    seedDemoData();
    void migrateLegacyPasswords(); // hash + delete any plaintext left by older builds
    setIdentity(loadIdentity());
    setReady(true);
    const handler = () => setIdentity(loadIdentity());
    window.addEventListener(IDENTITY_EVENT, handler);
    return () => window.removeEventListener(IDENTITY_EVENT, handler);
  }, []);

  return (
    <IdentityReadyContext.Provider value={ready}>
      <IdentityContext.Provider value={identity}>{children}</IdentityContext.Provider>
    </IdentityReadyContext.Provider>
  );
}

/** True once the real identity has been read from storage on the client. */
export function useIdentityReady(): boolean {
  return useContext(IdentityReadyContext);
}

export function useIdentity(): GlobalIdentity {
  return useContext(IdentityContext);
}

export { saveIdentity };
