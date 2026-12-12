"use client";

import { Zap } from "lucide-react";
import { StatusPill } from "@/components/ui/status-pill";
import type { CategoryHue } from "@/lib/category-palette";
import type { SupplyStatus } from "@/lib/office-supplies-store";
import { SUPPLY_STATUS_LABEL } from "@/lib/office-supplies-view";
import { cn } from "@/lib/utils";

/** Neighbouring stages never share a hue; the word always says the status too. */
const STATUS_HUE: Record<SupplyStatus, CategoryHue> = {
  New: "blue",
  "In Progress": "amber",
  Done: "green",
  Cancelled: "slate",
  Withdrawn: "cyan",
};

export function SupplyStatusPill({ status, className }: { status: SupplyStatus; className?: string }) {
  return <StatusPill status={SUPPLY_STATUS_LABEL[status]} hue={STATUS_HUE[status]} className={className} />;
}

/** Urgent gets a chip with an icon; Normal is plain text so urgent rows stand out. */
export function UrgencyChip({ urgency, className }: { urgency: "Normal" | "Urgent"; className?: string }) {
  if (urgency === "Normal") return <span className={cn("text-sm text-muted", className)}>Normal</span>;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full bg-danger-50 px-2.5 py-0.5 text-xs font-semibold text-danger-700 dark:bg-rose-950 dark:text-rose-300", className)}>
      <Zap className="h-3 w-3" aria-hidden /> Urgent
    </span>
  );
}
