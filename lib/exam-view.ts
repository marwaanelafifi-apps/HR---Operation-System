// Candidate exam page (/exam/[token]): progress and navigation helpers. Proctoring rules stay in
// lib/job-applications-store.ts and the page; nothing here changes them.

export function answeredCount(answers: string[]): number {
  return answers.filter(a => a.trim()).length;
}

export function unansweredNumbers(answers: string[], total: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < total; i++) if (!(answers[i] ?? "").trim()) out.push(i + 1);
  return out;
}

/** "Questions 2 and 5" / "Question 3" / "Questions 1, 2 and 4". */
export function listQuestions(nums: number[]): string {
  if (nums.length === 0) return "";
  if (nums.length === 1) return `Question ${nums[0]}`;
  return `Questions ${nums.slice(0, -1).join(", ")} and ${nums[nums.length - 1]}`;
}

// ── Time limit (Phase 8 A3) ──────────────────────────────────────────────────
// HR may set a limit in whole minutes. The clock runs from `candidateStartedAt` (Start exam);
// when it reaches zero the answers so far are submitted. No limit = no clock. Proctoring is separate.
// Paused while locked (decision 2026-12-15): from `lockedAt` until a manager unlocks the clock stands
// still; the unlock adds the locked time to `pausedMs`, so the candidate resumes with exactly the time
// they had left when the exam locked.

export const TIME_LIMIT_MIN = 5;
export const TIME_LIMIT_MAX = 240;
/** The countdown turns into a warning when this much time is left. */
export const TIME_WARNING_SECONDS = 5 * 60;

/** HR's input → minutes (null = no limit), or an error. Empty means no limit. */
export function parseTimeLimit(input: string): { ok: true; minutes: number | null } | { ok: false; error: string } {
  const v = input.trim();
  if (!v) return { ok: true, minutes: null };
  if (!/^\d+$/.test(v)) return { ok: false, error: "Enter whole minutes, for example 45, or leave it empty for no time limit." };
  const n = Number(v);
  if (n < TIME_LIMIT_MIN || n > TIME_LIMIT_MAX) return { ok: false, error: `Use ${TIME_LIMIT_MIN} to ${TIME_LIMIT_MAX} minutes, or leave it empty for no time limit.` };
  return { ok: true, minutes: n };
}

/** A usable limit in minutes, or null. Older exams have none. */
export function examTimeLimit(exam: { timeLimitMinutes?: number }): number | null {
  const m = exam.timeLimitMinutes;
  return typeof m === "number" && Number.isFinite(m) && m > 0 ? m : null;
}

/** "45 min" / "1 h 30 min" / "2 h". */
export function minutesText(m: number): string {
  const h = Math.floor(m / 60), r = m % 60;
  if (!h) return `${r} min`;
  return r ? `${h} h ${r} min` : `${h} h`;
}

/** Pre-exam and HR wording: "Time limit: 45 min" / "No time limit". */
export function timeLimitLabel(exam: { timeLimitMinutes?: number }): string {
  const m = examTimeLimit(exam);
  return m ? `Time limit: ${minutesText(m)}` : "No time limit";
}

type TimedExam = { timeLimitMinutes?: number; candidateStartedAt?: string; lockedAt?: string; pausedMs?: number };

function pausedSoFar(exam: TimedExam): number {
  const p = exam.pausedMs;
  return typeof p === "number" && Number.isFinite(p) && p > 0 ? p : 0;
}

/** When the time runs out (ms since epoch), or null without a limit or before Start. Locked time already paused is added. */
export function examDeadline(exam: TimedExam): number | null {
  const m = examTimeLimit(exam);
  if (!m || !exam.candidateStartedAt) return null;
  const start = new Date(exam.candidateStartedAt).getTime();
  return Number.isNaN(start) ? null : start + m * 60_000 + pausedSoFar(exam);
}

/** A timed exam that is locked right now: its clock stands still until a manager unlocks it. */
export function examTimerPaused(exam: TimedExam): boolean {
  return examDeadline(exam) !== null && !!exam.lockedAt && !Number.isNaN(new Date(exam.lockedAt).getTime());
}

/** Whole seconds left (never below 0), or null without a deadline. While locked, frozen at the moment of locking. */
export function secondsLeft(exam: TimedExam, now = Date.now()): number | null {
  const d = examDeadline(exam);
  if (d === null) return null;
  const at = examTimerPaused(exam) ? new Date(exam.lockedAt as string).getTime() : now;
  return Math.max(0, Math.ceil((d - at) / 1000));
}

/** The exam's `pausedMs` after a manager unlocks at `unlockAt`: the time it stood locked is added. */
export function pausedMsAfterUnlock(exam: TimedExam, unlockAt = Date.now()): number {
  const locked = exam.lockedAt ? new Date(exam.lockedAt).getTime() : NaN;
  const extra = Number.isNaN(locked) ? 0 : Math.max(0, unlockAt - locked);
  return pausedSoFar(exam) + extra;
}

/** Countdown text: "44:59", "1:05:00", "0:09". */
export function fmtCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`;
}

/** Screen-reader wording for the countdown, announced only at the warning: "5 minutes left". */
export function countdownSpoken(seconds: number): string {
  const m = Math.ceil(seconds / 60);
  return m <= 1 ? "Less than a minute left" : `${m} minutes left`;
}
