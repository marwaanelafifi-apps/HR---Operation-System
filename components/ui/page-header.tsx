"use client";

import { type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("mb-6", className)}>
      <div className="flex items-start justify-between gap-4">
        <div>
          {eyebrow && (
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-700 dark:text-brand-300">
              {eyebrow}
            </p>
          )}
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.02em] text-primary">{title}</h1>
          {description && <p className="mt-1 text-pretty text-sm text-muted">{description}</p>}
        </div>
        {actions && <div className="flex items-center gap-2 pt-1">{actions}</div>}
      </div>
    </header>
  );
}
