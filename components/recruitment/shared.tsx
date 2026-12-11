"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { User } from "lucide-react";
import { StatusPill } from "@/components/ui/status-pill";
import { cn } from "@/lib/utils";
import { avatarBg, nameInitials } from "@/lib/format";
import { loadOffice } from "@/lib/office-location";
import { STATUS_HUE, dueChip } from "@/lib/recruitment";
import { examInviteText, interviewInviteText, waMeUrl, waSendUrl } from "@/lib/recruitment-messages";
import type { ApplicationStatus, Exam, JobApplication } from "@/lib/job-applications-store";

/** Application status in its pipeline hue (label always visible). */
export function AppStatusPill({ status, className }: { status: ApplicationStatus; className?: string }) {
  return <StatusPill status={status} hue={STATUS_HUE[status]} className={className} />;
}

/** "Round 2 overdue" / "Exam today" next to the status pill; nothing when no step is due. */
export function DueChipPill({ app, className }: { app: JobApplication; className?: string }) {
  const chip = dueChip(app);
  if (!chip) return null;
  return <StatusPill status={chip.label} tone={chip.tone} className={className} />;
}

/** Candidate photo, or initials on the token-based avatar colour. */
export function CandidatePhoto({ app, size = "md", className }: { app: Pick<JobApplication, "fullName" | "photoData">; size?: "sm" | "md" | "lg"; className?: string }) {
  const box = size === "lg" ? "h-20 w-20 rounded-xl text-2xl" : size === "md" ? "h-10 w-10 rounded-full text-sm" : "h-8 w-8 rounded-full text-xs";
  if (app.photoData) {
    // eslint-disable-next-line @next/next/no-img-element -- data URL from the application, not a static asset
    return <img src={app.photoData} alt="" className={cn(box, "shrink-0 object-cover ring-1 ring-border", className)} />;
  }
  const initials = nameInitials(app.fullName);
  return (
    <span aria-hidden className={cn(box, "grid shrink-0 place-items-center font-bold", initials ? avatarBg(app.fullName) : "bg-slate-100 text-muted dark:bg-slate-800", className)}>
      {initials || <User className="h-4 w-4" />}
    </span>
  );
}

/** Copies text and reports "copied" for 1.5 s. Never throws (clipboard can be unavailable). */
export function useCopy(): [string | null, (key: string, text: string) => void] {
  const [copied, setCopied] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const copy = useCallback((key: string, text: string) => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(key);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(null), 1500);
    }).catch(() => {});
  }, []);
  return [copied, copy];
}

export function interviewInviteUrl(app: JobApplication, date: string, time: string, round: number): string {
  return waSendUrl(app.phone, interviewInviteText(app, date, time, round, loadOffice().name));
}

export function examInviteUrl(app: JobApplication, exam: Exam): string {
  return waMeUrl(app.phone, examInviteText(app, exam, window.location.origin));
}

export function openWhatsApp(url: string) {
  window.open(url, "_blank", "noopener,noreferrer");
}

/** "Dec 5, 9:30 AM" for exam / comms timestamps. */
export function fmtStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

/** Button style for the WhatsApp sends: brand surface + WAIcon (white on #25D366 failed AA). */
export const WA_BUTTON = "bg-brand-700 text-on-brand hover:bg-brand-800";
