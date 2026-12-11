"use client";

import { cn } from "@/lib/utils";
import { type ReactNode } from "react";

export function StatTile({
  label,
  value,
  sub,
  icon,
  tone = "default",
  className,
}: {
  label: string;
  value: ReactNode;
  sub?: string;
  icon?: ReactNode;
  tone?: "default" | "success" | "warning" | "danger" | "info" | "brand";
  className?: string;
}) {
  const toneClasses = {
    default: "border-border",
    // Palette shades: opacity modifiers on var() tokens generate no CSS.
    success: "border-emerald-200 dark:border-emerald-900",
    warning: "border-amber-200 dark:border-amber-900",
    danger:  "border-rose-200 dark:border-rose-900",
    info:    "border-blue-200 dark:border-blue-900",
    brand:   "border-brand-100",
  };

  return (
    <div
      className={cn(
        "rounded-md border bg-surface-card p-4 shadow-sm",
        toneClasses[tone],
        className,
      )}
    >
      <div className="flex items-start justify-between">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
        {icon && <span className="text-muted">{icon}</span>}
      </div>
      <p className="mt-1.5 text-2xl font-bold tabular-nums text-primary">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
    </div>
  );
}
