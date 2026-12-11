"use client";

import { CalendarCheck2, CalendarClock, CalendarX2, CircleHelp, Clock3, Coffee, PartyPopper, type LucideIcon } from "lucide-react";
import { CALENDAR_LABEL, WEEKDAY_SHORT, type CalendarDay, type CalendarKind } from "@/lib/attendance-view";
import { CATEGORY_DOT, CATEGORY_PILL, type CategoryHue } from "@/lib/category-palette";
import { fmtWeekdayDate } from "@/lib/format";
import { deductionLabel } from "@/lib/work-schedule";
import { cn } from "@/lib/utils";

/** Neighbouring kinds never share a hue; every cell also says its kind in words (or an icon + label). */
export const KIND_HUE: Record<CalendarKind, CategoryHue | null> = {
  present: "green",
  late: "amber",
  absent: "rose",
  unknown: null,
  holiday: "teal",
  "day-off": "slate",
  today: "blue",
  future: null,
};

const KIND_ICON: Record<CalendarKind, LucideIcon | null> = {
  present: CalendarCheck2,
  late: Clock3,
  absent: CalendarX2,
  unknown: CircleHelp,
  holiday: PartyPopper,
  "day-off": Coffee,
  today: CalendarClock,
  future: null,
};

/** "Tue, Dec 2: Late 25 min, ¼ day deduction, −0.5d manager deduction" */
export function dayAriaLabel(c: CalendarDay): string {
  const parts = [CALENDAR_LABEL[c.kind] + (c.holidayName ? ` (${c.holidayName})` : "")];
  if (c.delay > 0) parts.push(`${c.delay} min late${c.delayDeduct > 0 ? `, ${deductionLabel(c.delayDeduct)} deduction` : ""}`);
  if (c.deductionDays > 0) parts.push(`${c.deductionDays} day manager deduction`);
  if (c.bonusDays > 0) parts.push(`${c.bonusDays} day bonus`);
  return `${fmtWeekdayDate(c.ds)}: ${parts.join(", ")}`;
}

export function CalendarLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-secondary" aria-label="Calendar key">
      {(Object.keys(KIND_HUE) as CalendarKind[]).filter(k => KIND_HUE[k] || k === "unknown").map(k => {
        const Icon = KIND_ICON[k];
        const hue = KIND_HUE[k];
        return (
          <li key={k} className="flex items-center gap-1.5">
            <span className={cn("h-2.5 w-2.5 rounded-full", hue ? CATEGORY_DOT[hue] : "border border-current")} aria-hidden />
            {Icon && <Icon className="h-3.5 w-3.5" aria-hidden />}
            {CALENDAR_LABEL[k]}
          </li>
        );
      })}
      <li className="flex items-center gap-1.5"><span className="font-semibold text-danger-700 dark:text-rose-300">−Xd</span> deduction</li>
      <li className="flex items-center gap-1.5"><span className="font-semibold text-success-700 dark:text-emerald-300">+Xd</span> bonus</li>
    </ul>
  );
}

/**
 * Month grid. Every day is a button that opens its details. Phones get the date, an icon and the pills;
 * wider screens add the kind in words.
 */
export function MonthCalendar({ year, month, days, onOpen, selected }: {
  year: number;
  month: number;
  days: CalendarDay[];
  onOpen: (day: number) => void;
  selected?: number | null;
}) {
  const lead = new Date(year, month, 1).getDay();
  return (
    <div>
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5" aria-hidden>
        {WEEKDAY_SHORT.map(d => <p key={d} className="py-1 text-center text-xs font-semibold text-muted">{d}</p>)}
      </div>
      <ol className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {Array.from({ length: lead }, (_, i) => <li key={`lead-${i}`} aria-hidden />)}
        {days.map(c => {
          const hue = KIND_HUE[c.kind];
          const Icon = KIND_ICON[c.kind];
          return (
            <li key={c.day} className="min-w-0">
              <button
                type="button"
                onClick={() => onOpen(c.day)}
                aria-label={dayAriaLabel(c)}
                aria-current={c.isToday ? "date" : undefined}
                aria-pressed={selected === c.day}
                className={cn(
                  "flex h-full min-h-14 w-full min-w-0 flex-col items-center gap-0.5 rounded-md border p-1 text-center transition-colors sm:min-h-20 sm:items-start sm:p-2 sm:text-left",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2",
                  hue ? CATEGORY_PILL[hue] : "bg-surface-card text-secondary",
                  hue ? "border-transparent" : "border",
                  c.isToday && "ring-2 ring-info-500",
                  selected === c.day && "outline outline-2 outline-offset-1 outline-brand-700 dark:outline-brand-300",
                  "hover:brightness-95 dark:hover:brightness-110",
                )}
              >
                <span className="flex w-full items-center justify-center gap-1 sm:justify-between">
                  <span className="text-sm font-semibold tabular-nums">{c.day}</span>
                  {Icon && <Icon className="hidden h-3.5 w-3.5 shrink-0 sm:block" aria-hidden />}
                </span>
                {Icon && <Icon className="h-3.5 w-3.5 sm:hidden" aria-hidden />}
                <span className="hidden w-full truncate text-xs font-medium sm:block">{c.holidayName ?? (c.kind === "future" ? "" : CALENDAR_LABEL[c.kind])}</span>
                {c.delay > 0 && <span className="hidden text-xs tabular-nums sm:block">+{c.delay} min</span>}
                {(c.deductionDays > 0 || c.delayDeduct > 0) && (
                  <span className="text-xs font-semibold tabular-nums text-danger-700 dark:text-rose-300">−{+(c.deductionDays + c.delayDeduct).toFixed(2)}d</span>
                )}
                {c.bonusDays > 0 && <span className="text-xs font-semibold tabular-nums text-success-700 dark:text-emerald-300">+{c.bonusDays}d</span>}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
