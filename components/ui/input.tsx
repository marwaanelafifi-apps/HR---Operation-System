"use client";

import { type InputHTMLAttributes, forwardRef } from "react";
import { cn } from "@/lib/utils";
import { autoDirType } from "@/lib/text-direction";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      className={cn(
        "flex h-10 w-full rounded-md border border-border bg-surface-card px-3 py-2 text-sm text-primary",
        "file:border-0 file:bg-transparent file:text-sm file:font-medium",
        "placeholder:text-muted",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-1",
        "disabled:cursor-not-allowed disabled:opacity-50",
        "aria-[invalid=true]:border-danger-500",
        "transition-colors duration-fast",
        className,
      )}
      ref={ref}
      // Free text (names, addresses) follows the typed script; emails, phones and numbers stay LTR.
      dir={autoDirType(type) ? "auto" : undefined}
      {...props}
    />
  ),
);
Input.displayName = "Input";
