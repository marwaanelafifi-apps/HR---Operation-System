import type { PublicHoliday } from "@/lib/work-schedule";

export const KIND_LABEL: Record<PublicHoliday["kind"], string> = { civil: "Civil", islamic: "Islamic", coptic: "Coptic" };
export const KIND_COLOR: Record<PublicHoliday["kind"], string> = {
  civil:   "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-200",
  islamic: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
  coptic:  "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200",
};
