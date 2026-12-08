// Pure rules for outside (client) meetings. No React, no storage: unit-tested in meetings.test.ts.

import type { VisitRequest } from "@/lib/requests-store";
import { todayISO } from "@/lib/format";

export function parseDateTime(date: string, time: string) { return new Date(`${date}T${time || "00:00"}`); }

// A visit is "needs closure" when it's approved, dated today or earlier, and not yet closed.
export function needsClosure(v: VisitRequest) {
  return v.status === "approved" && v.date <= todayISO() && !v.closed;
}

// Can Start = approved, today, not closed, not yet started, within 30 min window before scheduled time.
export function canStart(v: VisitRequest): boolean {
  if (v.status !== "approved" || v.date !== todayISO() || v.closed || v.startedAt) return false;
  const now = Date.now();
  const scheduled = parseDateTime(v.date, v.time).getTime();
  const windowStart = scheduled - 60 * 60 * 1000;
  return now >= windowStart;
}
