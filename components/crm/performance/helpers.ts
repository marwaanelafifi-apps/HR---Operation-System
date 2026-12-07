import { useState } from "react";
import { type Employee } from "@/lib/employees-store";
import { salesProgressForPeriod, getSalesEmployees } from "@/lib/deals-store";
import { loadRequests } from "@/lib/requests-store";
import { type SummaryPeriod } from "./types";

export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function isMapsUrl(url: string): boolean {
  try {
    const h = new URL(url).hostname.replace(/^www\./, "");
    return h === "google.com" || h === "maps.google.com" || h === "maps.app.goo.gl" || h === "goo.gl" || h.endsWith(".google.com");
  } catch { return false; }
}

export function formatTimestamp(iso: string) {
  return new Date(iso).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit", hour12: true });
}

export function liveDuration(startedAt: string, closedAt?: string): string {
  const start = new Date(startedAt).getTime();
  const end = closedAt ? new Date(closedAt).getTime() : Date.now();
  const mins = Math.floor((end - start) / 60000);
  if (mins < 60) return `${mins}m`;
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

export function fmtDays(n: number): string {
  if (n === 0.25) return "¼ day";
  if (n === 0.5) return "½ day";
  if (n === 0.75) return "¾ day";
  return `${n} ${n === 1 ? "day" : "days"}`;
}

export function fmtD(n: number): string {
  return `${Number(n.toFixed(2))}d`;
}

export function netTone(net: number): string {
  if (net > 0) return "text-emerald-700 dark:text-emerald-400";
  if (net < 0) return "text-rose-600 dark:text-rose-400";
  return "text-slate-400";
}

export function netLabel(net: number): string {
  if (net === 0) return "—";
  return `${net > 0 ? "+" : "−"}${fmtD(Math.abs(net))}`;
}

export function fmtDuration(seconds?: number): string | null {
  if (!seconds || seconds <= 0) return null;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m === 0) return `${s}s`;
  return s === 0 ? `${m}m` : `${m}m ${s}s`;
}

export function isWeekend(year: number, month: number, day: number) {
  const dow = new Date(year, month, day).getDay();
  return dow === 5 || dow === 6; // Friday/Saturday for Egypt
}

export function periodMonthsFor(period: SummaryPeriod, currentMonth: number): number[] {
  if (period === "month") return [currentMonth];
  if (period === "year") return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const q = parseInt(period.slice(1), 10);
  const start = (q - 1) * 3;
  return [start, start + 1, start + 2];
}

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

/** Compact EGP formatter: "1.5M EGP" / "250k EGP". */
export function fmtEGPCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M EGP`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}k EGP`;
  return `${n.toLocaleString("en-EG")} EGP`;
}

export const MONTH_LABELS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
