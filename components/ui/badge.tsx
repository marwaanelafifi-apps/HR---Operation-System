import { type HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const styles = {
  default: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  success: "bg-success-50 text-success-700 dark:bg-emerald-950 dark:text-emerald-300",
  warning: "bg-warning-50 text-warning-700 dark:bg-amber-950 dark:text-amber-300",
  danger:  "bg-danger-50 text-danger-700 dark:bg-rose-950 dark:text-rose-300",
  info:    "bg-info-50 text-info-700 dark:bg-blue-950 dark:text-blue-300",
  brand:   "bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300",
};

export function Badge({ className, tone = "default", ...props }: HTMLAttributes<HTMLSpanElement> & { tone?: keyof typeof styles }) {
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold", styles[tone], className)} {...props} />;
}
