// Leave rules (Phase 6d, decisions A4, A5, A7). Pure, tested in leave-rules.test.ts.
//
// A4  Emergency (casual) leave may start today or up to 3 days back, needs a reason and still
//     goes to HR for approval. Annual leave keeps the 2 days' notice.
// A5  A request's length is counted in working days: the weekly days off and the holidays from
//     HR › Office & Schedule are left out. `VacationRequest.days` stores working days from 6d;
//     older records are recounted once (`migrateLeaveWorkingDays`, flag below) and keep their
//     calendar count in `calendarDays`.
// A7  Overlap: another approved or waiting leave of the same person on any of the same days.

import { addDaysISO } from "./format";

export const EMERGENCY_BACKDATE_DAYS = 3;
export const ANNUAL_NOTICE_DAYS = 2;

/** "Casual" is the store key of emergency (casual) leave; the key is unchanged. */
export const isEmergencyLeave = (type: string) => type === "Casual";

/** Short name used in lists: "Annual", "Emergency". */
export const leaveTypeShort = (type: string) => (isEmergencyLeave(type) ? "Emergency" : type);

/** Earliest first day for this type, from `today`: emergency up to 3 days back, annual 2 days ahead. */
export function earliestLeaveStart(type: string, today: string): string {
  return isEmergencyLeave(type) ? addDaysISO(-EMERGENCY_BACKDATE_DAYS, today) : addDaysISO(ANNUAL_NOTICE_DAYS, today);
}

