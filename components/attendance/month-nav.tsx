"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { shiftMonth } from "@/lib/attendance-view";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const monthTitle = (year: number, month: number) => `${MONTHS[month]} ${year}`;

/** Previous / next month, never past this month, with a jump back to it. */
export function MonthNav({ year, month, onChange }: { year: number; month: number; onChange: (v: { year: number; month: number }) => void }) {
  const now = new Date();
  const isCurrent = year === now.getFullYear() && month === now.getMonth();
  return (
    <div className="flex items-center gap-1">
      <Button variant="outline" size="icon" className="h-11 w-11" aria-label="Previous month" onClick={() => onChange(shiftMonth(year, month, -1))}>
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <p className="min-w-36 text-center text-sm font-semibold text-primary" aria-live="polite">{monthTitle(year, month)}</p>
      <Button variant="outline" size="icon" className="h-11 w-11" aria-label="Next month" disabled={isCurrent} onClick={() => onChange(shiftMonth(year, month, 1))}>
        <ChevronRight className="h-4 w-4" />
      </Button>
      {!isCurrent && <Button variant="ghost" className="h-11" onClick={() => onChange({ year: now.getFullYear(), month: now.getMonth() })}>This month</Button>}
    </div>
  );
}
