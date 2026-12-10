"use client";

import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Sticky bar for Settings tabs that save on demand. Shows while there are unsaved changes and
 * briefly after a save. Kept clear of the floating chat button in the bottom-right corner.
 */
export function SaveBar({ dirty, saved, error, onSave, onDiscard, saveLabel = "Save changes", note }: {
  dirty: boolean;
  saved: boolean;
  error?: string;
  onSave: () => void;
  onDiscard: () => void;
  saveLabel?: string;
  note?: string;
}) {
  if (!dirty && !saved && !error) return null;
  return (
    <div className="sticky bottom-3 z-20 mr-16 sm:mr-20">
      <div
        className={cn(
          "flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border px-4 py-3 shadow-md",
          error ? "border-danger-500/30 bg-danger-50 dark:bg-rose-950" : "border-border bg-surface-card",
        )}
      >
        <span role="status" className="sr-only">{error ? error : dirty ? "Unsaved changes" : "Saved"}</span>
        <p aria-hidden className={cn("min-w-0 flex-1 text-sm", error ? "text-danger-700 dark:text-rose-200" : "text-primary")}>
          {error ? error : dirty ? <><span className="font-semibold">Unsaved changes</span>{note && <span className="text-secondary"> · {note}</span>}</> : (
            <span className="inline-flex items-center gap-1.5 font-semibold text-success-700 dark:text-emerald-300"><Check className="h-4 w-4" aria-hidden />Saved in this browser</span>
          )}
        </p>
        {dirty && (
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={onDiscard}>Discard</Button>
            <Button size="sm" onClick={onSave}>{saveLabel}</Button>
          </div>
        )}
      </div>
    </div>
  );
}
