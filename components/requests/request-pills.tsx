"use client";

import { Clock3, FileText, Palmtree } from "lucide-react";
import { StatusPill } from "@/components/ui/status-pill";
import { CATEGORY_PILL } from "@/lib/category-palette";
import { KIND_LABEL, statusLabel, type RequestKind } from "@/lib/hr-request-items";
import { cn } from "@/lib/utils";

/** Request types keep their own category hue (never a status colour); the label is always shown. */
const KIND_HUE: Record<RequestKind, string> = { leave: CATEGORY_PILL.teal, excuse: CATEGORY_PILL.blue, letter: CATEGORY_PILL.slate };
export const KIND_ICON = { leave: Palmtree, excuse: Clock3, letter: FileText } as const;

export function KindPill({ kind, className }: { kind: RequestKind; className?: string }) {
  const Icon = KIND_ICON[kind];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold", KIND_HUE[kind], className)}>
      <Icon aria-hidden className="h-3 w-3" />{KIND_LABEL[kind]}
    </span>
  );
}

/** Waiting / Approved / Declined / Withdrawn (StatusPill tones), plus the cancel states some excuses carry. */
export function RequestStatusPill({ status }: { status: string }) {
  const label = statusLabel(status);
  const tone = status === "approved" ? "success" : status === "rejected" || status === "cancelled" ? "danger" : status === "withdrawn" ? "neutral" : "warning";
  return <StatusPill status={label} tone={tone} />;
}
