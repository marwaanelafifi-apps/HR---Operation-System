"use client";

import { cn } from "@/lib/utils";

/** A row of toggle buttons that filter one list. Wraps on small screens instead of scrolling sideways. */
export function FilterButtons<T extends string>({ label, options, value, onChange, className }: {
  label: string;
  options: { key: T; label: string; count?: number }[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn("flex flex-wrap gap-1.5", className)}>
      {options.map(o => {
        const on = o.key === value;
        return (
          <button
            key={o.key}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.key)}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-md border px-3 text-sm font-medium transition-colors duration-fast",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2",
              on
                ? "border-brand-700 bg-brand-700 text-on-brand"
                : "border-border bg-surface-card text-secondary hover:bg-brand-50 hover:text-primary dark:hover:bg-brand-950",
            )}
          >
            {o.label}
            {o.count !== undefined && (
              <span className={cn("min-w-[1.25rem] rounded-full px-1.5 text-center text-xs font-semibold tabular-nums", on ? "bg-white/20" : "bg-brand-50 text-brand-700 dark:bg-slate-800 dark:text-brand-300")}>
                {o.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
