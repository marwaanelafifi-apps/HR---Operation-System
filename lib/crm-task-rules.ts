// Pure rules for Settings › CRM Task Rules. Tested in crm-task-rules.test.ts.
// Limits and labels are the ones the page always used; nothing here changes the stored config shape.
import type { CRMTasksConfig, CustomTask, KnowledgeFieldConfig, Recurrence } from "./crm-task-config";
import { fmtDateGB, timeLabel } from "./format";

export type TargetKey = "requestsTarget" | "meetingsTarget" | "knowledgeTarget";

export const TARGET_LIMITS: Record<TargetKey | "adsLinkCount", { min: number; max: number }> = {
  requestsTarget:  { min: 1, max: 20 },
  meetingsTarget:  { min: 1, max: 10 },
  knowledgeTarget: { min: 2, max: 10 }, // Projects in Market: never below 2 a day
  adsLinkCount:    { min: 1, max: 5 },
};

export function clampTarget(key: keyof typeof TARGET_LIMITS, n: number): number {
  const { min, max } = TARGET_LIMITS[key];
  return Math.max(min, Math.min(max, Math.round(n)));
}

export const RECURRENCE_LABEL: Record<Recurrence, string> = {
  once: "One time",
  daily: "Every day",
  weekly: "Every week (same day)",
  monthly: "Every month (same date)",
};

/** "Every day · from 5 Dec 2026 · due 2:00 PM" */
export function customTaskSchedule(t: Pick<CustomTask, "recurrence" | "startDate" | "dueTime">): string {
  const parts = [RECURRENCE_LABEL[t.recurrence ?? "once"]];
  if (t.startDate) parts.push(`from ${fmtDateGB(t.startDate)}`);
  if (t.dueTime) parts.push(`due ${timeLabel(t.dueTime)}`);
  return parts.join(" · ");
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

const FIELD_TYPE_LABEL: Record<NonNullable<KnowledgeFieldConfig["fieldType"]>, string> = {
  text: "Short text", textarea: "Long text", dropdown: "Choice", date: "Date", unitTable: "Unit table",
};

export function fieldTypeLabel(f: Pick<KnowledgeFieldConfig, "fieldType">): string {
  return FIELD_TYPE_LABEL[f.fieldType ?? "text"]; // the form renders a one-line input when no type is set
}

/** True when the edited config differs from the saved one. */
export function isConfigDirty(saved: CRMTasksConfig, edited: CRMTasksConfig): boolean {
  return JSON.stringify(saved) !== JSON.stringify(edited);
}

/** What "Reset to defaults" will discard, for the confirmation. */
export function resetSummary(current: CRMTasksConfig): string {
  const n = current.customTasks.length;
  const tasks = n === 0 ? "" : ` and delete ${n} custom task${n === 1 ? "" : "s"}`;
  return `Targets, active tasks and assessment fields go back to their defaults${tasks}. Nothing is saved until you press Save.`;
}

/** Short before → after summary for the Audit Trail, e.g. "Client requests 3 → 4 · Calls off · 1 custom task added". */
export function configChanges(before: CRMTasksConfig, after: CRMTasksConfig): string {
  const out: string[] = [];
  const t: [TargetKey, string][] = [["requestsTarget", "Client requests"], ["meetingsTarget", "Meetings"], ["knowledgeTarget", "Projects in Market"]];
  for (const [k, label] of t) if (before[k] !== after[k]) out.push(`${label} ${before[k]} → ${after[k]}`);
  if (before.ads.linkCount !== after.ads.linkCount) out.push(`Ads links ${before.ads.linkCount} → ${after.ads.linkCount}`);
  for (const k of ["ads", "knowledge", "calls", "rotation"] as const) {
    if (before[k].enabled !== after[k].enabled) out.push(`${k === "knowledge" ? "Projects in Market" : k[0].toUpperCase() + k.slice(1)} ${after[k].enabled ? "on" : "off"}`);
  }
  if (JSON.stringify(before.knowledge.fields) !== JSON.stringify(after.knowledge.fields)) out.push("form fields changed");
  const added = after.customTasks.length - before.customTasks.length;
  if (added > 0) out.push(`${added} custom task${added === 1 ? "" : "s"} added`);
  else if (added < 0) out.push(`${-added} custom task${added === -1 ? "" : "s"} removed`);
  else if (JSON.stringify(before.customTasks) !== JSON.stringify(after.customTasks)) out.push("custom tasks edited");
  return out.join(" · ") || "no visible change";
}
