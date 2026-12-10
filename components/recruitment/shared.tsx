"use client";

import { useEffect } from "react";
import { Calendar } from "lucide-react";
import { loadOffice } from "@/lib/office-location";
import type { ApplicationStatus, Exam, JobApplication } from "@/lib/job-applications-store";
import { CATEGORY_PILL } from "@/lib/category-palette";
import { waMeUrl, waSendUrl, interviewInviteText, examInviteText } from "@/lib/recruitment-messages";

// ── Status badge colors ──────────────────────────────────────────────────────

// Each pipeline stage gets its own hue (lib/category-palette) so neighbouring stages stay distinct.
export const STATUS_COLORS: Record<ApplicationStatus, string> = {
  "New": CATEGORY_PILL.blue,
  "Under Review": CATEGORY_PILL.amber,
  "Interview Scheduled": CATEGORY_PILL.teal,
  "Interview Done": CATEGORY_PILL.slate,
  "Second Interview": CATEGORY_PILL.orange,
  "Exam Scheduled": CATEGORY_PILL.cyan,
  "Accepted": CATEGORY_PILL.green,
  "Rejected": CATEGORY_PILL.rose,
};

export const ALL_STATUSES: ApplicationStatus[] = [
  "New", "Under Review", "Interview Scheduled", "Interview Done",
  "Second Interview", "Exam Scheduled", "Accepted", "Rejected",
];

// ── Shared detail-view styles ────────────────────────────────────────────────

export const CARD = "rounded-xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-brand-950";
export const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-700/40 focus-visible:ring-offset-2 dark:focus-visible:ring-brand-300/40 dark:focus-visible:ring-offset-brand-950";
export const BTN = `inline-flex items-center justify-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition ${FOCUS}`;
export const BTN_VARIANTS = {
  primary: "bg-brand-700 text-white hover:bg-brand-800 dark:bg-brand-300 dark:text-brand-950 dark:hover:bg-brand-200",
  secondary: "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-transparent dark:text-slate-200 dark:hover:bg-slate-800",
  success: "bg-emerald-600 text-white hover:bg-emerald-700",
  danger: "border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 dark:border-rose-500/40 dark:bg-transparent dark:text-rose-300 dark:hover:bg-rose-500/10",
} as const;

export type DetailAction = {
  key: string;
  label: string;
  icon: typeof Calendar;
  variant: keyof typeof BTN_VARIANTS;
  onClick: () => void;
};

export function interviewInviteUrl(app: JobApplication, date: string, time: string, round: number): string {
  return waSendUrl(app.phone, interviewInviteText(app, date, time, round, loadOffice().name));
}

export function examInviteUrl(app: JobApplication, exam: Exam): string {
  return waMeUrl(app.phone, examInviteText(app, exam, window.location.origin));
}

export function useEscape(active: boolean, onEscape: () => void) {
  useEffect(() => {
    if (!active) return;
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onEscape(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [active, onEscape]);
}

export type MenuItem = { key: string; label: string; icon: typeof Calendar; onClick: () => void; danger?: boolean };

export type PreviewItem = { src: string; title: string; filename: string };
