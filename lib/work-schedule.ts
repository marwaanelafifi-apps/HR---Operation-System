// Work schedule configuration — stored in this browser only (prototype).
// A real backend phase moves this server-side with change history.

export type DaySchedule = {
  startHour: number;   // 0–23
  startMinute: number; // 0–59
  endHour: number;
  endMinute: number;
  isOff: boolean;      // always off (overrides Saturday rule)
};

export type SaturdayOffRule = "none" | "all" | "1st_3rd" | "2nd_4th";

export type DeductionRule = {
  minutesLate: number;    // threshold: at this many minutes of delay…
  deductFraction: number; // …deduct this fraction of a day's pay (0.25, 0.5, 1.0)
  label: string;
};

export type PublicHoliday = {
  date: string;   // YYYY-MM-DD
  name: string;
  kind: "civil" | "islamic" | "coptic"; // for display grouping
};

export type WorkSchedule = {
  days: Record<number, DaySchedule>; // 0=Sun … 6=Sat
  saturdayOffRule: SaturdayOffRule;
  deductionRules: DeductionRule[];
  holidays: PublicHoliday[];
};

export const DAY_NAMES_FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Standard Egyptian public holidays. Islamic dates are approximate and should be confirmed annually. */
export const EGYPT_HOLIDAYS_DEFAULT: PublicHoliday[] = [
  // ── 2026 ──────────────────────────────────────────────────────────────
  { date: "2026-01-01", name: "New Year's Day",           kind: "civil"   },
  { date: "2026-01-07", name: "Coptic Christmas",         kind: "coptic"  },
  { date: "2026-01-25", name: "January 25 Revolution",    kind: "civil"   },
  { date: "2026-03-20", name: "Eid al-Fitr",              kind: "islamic" },
  { date: "2026-03-21", name: "Eid al-Fitr",              kind: "islamic" },
  { date: "2026-03-22", name: "Eid al-Fitr",              kind: "islamic" },
  { date: "2026-04-25", name: "Sinai Liberation Day",     kind: "civil"   },
  { date: "2026-05-01", name: "Labour Day",               kind: "civil"   },
  { date: "2026-05-27", name: "Eid al-Adha",              kind: "islamic" },
  { date: "2026-05-28", name: "Eid al-Adha",              kind: "islamic" },
  { date: "2026-05-29", name: "Eid al-Adha",              kind: "islamic" },
  { date: "2026-05-30", name: "Eid al-Adha",              kind: "islamic" },
  { date: "2026-06-16", name: "Islamic New Year",         kind: "islamic" },
  { date: "2026-06-30", name: "June 30 Revolution",       kind: "civil"   },
  { date: "2026-07-23", name: "July 23 Revolution",       kind: "civil"   },
  { date: "2026-08-26", name: "Prophet's Birthday",       kind: "islamic" },
  { date: "2026-10-06", name: "Armed Forces Day",         kind: "civil"   },
  // ── 2027 ──────────────────────────────────────────────────────────────
  { date: "2027-01-01", name: "New Year's Day",           kind: "civil"   },
  { date: "2027-01-07", name: "Coptic Christmas",         kind: "coptic"  },
  { date: "2027-01-25", name: "January 25 Revolution",    kind: "civil"   },
  { date: "2027-03-09", name: "Eid al-Fitr",              kind: "islamic" },
  { date: "2027-03-10", name: "Eid al-Fitr",              kind: "islamic" },
  { date: "2027-03-11", name: "Eid al-Fitr",              kind: "islamic" },
  { date: "2027-04-25", name: "Sinai Liberation Day",     kind: "civil"   },
  { date: "2027-05-01", name: "Labour Day",               kind: "civil"   },
  { date: "2027-05-16", name: "Eid al-Adha",              kind: "islamic" },
  { date: "2027-05-17", name: "Eid al-Adha",              kind: "islamic" },
  { date: "2027-05-18", name: "Eid al-Adha",              kind: "islamic" },
  { date: "2027-05-19", name: "Eid al-Adha",              kind: "islamic" },
  { date: "2027-06-06", name: "Islamic New Year",         kind: "islamic" },
  { date: "2027-06-30", name: "June 30 Revolution",       kind: "civil"   },
  { date: "2027-07-23", name: "July 23 Revolution",       kind: "civil"   },
  { date: "2027-08-15", name: "Prophet's Birthday",       kind: "islamic" },
  { date: "2027-10-06", name: "Armed Forces Day",         kind: "civil"   },
];

export const DEFAULT_SCHEDULE: WorkSchedule = {
  days: {
    0: { startHour: 11, startMinute: 0, endHour: 19, endMinute: 0, isOff: false }, // Sunday
    1: { startHour: 11, startMinute: 0, endHour: 19, endMinute: 0, isOff: false }, // Monday
    2: { startHour: 11, startMinute: 0, endHour: 19, endMinute: 0, isOff: false }, // Tuesday
    3: { startHour: 11, startMinute: 0, endHour: 19, endMinute: 0, isOff: false }, // Wednesday
    4: { startHour: 11, startMinute: 0, endHour: 18, endMinute: 0, isOff: false }, // Thursday — 6 PM close
    5: { startHour: 11, startMinute: 0, endHour: 19, endMinute: 0, isOff: true  }, // Friday — always off
    6: { startHour: 11, startMinute: 0, endHour: 19, endMinute: 0, isOff: false }, // Saturday — per rule
  },
  saturdayOffRule: "2nd_4th", // 2nd and 4th Saturdays of each month are off
  // Company rule (Phase 6e, approved 2026-12-12): 15 min → ¼ day, 30 min → ½ day, more than 30 min → 1 day.
  // "At least N minutes" each, so the 1-day rule sits at 31. This table is the only source of every
  // late / early deduction (deductionForDelay); HR edits it in HR › Office & Schedule.
  deductionRules: [
    { minutesLate: 15, deductFraction: 0.25, label: "15 min — ¼ day" },
    { minutesLate: 30, deductFraction: 0.50, label: "30 min — ½ day" },
    { minutesLate: 31, deductFraction: 1.00, label: "31 min — 1 day" },
  ],
  holidays: EGYPT_HOLIDAYS_DEFAULT,
};

const SCHEDULE_KEY = "opshub-demo-work-schedule-v1";

/** The table every browser had before Phase 6e (15 / 30 / 60 minutes). */
export const OLD_DEFAULT_DEDUCTION_RULES: readonly Pick<DeductionRule, "minutesLate" | "deductFraction">[] = [
  { minutesLate: 15, deductFraction: 0.25 },
  { minutesLate: 30, deductFraction: 0.5 },
  { minutesLate: 60, deductFraction: 1 },
];
export const DEDUCTION_TABLE_FLAG = "opshub_deduction_table_v2";

/** True when a stored table is still the old default (same thresholds and fractions, any order or labels). */
export function isOldDefaultTable(rules: readonly Pick<DeductionRule, "minutesLate" | "deductFraction">[]): boolean {
  if (rules.length !== OLD_DEFAULT_DEDUCTION_RULES.length) return false;
  const sorted = [...rules].sort((a, b) => a.minutesLate - b.minutesLate);
  return sorted.every((r, i) => r.minutesLate === OLD_DEFAULT_DEDUCTION_RULES[i].minutesLate && r.deductFraction === OLD_DEFAULT_DEDUCTION_RULES[i].deductFraction);
}

/**
 * One-time (flag `opshub_deduction_table_v2`): a saved schedule whose table is still the old default
 * gets the new company table; a table HR edited by hand is left as it is.
 */
export function migrateDeductionTable(storage: Pick<Storage, "getItem" | "setItem">): "replaced" | "kept" | "skipped" {
  if (storage.getItem(DEDUCTION_TABLE_FLAG)) return "skipped";
  let result: "replaced" | "kept" = "kept";
  const raw = storage.getItem(SCHEDULE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<WorkSchedule>;
      if (parsed.deductionRules && isOldDefaultTable(parsed.deductionRules)) {
        storage.setItem(SCHEDULE_KEY, JSON.stringify({ ...parsed, deductionRules: DEFAULT_SCHEDULE.deductionRules }));
        result = "replaced";
      }
    } catch { return "kept"; }
  }
  storage.setItem(DEDUCTION_TABLE_FLAG, new Date().toISOString());
  return result;
}

export function loadWorkSchedule(): WorkSchedule {
  try {
    migrateDeductionTable(window.localStorage);
    const raw = window.localStorage.getItem(SCHEDULE_KEY);
    if (!raw) return DEFAULT_SCHEDULE;
    const parsed = JSON.parse(raw) as Partial<WorkSchedule>;
    return {
      days: parsed.days ?? DEFAULT_SCHEDULE.days,
      saturdayOffRule: parsed.saturdayOffRule ?? DEFAULT_SCHEDULE.saturdayOffRule,
      deductionRules: parsed.deductionRules ?? DEFAULT_SCHEDULE.deductionRules,
      holidays: parsed.holidays ?? DEFAULT_SCHEDULE.holidays,
    };
  } catch {
    return DEFAULT_SCHEDULE;
  }
}

export function addHoliday(h: PublicHoliday) {
  const s = loadWorkSchedule();
  if (s.holidays.some(x => x.date === h.date)) return;
  saveWorkSchedule({ ...s, holidays: [...s.holidays, h].sort((a, b) => a.date.localeCompare(b.date)) });
}

export function removeHoliday(date: string) {
  const s = loadWorkSchedule();
  saveWorkSchedule({ ...s, holidays: s.holidays.filter(h => h.date !== date) });
}

export function resetHolidays() {
  const s = loadWorkSchedule();
  saveWorkSchedule({ ...s, holidays: EGYPT_HOLIDAYS_DEFAULT });
}

export function saveWorkSchedule(schedule: WorkSchedule) {
  try { window.localStorage.setItem(SCHEDULE_KEY, JSON.stringify(schedule)); } catch { /* storage unavailable */ }
}

/** Returns true if `date` is a non-working day according to the schedule. */
export function isDayOff(date: Date, schedule: WorkSchedule): boolean {
  const dow = date.getDay();
  const dayCfg = schedule.days[dow];
  if (dayCfg?.isOff) return true;

  // Saturday rule
  if (dow === 6) {
    const rule = schedule.saturdayOffRule;
    if (rule === "all") return true;
    if (rule === "none") return false;
    // Which occurrence of a Saturday is this in its month? (1st, 2nd, 3rd, 4th, 5th)
    const occurrence = Math.ceil(date.getDate() / 7);
    if (rule === "1st_3rd") return occurrence === 1 || occurrence === 3;
    if (rule === "2nd_4th") return occurrence === 2 || occurrence === 4;
  }

  // Public holidays
  const ds = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  if (schedule.holidays?.some(h => h.date === ds)) return true;

  return false;
}

/** Shift start time in minutes-from-midnight for the given date. */
export function shiftStartMinutes(date: Date, schedule: WorkSchedule): number {
  const dayCfg = schedule.days[date.getDay()];
  return (dayCfg?.startHour ?? 11) * 60 + (dayCfg?.startMinute ?? 0);
}

/** Delay in minutes (0 if on time, early, or a day off). */
export function calcDelayMinutes(checkInIso: string, schedule: WorkSchedule): number {
  const ci = new Date(checkInIso);
  if (isDayOff(ci, schedule)) return 0;
  const start = shiftStartMinutes(ci, schedule);
  const actual = ci.getHours() * 60 + ci.getMinutes();
  return Math.max(0, actual - start);
}

/** Early-departure in minutes (0 if on time or late). */
export function calcEarlyMinutes(checkOutIso: string, schedule: WorkSchedule): number {
  const co = new Date(checkOutIso);
  const dayCfg = schedule.days[co.getDay()];
  if (!dayCfg || dayCfg.isOff) return 0;
  const scheduledEnd = dayCfg.endHour * 60 + dayCfg.endMinute;
  const actual = co.getHours() * 60 + co.getMinutes();
  return Math.max(0, scheduledEnd - actual);
}

/** Scheduled shift-end in HH:MM for a given ISO timestamp. */
export function shiftEndHHMM(iso: string, schedule: WorkSchedule): string {
  const d = new Date(iso);
  const dayCfg = schedule.days[d.getDay()];
  const h = String(dayCfg?.endHour ?? 19).padStart(2, "0");
  const m = String(dayCfg?.endMinute ?? 0).padStart(2, "0");
  return `${h}:${m}`;
}

/** Returns the deduction fraction for a given delay (0 = no deduction). */
export function deductionForDelay(delayMinutes: number, schedule: WorkSchedule): number {
  if (delayMinutes <= 0) return 0;
  const sorted = [...schedule.deductionRules].sort((a, b) => b.minutesLate - a.minutesLate);
  for (const rule of sorted) {
    if (delayMinutes >= rule.minutesLate) return rule.deductFraction;
  }
  return 0;
}

const FRACTION_WORDS: Record<string, string> = { "0.25": "¼", "0.5": "½", "0.75": "¾" };

/** "¼ day", "½ day", "¾ day", "1 day", "1¼ days": the table's exact value, never rounded to a neighbour. */
export function deductionLabel(fraction: number): string {
  if (!fraction) return "";
  const whole = Math.floor(fraction + 1e-9);
  const part = +(fraction - whole).toFixed(2);
  const partWord = FRACTION_WORDS[String(part)] ?? (part ? String(part).replace(/^0/, "") : "");
  if (!whole) return `${partWord || fraction} day`;
  return `${whole}${partWord} day${whole === 1 && !partWord ? "" : "s"}`;
}

/** Format a DaySchedule start/end as "11:00 AM – 7:00 PM". */
export function formatDayHours(day: DaySchedule): string {
  const fmt = (h: number, m: number) => {
    const ampm = h < 12 ? "AM" : "PM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${String(m).padStart(2, "0")} ${ampm}`;
  };
  return `${fmt(day.startHour, day.startMinute)} – ${fmt(day.endHour, day.endMinute)}`;
}

/** Set of day-of-month numbers that are off days for a given year/month. */
/** Returns the holiday name for a YYYY-MM-DD date, or null if it's not a holiday. */
export function getHolidayName(ds: string, schedule: WorkSchedule): string | null {
  return schedule.holidays?.find(h => h.date === ds)?.name ?? null;
}

// ── Holiday Notices ──────────────────────────────────────────────────────────

export type HolidayNotice = {
  id: string;
  holidayDate: string;   // YYYY-MM-DD
  holidayName: string;
  sentAt: string;        // ISO
  sentById: string;
  sentByName: string;
};

const HOLIDAY_NOTICES_KEY = "opshub-holiday-notices-v1";
const HOLIDAY_NOTICES_CHANGED = "opshub-holiday-notices-changed";

export function loadHolidayNotices(): HolidayNotice[] {
  try { return JSON.parse(window.localStorage.getItem(HOLIDAY_NOTICES_KEY) ?? "[]"); } catch { return []; }
}

function saveHolidayNotices(notices: HolidayNotice[]) {
  try { window.localStorage.setItem(HOLIDAY_NOTICES_KEY, JSON.stringify(notices)); } catch { /* storage unavailable */ }
  if (typeof window !== "undefined") window.dispatchEvent(new Event(HOLIDAY_NOTICES_CHANGED));
}

export function onHolidayNoticesChanged(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(HOLIDAY_NOTICES_CHANGED, cb);
  return () => window.removeEventListener(HOLIDAY_NOTICES_CHANGED, cb);
}

export function sendHolidayNotice(notice: Omit<HolidayNotice, "id">): void {
  const existing = loadHolidayNotices().filter(n => n.holidayDate !== notice.holidayDate);
  existing.push({ ...notice, id: `hn-${notice.holidayDate}` });
  saveHolidayNotices(existing);
}

export function getHolidayNotice(holidayDate: string): HolidayNotice | null {
  return loadHolidayNotices().find(n => n.holidayDate === holidayDate) ?? null;
}

export function deleteHolidayNotice(holidayDate: string): void {
  saveHolidayNotices(loadHolidayNotices().filter(n => n.holidayDate !== holidayDate));
}

/** Returns the date string for the Thursday of the same week as `dateStr` (or the next Thursday if it's past Thu). */
export function nextThursdayFrom(dateStr: string): string {
  const d = new Date(dateStr + "T12:00:00");
  const dow = d.getDay(); // 0=Sun … 6=Sat
  if (dow === 4) return dateStr; // already Thursday
  const days = (4 - dow + 7) % 7;
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Returns true when the Egyptian-law "shift to Thursday" rule applies (non-Islamic, not Fri/Sat, not already Thu). */
export function canShiftToThursday(h: PublicHoliday): boolean {
  if (h.kind === "islamic") return false;
  const dow = new Date(h.date + "T12:00:00").getDay();
  return dow !== 4 && dow !== 5 && dow !== 6;
}

/** Moves a holiday from its original date to the next Thursday (replaces entry in localStorage). */
export function shiftHolidayToThursday(h: PublicHoliday): void {
  const newDate = nextThursdayFrom(h.date);
  shiftHolidayToDate(h, newDate);
}

/** Moves a holiday from its original date to any target date (replaces entry in localStorage). */
export function shiftHolidayToDate(h: PublicHoliday, newDate: string): void {
  if (newDate === h.date) return;
  const s = loadWorkSchedule();
  const updated = s.holidays.filter(x => x.date !== h.date);
  if (!updated.some(x => x.date === newDate)) {
    updated.push({ ...h, date: newDate });
  }
  saveWorkSchedule({ ...s, holidays: updated.sort((a, b) => a.date.localeCompare(b.date)) });
}

export function offDaysInMonth(year: number, month: number, schedule: WorkSchedule): Set<number> {
  const result = new Set<number>();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  for (let d = 1; d <= daysInMonth; d++) {
    if (isDayOff(new Date(year, month, d), schedule)) result.add(d);
  }
  return result;
}

/** The deduction table in one line, from the saved rules: "15 min late → ¼ day · 30 min → ½ day · more than 30 min → 1 day". */
export function deductionTableText(rules: DeductionRule[]): string {
  const sorted = [...rules].sort((a, b) => a.minutesLate - b.minutesLate);
  return sorted.map((r, i) => {
    const prev = sorted[i - 1];
    const when = prev && r.minutesLate === prev.minutesLate + 1 ? `more than ${prev.minutesLate} min` : `${r.minutesLate} min${i === 0 ? " late" : ""}`;
    return `${when} → ${deductionLabel(r.deductFraction)}`;
  }).join(" · ");
}
