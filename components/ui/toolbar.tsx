"use client";

import { type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Search } from "lucide-react";

export function Toolbar({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)}>
      {children}
    </div>
  );
}

export function ToolbarSearch({
  value,
  onChange,
  placeholder = "Search…",
  ariaLabel,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Accessible name; defaults to the placeholder. */
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <input
        type="search"
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        className={cn(
          // 16 px below 640 px so iOS does not zoom into the field
          "h-9 w-full rounded-md border border-border bg-surface-card pl-8 pr-3 text-base text-primary sm:text-sm",
          "placeholder:text-muted",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600",
          "min-w-[180px]",
        )}
      />
    </div>
  );
}

export function ToolbarFilter({
  label,
  value,
  options,
  onChange,
  ariaLabel,
  className,
}: {
  label?: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  /** Accessible name when there is no visible `label`. */
  ariaLabel?: string;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-1.5", className)}>
      {label && <span className="text-xs font-medium text-muted">{label}</span>}
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        aria-label={ariaLabel ?? label}
        className="h-9 rounded-md border border-border bg-surface-card px-2.5 pr-7 text-base text-primary focus:outline-none focus:ring-2 focus:ring-brand-600 sm:text-sm"
      >
        {options.map(o => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </div>
  );
}
