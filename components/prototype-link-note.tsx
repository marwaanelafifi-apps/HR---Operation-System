import { Info } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Honest-labelling note for links sent to people (apply, exam, welcome, reset links).
 * In the prototype, data lives in this browser's storage, so the recipient's device cannot open them.
 * Remove once the backend phase serves these pages from a database.
 */
export function PrototypeLinkNote({ className }: { className?: string }) {
  return (
    <p className={cn("flex items-start gap-1.5 text-xs leading-5 text-amber-800 dark:text-amber-300", className)}>
      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
      <span>Prototype: this link only opens on this device until the backend phase.</span>
    </p>
  );
}
