"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import * as Popover from "@radix-ui/react-popover";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { fmtLongDate, parseLocalDate, todayISO } from "@/lib/format";
import {
  GRID_KEYS, initialFocus, isOutOfRange, isValidISO, monthGrid, moveFocus, shiftMonths, type GridKey,
} from "@/lib/date-grid";

const MONTHS = ["January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"];
const DAYS = [["Su", "Sunday"], ["Mo", "Monday"], ["Tu", "Tuesday"], ["We", "Wednesday"], ["Th", "Thursday"], ["Fr", "Friday"], ["Sa", "Saturday"]];

/** dd/mm/yyyy, the format the trigger has always shown. */
function displayDate(iso: string) {
  return isValidISO(iso)
    ? parseLocalDate(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit", year: "numeric" })
    : "";
}

const navBtn = cn(
  "grid h-9 w-9 place-items-center rounded-md text-secondary transition-colors duration-fast",
  "hover:bg-brand-50 hover:text-primary dark:hover:bg-brand-950",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600",
);

const footBtn = cn(
  "rounded-md px-2 py-1 text-sm font-medium transition-colors duration-fast",
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600",
  "disabled:cursor-not-allowed disabled:opacity-50",
);

interface DatePickerProps {
  value: string;                    // YYYY-MM-DD
  onChange: (v: string) => void;
  min?: string;                     // YYYY-MM-DD
  max?: string;                     // YYYY-MM-DD
  /** Accepted for API compatibility; the form validates required dates itself. */
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  /** Names the field when there is no <label>, e.g. "From date"; the chosen date is read after it. */
  ariaLabel?: string;
  className?: string;
}

/**
 * Date field with a calendar popover. Keyboard: arrows move a day / week, Home / End the week,
 * PageUp / PageDown a month (Shift: a year), Enter or Space picks, Esc closes and returns focus.
 */
export function DatePicker({
  value, onChange, min, max,
  disabled, placeholder = "Pick a date", ariaLabel, className,
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const today = todayISO();
  const [focusISO, setFocusISO] = useState(() => initialFocus(value, today, min, max));
  const gridRef = useRef<HTMLTableElement>(null);
  const moveDomFocus = useRef(false);

  const view = parseLocalDate(focusISO);
  const viewYear = view.getFullYear();
  const viewMonth = view.getMonth();
  const cells = monthGrid(viewYear, viewMonth);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const todayAllowed = !isOutOfRange(today, min, max);

  function focusDay(iso: string) {
    gridRef.current?.querySelector<HTMLButtonElement>(`button[data-iso="${iso}"]`)?.focus();
  }

  // After a keyboard move the newly focused day may be in a freshly rendered month.
  useEffect(() => {
    if (!moveDomFocus.current) return;
    moveDomFocus.current = false;
    focusDay(focusISO);
  }, [focusISO]);

  function onOpenChange(next: boolean) {
    if (next) setFocusISO(initialFocus(value, today, min, max));
    setOpen(next);
  }

  function pick(iso: string) {
    if (isOutOfRange(iso, min, max)) return;
    onChange(iso);
    setOpen(false);
  }

  function onGridKeyDown(e: KeyboardEvent<HTMLTableElement>) {
    if (!GRID_KEYS.has(e.key)) return;
    e.preventDefault();
    moveDomFocus.current = true;
    setFocusISO(moveFocus(focusISO, e.key as GridKey, e.shiftKey));
  }

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <div className={cn("relative", className)}>
        <Popover.Trigger asChild>
          <button
            type="button"
            disabled={disabled}
            aria-haspopup="dialog"
            aria-label={ariaLabel ? `${ariaLabel}: ${value ? displayDate(value) : "not set"}` : undefined}
            className={cn(
              "flex h-11 w-full items-center gap-2.5 rounded-md border border-border bg-surface-card px-3 text-left text-base text-primary sm:h-10 sm:text-sm",
              "transition-colors duration-fast hover:border-brand-600",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-1 focus-visible:ring-offset-surface-card",
              "disabled:cursor-not-allowed disabled:opacity-50",
              open && "border-brand-600",
            )}
          >
            <CalendarDays className="h-4 w-4 shrink-0 text-muted" aria-hidden />
            <span className={cn("flex-1 truncate tabular-nums", !value && "text-muted")}>
              {value ? displayDate(value) : placeholder}
            </span>
          </button>
        </Popover.Trigger>
      </div>

      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          collisionPadding={12}
          aria-label="Choose a date"
          onOpenAutoFocus={e => { e.preventDefault(); focusDay(focusISO); }}
          // Esc closes only the calendar: some forms close themselves on any window Escape.
          onEscapeKeyDown={e => e.stopPropagation()}
          className="z-50 w-[19rem] max-w-[calc(100vw-1.5rem)] rounded-lg border border-border bg-surface-card p-3 text-primary shadow-lg focus:outline-none"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <button type="button" className={navBtn} aria-label="Previous month" onClick={() => setFocusISO(f => shiftMonths(f, -1))}>
              <ChevronLeft className="h-4 w-4" aria-hidden />
            </button>
            <p className="text-sm font-semibold text-primary" aria-live="polite">{MONTHS[viewMonth]} {viewYear}</p>
            <button type="button" className={navBtn} aria-label="Next month" onClick={() => setFocusISO(f => shiftMonths(f, 1))}>
              <ChevronRight className="h-4 w-4" aria-hidden />
            </button>
          </div>

          <table ref={gridRef} role="grid" aria-label={`${MONTHS[viewMonth]} ${viewYear}`} onKeyDown={onGridKeyDown} className="w-full border-collapse">
            <thead>
              <tr>
                {DAYS.map(([short, full]) => (
                  <th key={short} scope="col" abbr={full} className="pb-1 text-center text-xs font-medium text-muted">{short}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weeks.map((week, w) => (
                <tr key={w}>
                  {week.map((iso, d) => {
                    if (!iso) return <td key={d} />;
                    const sel = iso === value;
                    const isToday = iso === today;
                    const off = isOutOfRange(iso, min, max);
                    return (
                      <td key={d} role="gridcell" className="p-0.5 text-center" aria-selected={sel}>
                        <button
                          type="button"
                          data-iso={iso}
                          tabIndex={iso === focusISO ? 0 : -1}
                          aria-label={fmtLongDate(iso)}
                          aria-disabled={off || undefined}
                          aria-current={isToday ? "date" : undefined}
                          onClick={() => pick(iso)}
                          onFocus={() => { if (iso !== focusISO) setFocusISO(iso); }}
                          className={cn(
                            "mx-auto grid h-10 w-10 place-items-center rounded-md text-sm tabular-nums transition-colors duration-fast sm:h-9 sm:w-9",
                            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-1 focus-visible:ring-offset-surface-card",
                            sel && "bg-brand-700 font-semibold text-on-brand",
                            !sel && isToday && "font-semibold text-brand-700 ring-1 ring-inset ring-brand-700 dark:text-brand-300 dark:ring-brand-300",
                            !sel && !off && "hover:bg-brand-50 dark:hover:bg-brand-950",
                            !sel && !isToday && !off && "text-primary",
                            off && "cursor-not-allowed text-muted line-through opacity-60",
                          )}
                        >
                          {Number(iso.slice(8))}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-2 flex items-center justify-between border-t border-border pt-2">
            <button type="button" className={cn(footBtn, "text-secondary hover:text-primary")}
              onClick={() => { onChange(""); setOpen(false); }}>
              Clear
            </button>
            <button type="button" disabled={!todayAllowed} className={cn(footBtn, "text-link hover:text-link-hover")}
              onClick={() => pick(today)}>
              Today
            </button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
