"use client";

import { type ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Timeline({ children, className }: { children: ReactNode; className?: string }) {
  return <ol className={cn("relative space-y-4 border-l-2 border-border pl-6", className)}>{children}</ol>;
}

export function TimelineItem({
  icon,
  title,
  time,
  children,
  className,
}: {
  icon?: ReactNode;
  title: string;
  time?: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <li className={cn("relative", className)}>
      <span className="absolute -left-[31px] flex h-5 w-5 items-center justify-center rounded-full border-2 border-border bg-surface-card text-muted">
        {icon ?? <span className="h-1.5 w-1.5 rounded-full bg-brand-600" />}
      </span>
      <div>
        <p className="text-sm font-medium text-primary">{title}</p>
        {time && <p className="text-xs text-muted">{time}</p>}
        {children && <div className="mt-1 text-sm text-secondary">{children}</div>}
      </div>
    </li>
  );
}
