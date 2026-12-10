"use client";

import { OfficeTab } from "@/components/hr/office-schedule/office-tab";
import { ScheduleTab } from "@/components/hr/office-schedule/schedule-tab";

/* ── Office & Schedule (merged) ── */
export function OfficeScheduleTab() {
  return (
    <div className="space-y-10">
      <OfficeTab />
      <div className="border-t border-brand-100 dark:border-slate-800" />
      <ScheduleTab />
    </div>
  );
}
