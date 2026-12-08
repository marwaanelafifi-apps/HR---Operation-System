"use client";

import { MapPinOff } from "lucide-react";

/** Blocks the page while a started meeting has lost location access. Clears itself when a reading arrives. */
export function LocationRequiredOverlay() {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-surface-overlay p-4" role="alertdialog" aria-modal="true" aria-labelledby="loc-required-title" aria-describedby="loc-required-body">
      <div className="w-full max-w-md rounded-xl border border-border bg-surface-card p-6 text-center shadow-lg">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-danger-50 text-danger-700 dark:bg-rose-950 dark:text-rose-300">
          <MapPinOff className="h-6 w-6" aria-hidden />
        </span>
        <h2 id="loc-required-title" className="mt-4 text-lg font-semibold text-primary">Location access is needed</h2>
        <p id="loc-required-body" className="mt-2 text-sm leading-6 text-secondary">
          You have a meeting in progress and this device stopped sharing its location. Turn location back on for this
          site; sharing resumes on its own once a reading arrives.
        </p>
        <p className="mt-3 rounded-md bg-danger-50 px-3 py-2 text-xs font-medium text-danger-700 dark:bg-rose-950 dark:text-rose-300">
          Turning location off during a meeting is logged and may lead to a deduction.
        </p>
      </div>
    </div>
  );
}
