"use client";

// Temporary inline confirmation that replaced the browser confirm() calls in Phase 2.
// Phase 3 replaces it with the shared Radix ConfirmDialog; keep the props small so the swap is mechanical.

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

export function InlineConfirm({
  message,
  confirmLabel = "Confirm",
  onConfirm,
  onCancel,
  className,
}: {
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  className?: string;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const onCancelRef = useRef(onCancel);
  useEffect(() => { onCancelRef.current = onCancel; }, [onCancel]);

  // Focus the safe choice once when shown, and let Escape cancel.
  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onCancelRef.current(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div
      role="alertdialog"
      aria-label={message}
      className={cn(
        "flex flex-wrap items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200",
        className,
      )}
    >
      <span className="mr-auto">{message}</span>
      <button
        ref={cancelRef}
        type="button"
        onClick={onCancel}
        className="rounded-md px-2.5 py-1 font-semibold text-slate-600 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700/40 dark:text-slate-300 dark:hover:bg-slate-800"
      >
        Cancel
      </button>
      <button
        type="button"
        onClick={onConfirm}
        className="rounded-md bg-rose-600 px-2.5 py-1 font-semibold text-white hover:bg-rose-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/50"
      >
        {confirmLabel}
      </button>
    </div>
  );
}
