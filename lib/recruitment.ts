// Recruitment screen rules (pure, tested in lib/recruitment.test.ts).
// Store shapes and storage live in lib/job-applications-store.ts; this file only reads them.

import type { ApplicationLink, ApplicationStatus, Exam, Interview, JobApplication } from "./job-applications-store";
import type { CategoryHue } from "./category-palette";
import { fmtWeekdayDate, timeLabel } from "./format";

/** Pipeline order, used by filters, the board and status counts. */
export const RECRUITMENT_STATUSES: ApplicationStatus[] = [
  "New", "Under Review", "Interview Scheduled", "Interview Done",
  "Second Interview", "Exam Scheduled", "Accepted", "Rejected",
];

/** Each pipeline stage keeps its own hue so neighbouring stages stay distinct (label always shown). */
export const STATUS_HUE: Record<ApplicationStatus, CategoryHue> = {
  "New": "blue",
  "Under Review": "amber",
  "Interview Scheduled": "teal",
  "Interview Done": "slate",
  "Second Interview": "orange",
  "Exam Scheduled": "cyan",
  "Accepted": "green",
  "Rejected": "rose",
};

export type ScreeningDecision = "pass" | "hold" | "reject";

/** CV shortlist: 4–5 stars pass, 2–3 hold, 1 reject. */
export function screeningDecisionFor(stars: number): ScreeningDecision {
  return stars >= 4 ? "pass" : stars >= 2 ? "hold" : "reject";
}

export const SCREENING_LABEL: Record<ScreeningDecision, string> = { pass: "Pass", hold: "Hold", reject: "Reject" };

// ── Applications list ────────────────────────────────────────────────────────

export type ApplicationFilters = {
  search: string;
  status: ApplicationStatus | "All";
  position: string;            // job title or "All"
  link?: string;               // link token or "All"
  from?: string;               // YYYY-MM-DD, inclusive (applied date, local)
  to?: string;                 // YYYY-MM-DD, inclusive
  score?: "All" | "unscored" | ScreeningDecision;
};

export const EMPTY_APPLICATION_FILTERS: ApplicationFilters = {
  search: "", status: "All", position: "All", link: "All", from: "", to: "", score: "All",
};

/** Local calendar date of an ISO timestamp (never the UTC date). */
export function localDayOf(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function filterApplications(apps: JobApplication[], f: ApplicationFilters): JobApplication[] {
  const q = f.search.trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  return apps
    .filter(a => f.status === "All" || a.status === f.status)
    .filter(a => f.position === "All" || a.jobTitle === f.position)
    .filter(a => !f.link || f.link === "All" || a.linkToken === f.link)
    .filter(a => {
      if (!f.from && !f.to) return true;
      const day = localDayOf(a.submittedAt);
      return (!f.from || day >= f.from) && (!f.to || day <= f.to);
    })
    .filter(a => {
      if (!f.score || f.score === "All") return true;
      if (f.score === "unscored") return !a.screeningScore;
      return a.screeningDecision === f.score;
    })
    .filter(a => {
      if (!q) return true;
      return a.fullName.toLowerCase().includes(q)
        || a.email.toLowerCase().includes(q)
        || a.phone.includes(q)
        || (digits.length >= 3 && a.phone.replace(/\D/g, "").includes(digits))
        || a.jobTitle.toLowerCase().includes(q);
    })
    .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
}

export function hasActiveFilters(f: ApplicationFilters): boolean {
  return !!f.search.trim() || f.status !== "All" || f.position !== "All" || (!!f.link && f.link !== "All")
    || !!f.from || !!f.to || (!!f.score && f.score !== "All");
}

export function statusCounts(apps: JobApplication[]): Record<ApplicationStatus, number> {
  const out = Object.fromEntries(RECRUITMENT_STATUSES.map(s => [s, 0])) as Record<ApplicationStatus, number>;
  for (const a of apps) if (a.status in out) out[a.status] += 1;
  return out;
}

/** Board view: one column per status, in pipeline order, newest first inside a column. */
export function groupByStatus(apps: JobApplication[]): { status: ApplicationStatus; apps: JobApplication[] }[] {
  return RECRUITMENT_STATUSES.map(status => ({ status, apps: apps.filter(a => a.status === status) }));
}

export function positionsOf(apps: JobApplication[]): string[] {
  return Array.from(new Set(apps.map(a => a.jobTitle).filter(Boolean))).sort();
}

/** 0 years reads the same as "Fresh" (the form offers both). */
function isFresh(years: JobApplication["yearsOfExperience"]): boolean {
  return years === "Fresh" || Number(years) === 0;
}

export function yearsLabel(years: JobApplication["yearsOfExperience"]): string {
  return isFresh(years) ? "Fresh" : `${years} yr${Number(years) === 1 ? "" : "s"}`;
}

export function experienceLabel(years: JobApplication["yearsOfExperience"]): string {
  return isFresh(years) ? "Fresh graduate" : `${years} yr${Number(years) === 1 ? "" : "s"}`;
}

// ── Links ────────────────────────────────────────────────────────────────────

export type LinkState = "inactive" | "expired" | "expiring" | "active";

const TWO_DAYS_MS = 2 * 86400000;

/** Deactivated wins; then expired; "expiring" is under 48 h left on an active link. */
export function linkState(link: ApplicationLink, now: Date = new Date()): LinkState {
  if (!link.active) return "inactive";
  if (link.expiresAt && new Date(link.expiresAt) < now) return "expired";
  if (link.expiresAt && new Date(link.expiresAt).getTime() - now.getTime() < TWO_DAYS_MS) return "expiring";
  return "active";
}

export function submissionsFor(link: ApplicationLink, apps: JobApplication[]): number {
  return apps.filter(a => a.linkToken === link.token).length;
}

export function sortLinksNewestFirst(links: ApplicationLink[]): ApplicationLink[] {
  return [...links].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

/** Expiry from a date field: end of that local day, or null (never). */
export function expiryFromDate(date: string): string | null {
  return date ? new Date(date + "T23:59:59").toISOString() : null;
}

/** Max submissions from a number field: a positive integer, else null (unlimited). */
export function maxSubmissionsFrom(value: string): number | null {
  const n = value ? parseInt(value) : NaN;
  return n > 0 ? n : null;
}

// ── Interviews and exams ─────────────────────────────────────────────────────

export type InterviewState = "cancelled" | "passed" | "failed" | "not_attended" | "pending";

export function interviewState(iv: Interview): InterviewState {
  if (iv.cancelled) return "cancelled";
  if (iv.result === "Passed") return "passed";
  if (iv.result === "Failed") return "failed";
  if (iv.result === "Not Attended") return "not_attended";
  return "pending";
}

export function isInterviewPending(iv: Interview): boolean {
  return interviewState(iv) === "pending";
}

export function hasPendingInterview(app: JobApplication): boolean {
  return app.interviews.some(isInterviewPending);
}

/** Round number for the next interview: one after the highest round so far (cancelled ones count). */
export function nextRoundNumber(app: JobApplication): number {
  return app.interviews.reduce((m, iv) => Math.max(m, iv.round), 0) + 1;
}

/** A pending round whose date and time have passed. */
export function isInterviewOverdue(iv: Interview, now: Date = new Date()): boolean {
  return isInterviewPending(iv) && new Date(`${iv.date}T${iv.time || "00:00"}`).getTime() < now.getTime();
}

/** A next round can be added once the latest round passed. */
export function canAddNextRound(app: JobApplication): boolean {
  const last = app.interviews[app.interviews.length - 1];
  return !!last && last.result === "Passed";
}

export type ExamState = "scored" | "locked" | "submitted" | "in_progress" | "pending";

export function examState(ex: Exam): ExamState {
  if (ex.completedAt) return "scored";
  if (ex.lockedAt) return "locked";
  if (ex.candidateSubmittedAt) return "submitted";
  if (ex.candidateStartedAt) return "in_progress";
  return "pending";
}

// ── Detail actions ───────────────────────────────────────────────────────────

export type ApplicationActionKey = "review" | "approve" | "interview" | "exam" | "accept" | "reject" | "reactivate";

/** Which actions an application offers, in display order. */
export function availableActions(app: JobApplication): ApplicationActionKey[] {
  const out: ApplicationActionKey[] = [];
  const canScheduleInterview = !app.approvalRequired || !!app.approvedBy;
  if (app.status === "New") out.push("review");
  if (app.approvalRequired && !app.approvedBy) out.push("approve");
  // An interview can be booked whenever none is pending (first round, after a pass, and after a
  // cancelled or missed round, which used to be a dead end). Not once Rejected or Accepted after interviews.
  const interviewOpen = !hasPendingInterview(app) && app.status !== "Rejected"
    && !(app.status === "Accepted" && app.interviews.length > 0);
  if (canScheduleInterview && interviewOpen) out.push("interview");
  if (app.status !== "New" && app.status !== "Rejected" && app.status !== "Accepted") out.push("exam");
  if (app.status !== "Accepted" && app.status !== "Rejected" && app.status !== "New") out.push("accept", "reject");
  if (app.status === "Rejected") out.push("reactivate");
  return out;
}

/** A date + time that has not started yet (booking in the past is a typo, not a plan). */
export function isFutureSlot(date: string, time: string, now: Date = new Date()): boolean {
  if (!date || !time) return false;
  const t = new Date(`${date}T${time}`).getTime();
  return !Number.isNaN(t) && t > now.getTime();
}

/** Work still open on an application, named for the Accept dialog. */
export function openItemsBeforeAccept(app: JobApplication): string[] {
  const out: string[] = [];
  for (const iv of app.interviews) if (isInterviewPending(iv)) out.push(`Round ${iv.round} interview has no result yet`);
  for (const ex of app.exams) {
    const st = examState(ex);
    if (st === "submitted" || st === "locked") out.push(`Exam "${ex.title}" is not scored yet`);
    else if (st === "pending" || st === "in_progress") out.push(`Exam "${ex.title}" is not finished`);
  }
  return out;
}

export type DetailTabKey = "profile" | "interviews" | "exams" | "comms" | "notes";
export type NextStep = { tone: "warning" | "info"; title: string; tab?: DetailTabKey };

/**
 * What needs attention on an application, most urgent first, so the detail can say it at the
 * top instead of leaving it in a tab: overdue rounds, exams waiting for a score, upcoming
 * rounds and exams, approval, a new application, an unsigned contract.
 */
export function nextSteps(app: JobApplication, now: Date = new Date()): NextStep[] {
  if (app.status === "Rejected") return [];
  const out: NextStep[] = [];
  const when = (date: string, time: string) => `${fmtWeekdayDate(date)} at ${timeLabel(time)}`;
  const pending = app.interviews.filter(isInterviewPending).sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
  for (const iv of pending.filter(iv => isInterviewOverdue(iv, now))) {
    out.push({ tone: "warning", tab: "interviews", title: `Round ${iv.round} was due ${when(iv.date, iv.time)}: record the result or reschedule` });
  }
  for (const ex of app.exams) {
    const st = examState(ex);
    if (st === "submitted") out.push({ tone: "warning", tab: "exams", title: `Exam "${ex.title}" was submitted: record the score` });
    if (st === "locked") out.push({ tone: "warning", tab: "exams", title: `Exam "${ex.title}" locked after the candidate left it: review and score or unlock` });
  }
  for (const iv of pending.filter(iv => !isInterviewOverdue(iv, now))) {
    out.push({ tone: "info", tab: "interviews", title: `Round ${iv.round} on ${when(iv.date, iv.time)} with ${iv.interviewerName}` });
  }
  for (const ex of app.exams) {
    if (examState(ex) === "pending") out.push({ tone: "info", tab: "exams", title: `Exam "${ex.title}" on ${when(ex.scheduledAt.slice(0, 10), ex.scheduledAt.slice(11, 16))}` });
  }
  if (app.approvalRequired && !app.approvedBy) out.push({ tone: "info", title: "Waiting for approval before an interview can be booked" });
  if (app.status === "New") out.push({ tone: "info", tab: "profile", title: "New application: review the CV and score it" });
  if (app.status === "Accepted" && app.linkedEmployeeId && !app.contractSigned) out.push({ tone: "info", tab: "comms", title: "Employment contract not marked as signed yet" });
  return out;
}

// ── Display helpers ──────────────────────────────────────────────────────────

/** "2021-03" → "Mar 2021"; anything unparsable is returned as is. */
export function fmtMonth(value: string): string {
  if (!value) return "";
  const [y, m] = value.split("-").map(Number);
  if (!y || !m) return value;
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: "short", year: "numeric" });
}

/** Birth date with age, e.g. "12 Apr 1996 (30 yrs)". */
export function fmtBirthDate(iso: string, now: Date = new Date()): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  let age = now.getFullYear() - d.getFullYear();
  if (now < new Date(now.getFullYear(), d.getMonth(), d.getDate())) age--;
  return `${d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })} (${age} yrs)`;
}

/** Approximate decoded size of a base64 data URL. */
export function dataUrlSize(dataUrl: string): string {
  const bytes = Math.round((dataUrl.length - dataUrl.indexOf(",") - 1) * 0.75);
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function firstNameOf(fullName: string): string {
  return fullName.split(" ")[0];
}

/** Download-safe file stem from a candidate name. */
export function fileStem(fullName: string): string {
  return fullName.replace(/\s+/g, "_");
}
