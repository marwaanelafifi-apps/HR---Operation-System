"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { loadIdentity, saveIdentity, GUEST_IDENTITY, IDENTITY_EVENT, type GlobalIdentity } from "@/lib/identity-store";
import { seedDemoData } from "@/lib/demo-seed";
import { migrateLegacyPasswords } from "@/lib/employees-store";

// Before hydration (and without a session) the identity is a guest with no role, so it can open
// nothing. The real identity comes from the session (see lib/identity-store).
const IdentityContext = createContext<GlobalIdentity>(GUEST_IDENTITY);
// False during SSR and the first client render, while `identity` is still the guest.
// Route guards wait for it before deciding anything.
const IdentityReadyContext = createContext(false);

export function IdentityProvider({ children }: { children: ReactNode }) {
  const [identity, setIdentity] = useState<GlobalIdentity>(GUEST_IDENTITY);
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
