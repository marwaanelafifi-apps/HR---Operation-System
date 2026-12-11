"use client";

import { cn } from "@/lib/utils";
import { CATEGORY_PILL, type CategoryHue } from "@/lib/category-palette";

type SemanticTone = "success" | "warning" | "danger" | "info" | "neutral" | "brand";
/** A semantic tone, or a category hue (lib/category-palette) where neighbouring stages of one
 *  pipeline need more hues than the semantic set has. */
type Tone = SemanticTone | Exclude<CategoryHue, "teal" | "blue" | "green" | "amber" | "rose" | "slate">;

const STATUS_TONE: Record<string, Tone> = {
  // Leads
  Fresh:        "neutral",
  New:          "info",
  Contacted:    "warning",
  Qualified:    "brand",
  Won:          "success",
  Disqualified: "danger",

  // Deals
  "Pending approval": "orange",
  Reservation: "info",
  Contract:    "brand",
  Paid:        "success",
  Cancelled:   "danger",

  // Applications (New is shared with Leads above)
  "Under Review":     "info",
  "Interview Scheduled": "brand",
  "Interview Done":   "neutral",
  "Second Interview": "orange",
  "Exam Scheduled":   "cyan",
  Accepted:           "success",
  Rejected:           "danger",

  // Requests
  Waiting:  "warning",
  Approved: "success",
  Declined: "danger",

  // Client requests: the person's day against the daily requests target
  "On target":     "success",
  "In progress":   "warning",
  "Missed target": "danger",

  // Supplies
  "In Progress": "info",
  Done:          "success",

  // Attendance
  Present: "success",
  Late:    "warning",
  Absent:  "danger",
  Leave:   "info",
};

const TONE_CLASSES: Record<Tone, string> = {
  cyan:    CATEGORY_PILL.cyan,
  orange:  CATEGORY_PILL.orange,
  success: "bg-success-50 text-success-700 dark:bg-emerald-950 dark:text-emerald-300",
  warning: "bg-warning-50 text-warning-700 dark:bg-amber-950 dark:text-amber-300",
  danger:  "bg-danger-50 text-danger-700 dark:bg-rose-950 dark:text-rose-300",
  info:    "bg-info-50 text-info-700 dark:bg-blue-950 dark:text-blue-300",
  neutral: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  brand:   "bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300",
};

export function StatusPill({
  status,
  tone: explicitTone,
  hue,
  className,
}: {
  status: string;
  tone?: Tone;
  /** A category hue for pipelines whose neighbouring stages need distinct colours (wins over tone). */
  hue?: CategoryHue;
  className?: string;
}) {
  const resolved = explicitTone ?? STATUS_TONE[status] ?? "neutral";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        hue ? CATEGORY_PILL[hue] : TONE_CLASSES[resolved],
        className,
      )}
    >
      {status}
    </span>
  );
}

export { STATUS_TONE, TONE_CLASSES };
