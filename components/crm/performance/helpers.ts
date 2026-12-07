import { useState } from "react";
import { type Employee } from "@/lib/employees-store";
import { salesProgressForPeriod, getSalesEmployees } from "@/lib/deals-store";
import { loadRequests } from "@/lib/requests-store";

// Pure helpers live in lib/ so they can be unit-tested.
export {
  isMapsUrl, liveDuration, fmtDays, fmtD, netTone, netLabel,
  fmtDuration, isWeekend, periodMonthsFor,
} from "@/lib/crm-perf-helpers";

export function formatTimestamp(iso: string) {
  return new Date(iso).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit", hour12: true });
}

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export const MONTH_LABELS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Active Sales employees from the live store. */
export function useSalesEmployees(): Employee[] {
  const [list] = useState<Employee[]>(() => getSalesEmployees());
  return list;
}

type ProgressArgs = Parameters<typeof salesProgressForPeriod>;
/** Sales-target progress for the live Sales team. */
export function liveSalesProgress(deals: ProgressArgs[0], period: ProgressArgs[1], year: number, month?: number) {
  return salesProgressForPeriod(deals, period, year, month, getSalesEmployees());
}

export function meetingsForEmployee(employeeName: string, date: string) {
  return loadRequests().visits.filter(v => v.employeeName === employeeName && v.date === date);
}

export function countMeetingsForEmployee(employeeName: string, date: string): number {
  return meetingsForEmployee(employeeName, date).length;
}

/** Compact EGP formatter — kept for backward compat; prefer fmtEGP from lib/format. */
export function fmtEGPCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M EGP`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}k EGP`;
  return `${n.toLocaleString("en-EG")} EGP`;
}
