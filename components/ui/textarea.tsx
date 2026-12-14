"use client";

import { type TextareaHTMLAttributes, forwardRef } from "react";
import { cn } from "@/lib/utils";

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      className={cn(
        "flex min-h-[80px] w-full rounded-md border border-border bg-surface-card px-3 py-2 text-sm text-primary",
        "placeholder:text-muted",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-1",
        "disabled:cursor-not-allowed disabled:opacity-50",
        "aria-[invalid=true]:border-danger-500",
        "transition-colors duration-fast",
        className,
      )}
      ref={ref}
      // Typed Arabic (notes, reasons, messages) reads right-to-left on its own; the UI stays English.
      dir="auto"
      {...props}
    />
  ),
);
Textarea.displayName = "Textarea";
