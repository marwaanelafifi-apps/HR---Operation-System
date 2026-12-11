// HR › Office & Schedule form rules (pure, tested in office-schedule-form.test.ts).
// Storage stays in lib/office-location.ts and lib/work-schedule.ts.

import type { WorkSchedule } from "./work-schedule";

export type OfficeForm = { name: string; radius: string; lat: string; lng: string; link: string };

/** The first problem that blocks saving the office, worded for the person; undefined when it can be saved. */
export function officeError(f: OfficeForm): string | undefined {
  const latitude = Number(f.lat), longitude = Number(f.lng), metres = Number(f.radius);
  if (!f.name.trim()) return "Enter a name for the office.";
  if (f.lat.trim() === "" || f.lng.trim() === "" || !Number.isFinite(latitude) || !Number.isFinite(longitude)
    || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return "Enter valid coordinates, for example 29.9285 and 30.9188.";
  if (!Number.isFinite(metres) || metres < 20 || metres > 2000) return "Radius must be between 20 and 2000 metres.";
  return undefined;
}

export function sameOffice(a: OfficeForm, b: OfficeForm): boolean {
  return a.name.trim() === b.name.trim() && a.radius === b.radius && a.lat.trim() === b.lat.trim()
    && a.lng.trim() === b.lng.trim() && a.link.trim() === b.link.trim();
}

/** The schedule parts this tab edits (holidays belong to the Holidays tab and are never compared or written here). */
export type ScheduleEdits = Pick<WorkSchedule, "days" | "saturdayOffRule" | "deductionRules">;

export function scheduleEdits(s: WorkSchedule): ScheduleEdits {
  return { days: s.days, saturdayOffRule: s.saturdayOffRule, deductionRules: s.deductionRules };
}

export function sameSchedule(a: ScheduleEdits, b: ScheduleEdits): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Saving merges the edits into the stored schedule, so holidays changed meanwhile are kept. */
export function mergeSchedule(stored: WorkSchedule, edits: ScheduleEdits): WorkSchedule {
  return { ...stored, ...edits };
}

/** "45 minutes after the shift starts" (each day has its own start time). */
export function lateLabel(minutes: number): string {
  if (minutes % 60 === 0) return `${minutes / 60} hour${minutes === 60 ? "" : "s"} after the shift starts`;
  if (minutes > 60) return `${Math.floor(minutes / 60)} h ${minutes % 60} min after the shift starts`;
  return `${minutes} minutes after the shift starts`;
}
