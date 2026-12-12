"use client";

import { useRef, useState } from "react";
import { BadgeCheck, CalendarCheck2, CalendarClock, CalendarX2, CircleAlert, CircleHelp, Clock3, Coffee, Hourglass, PartyPopper, type LucideIcon } from "lucide-react";
import { CALENDAR_LABEL, dayWord, WEEKDAY_SHORT, type CalendarDay, type CalendarKind } from "@/lib/attendance-view";
import type { WindowState } from "@/lib/excuse-payroll";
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

/** Excuse / decision state of late or early minutes: an icon next to the word (and alone on phones). */
const PAY_ICON: Partial<Record<WindowState, LucideIcon>> = {
  excused: BadgeCheck, "month-end": BadgeCheck, "partly-excused": BadgeCheck, pending: Hourglass, "needs-decision": CircleAlert,
};

/** "Tue, Dec 2: Partly excused, 45 min late, ¼ day deduction, −0.5d manager deduction" */
export function dayAriaLabel(c: CalendarDay): string {
  const parts = [dayWord(c) + (c.holidayName ? ` (${c.holidayName})` : "")];
  if (c.delay > 0) parts.push(`${c.delay} min late`);
  const early = c.pay.windows.find(w => w.kind === "early");
  if (early) parts.push(`${early.minutes} min early`);
  if (c.delayDeduct > 0) parts.push(`${deductionLabel(c.delayDeduct)} deduction`);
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
      <li className="flex items-center gap-1.5"><Hourglass className="h-3.5 w-3.5" aria-hidden />Excuse pending</li>
      <li className="flex items-center gap-1.5"><CircleAlert className="h-3.5 w-3.5" aria-hidden />Needs a decision</li>
      <li className="flex items-center gap-1.5"><BadgeCheck className="h-3.5 w-3.5" aria-hidden />Excused</li>
      <li className="flex items-center gap-1.5"><span className="font-semibold text-danger-700 dark:text-rose-300">−Xd</span> deduction</li>
      <li className="flex items-center gap-1.5"><span className="font-semibold text-success-700 dark:text-emerald-300">+Xd</span> bonus</li>
    </ul>
  );
}

/**
 * Month grid. Every day is a button that opens its details. Phones get the date, an icon and the pills;
 * wider screens add the kind in words. One Tab stop: arrow keys move by day / week, Home / End to the
 * month's first / last day.
 */
export function MonthCalendar({ year, month, days, onOpen, selected }: {
  year: number;
  month: number;
  days: CalendarDay[];
  onOpen: (day: number) => void;
  selected?: number | null;
}) {
  const lead = new Date(year, month, 1).getDay();
  const todayDay = days.find(d => d.isToday)?.day;
  const [focusDay, setFocusDay] = useState<number | null>(null);
  const active = focusDay ?? selected ?? todayDay ?? 1;
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  function onKey(e: React.KeyboardEvent, day: number) {
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    let next = day;
    if (e.key in step) next = day + step[e.key];
    else if (e.key === "Home") next = 1;
    else if (e.key === "End") next = days.length;
    else return;
    e.preventDefault();
    next = Math.min(days.length, Math.max(1, next));
    setFocusDay(next);
    refs.current[next - 1]?.focus();
  }
  return (
    <div>
      <div className="grid grid-cols-7 gap-1 sm:gap-1.5" aria-hidden>
        {WEEKDAY_SHORT.map(d => <p key={d} className="py-1 text-center text-xs font-semibold text-muted">{d}</p>)}
      </div>
      <ol className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {Array.from({ length: lead }, (_, i) => <li key={`lead-${i}`} aria-hidden />)}
        {days.map(c => {
          const hue = KIND_HUE[c.kind];
          const PayIcon = c.payState ? PAY_ICON[c.payState] : undefined;
          const Icon = PayIcon ?? KIND_ICON[c.kind];
          return (
            <li key={c.day} className="min-w-0">
              <button
                type="button"
                ref={el => { refs.current[c.day - 1] = el; }}
                tabIndex={c.day === active ? 0 : -1}
                onKeyDown={e => onKey(e, c.day)}
                onFocus={() => setFocusDay(c.day)}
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
                <span className="hidden w-full truncate text-xs font-medium sm:block">{c.holidayName ?? (c.kind === "future" ? "" : dayWord(c))}</span>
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
