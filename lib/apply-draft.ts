// Application drafts (Phase 8 A4): what the candidate typed on /apply/[token] is kept on this device
// for 7 days after the last change, per link, and cleared when the application is sent or on
// "Start over". Uploads (photo, ID, CV) are never kept: the form asks for them again.

import type { WorkExperience } from "@/lib/job-applications-store";
import { EMPTY_APPLY_FORM, type ApplyForm } from "@/lib/apply-form";

export const APPLY_DRAFT_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const KEY_PREFIX = "opshub_apply_draft:";

export type ApplyDraftData = {
  savedAt: string;          // ISO; the draft is dropped APPLY_DRAFT_DAYS after this
  step: number;
  form: ApplyForm;
  work: WorkExperience[];
  hobbies: string[];
};

export function applyDraftKey(token: string): string {
  return `${KEY_PREFIX}${token}`;
}

/** When a draft saved at `savedAt` is dropped. */
export function draftExpiresAt(savedAt: string): Date {
  return new Date(new Date(savedAt).getTime() + APPLY_DRAFT_DAYS * DAY_MS);
}

const str = (v: unknown) => (typeof v === "string" ? v : "");

/** Stored text → a draft, or null when it is missing, unreadable or older than 7 days. */
export function parseApplyDraft(raw: string | null, now = new Date()): ApplyDraftData | null {
  if (!raw) return null;
  let d: unknown;
  try { d = JSON.parse(raw); } catch { return null; }
  if (!d || typeof d !== "object") return null;
  const o = d as Record<string, unknown>;
  const savedAt = str(o.savedAt);
  const t = new Date(savedAt).getTime();
  if (!savedAt || Number.isNaN(t) || now.getTime() - t > APPLY_DRAFT_DAYS * DAY_MS) return null;
  const f = (o.form && typeof o.form === "object" ? o.form : {}) as Record<string, unknown>;
  const form: ApplyForm = { ...EMPTY_APPLY_FORM };
  for (const k of Object.keys(EMPTY_APPLY_FORM) as (keyof ApplyForm)[]) {
    if (k === "isFreelance") form.isFreelance = f.isFreelance === true;
    else (form[k] as string) = str(f[k]);
  }
  if (!["", "Male", "Female"].includes(form.gender)) form.gender = "";
  const work = Array.isArray(o.work)
    ? (o.work as Record<string, unknown>[]).slice(0, 3).map(w => ({
        companyName: str(w?.companyName), jobTitle: str(w?.jobTitle), from: str(w?.from), to: str(w?.to), responsibilities: str(w?.responsibilities),
      }))
    : [];
  const hobbies = Array.isArray(o.hobbies) ? (o.hobbies as unknown[]).filter((h): h is string => typeof h === "string") : [];
  const step = typeof o.step === "number" && Number.isInteger(o.step) && o.step >= 0 ? o.step : 0;
  return { savedAt, step, form, work, hobbies };
}

/** True when nothing worth keeping was typed (the job title comes from the link). */
export function draftIsEmpty(d: Pick<ApplyDraftData, "form" | "work" | "hobbies">, linkJobTitle = ""): boolean {
  const { jobTitle, isFreelance, ...rest } = d.form;
  const typed = Object.values(rest).some(v => String(v).trim())
    || isFreelance
    || (jobTitle.trim() !== "" && jobTitle.trim() !== linkJobTitle.trim())
    || d.hobbies.length > 0
    || d.work.some(w => Object.values(w).some(v => String(v).trim()));
  return !typed;
}

export function loadApplyDraft(token: string, now = new Date()): ApplyDraftData | null {
  try {
    const raw = window.localStorage.getItem(applyDraftKey(token));
    const d = parseApplyDraft(raw, now);
    if (raw && !d) window.localStorage.removeItem(applyDraftKey(token)); // expired or unreadable
    return d;
  } catch { return null; }
}

/** Saves; false when the browser refused (private mode, storage full). */
export function saveApplyDraft(token: string, d: Omit<ApplyDraftData, "savedAt">, now = new Date()): boolean {
  try {
    window.localStorage.setItem(applyDraftKey(token), JSON.stringify({ ...d, savedAt: now.toISOString() }));
    return true;
  } catch { return false; }
}

export function clearApplyDraft(token: string): void {
  try { window.localStorage.removeItem(applyDraftKey(token)); } catch { /* nothing to clear */ }
}
