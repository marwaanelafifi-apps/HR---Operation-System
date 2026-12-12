"use client";

import { type ReactNode } from "react";
import * as LabelPrimitive from "@radix-ui/react-label";
import { cn } from "@/lib/utils";

export function FormField({
  label,
  htmlFor,
  help,
  error,
  required,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  help?: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <LabelPrimitive.Root
        htmlFor={htmlFor}
        className="text-sm font-medium text-primary"
      >
        {label}
        {required && <span className="ml-0.5 text-danger-500">*</span>}
      </LabelPrimitive.Root>
      {children}
      {error && <p id={htmlFor ? `${htmlFor}-error` : undefined} className="text-xs text-danger-700 dark:text-rose-300">{error}</p>}
      {help && !error && <p id={htmlFor ? `${htmlFor}-help` : undefined} className="text-xs text-muted">{help}</p>}
    </div>
  );
}
