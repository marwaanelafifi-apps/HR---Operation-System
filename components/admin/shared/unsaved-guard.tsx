"use client";

import { createContext, useContext, useEffect } from "react";

/**
 * Lets a Settings or HR tab with a save bar tell the page it has unsaved edits, so switching tabs
 * (or following an in-page link to another tab) asks first instead of dropping them.
 */
export type UnsavedGuard = { setDirty: (dirty: boolean) => void; goToTab: (tab: string) => void };

export const UnsavedGuardContext = createContext<UnsavedGuard>({ setDirty: () => {}, goToTab: () => {} });

export function useUnsavedGuard(dirty: boolean): UnsavedGuard {
  const guard = useContext(UnsavedGuardContext);
  useEffect(() => { guard.setDirty(dirty); }, [dirty, guard]);
  useEffect(() => () => guard.setDirty(false), [guard]);
  return guard;
}
