"use client";

import { cn } from "@/lib/utils";

const STATUS_TONE: Record<string, "success" | "warning" | "danger" | "info" | "neutral" | "brand"> = {
  // Leads
  Fresh:        "neutral",
  New:          "info",
  Contacted:    "brand",
  Qualified:    "success",
  Won:          "success",
  Disqualified: "danger",

  // Deals
  Reservation: "info",
  Contract:    "brand",
  Paid:        "success",
  Cancelled:   "danger",

  // Applications (New is shared with Leads above)
  "Under Review":     "info",
  "Interview Scheduled": "brand",
  "Interview Done":   "brand",
  "Second Interview": "brand",
  "Exam Scheduled":   "info",
  Accepted:           "success",
  Rejected:           "danger",

  // Requests
  Waiting:  "warning",
  Approved: "success",
  Declined: "danger",

  // Supplies
  "In Progress": "info",
  Done:          "success",

  // Attendance
  Present: "success",
  Late:    "warning",
  Absent:  "danger",
  Leave:   "info",
};

const TONE_CLASSES = {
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
  className,
}: {
  status: string;
  tone?: keyof typeof TONE_CLASSES;
  className?: string;
}) {
  const resolved = explicitTone ?? STATUS_TONE[status] ?? "neutral";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        TONE_CLASSES[resolved],
        className,
      )}
    >
      {status}
    </span>
  );
}

export { STATUS_TONE, TONE_CLASSES };
