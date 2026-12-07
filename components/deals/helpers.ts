import { CATEGORY_PILL } from "@/lib/category-palette";
import type { CommissionRole, DealStatus } from "@/lib/deals-store";

export const STATUS_COLORS: Record<DealStatus, string> = {
  "Pending approval": "bg-orange-100 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300",
  Reservation: "bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
  Contract:    "bg-sky-100 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300",
  Paid:        "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
  Cancelled:   "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400",
};

export const ROLE_LABELS: Record<CommissionRole, string> = {
  Sales:          "Sales Rep",
  TeamLeader:     "Team Leader",
  Supervisor:     "Supervisor",
  MarketingAgent: "Marketing Agent",
};

export const ROLE_COLORS: Record<CommissionRole, string> = {
  Sales:          CATEGORY_PILL.teal,
  TeamLeader:     CATEGORY_PILL.blue,
  Supervisor:     CATEGORY_PILL.slate,
  MarketingAgent: CATEGORY_PILL.amber,
};
