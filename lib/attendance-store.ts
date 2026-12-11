// Shared attendance localStorage helpers — used by both AttendanceWorkspace and MeetingsWorkspace.

export type AttendanceStamp = {
  at: string;
  /** Who stamped (Phase 6d). Records are kept per day on this device, so older stamps carry no person. */
  employeeId?: string;
  distance: number | null;
  accuracy?: number | null;
  waived: boolean;
  kind?: "office" | "field";
  meetingId?: string;
  meetingZone?: string;
  projectName?: string;
  lat?: number;
  lng?: number;
};

export type DayRecord = { checkIn?: AttendanceStamp; checkOut?: AttendanceStamp; deductionNote?: string; earlyNote?: string };

export const ATTENDANCE_CHANGED = "opshub-attendance-changed";

export function attendanceDayKey(dateStr?: string): string {
  if (dateStr) return `opshub-demo-attendance-${dateStr}`;
  const d = new Date();
  return `opshub-demo-attendance-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function readAttendanceRecord(dateStr?: string): DayRecord {
  const key = attendanceDayKey(dateStr);
  try { return JSON.parse(window.localStorage.getItem(key) ?? "{}"); } catch { return {}; }
}

export function writeAttendanceRecord(record: DayRecord, dateStr?: string) {
  const key = attendanceDayKey(dateStr);
  try { window.localStorage.setItem(key, JSON.stringify(record)); } catch { /* storage unavailable */ }
  window.dispatchEvent(new Event(ATTENDANCE_CHANGED));
}

export function loadMonthRecords(year: number, month: number): Record<number, DayRecord> {
  const result: Record<number, DayRecord> = {};
  const days = new Date(year, month + 1, 0).getDate();
  for (let day = 1; day <= days; day++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    result[day] = readAttendanceRecord(dateStr);
  }
  return result;
}

/** Record a field checkout from a closed outside meeting. Returns false if already checked out. */
export function recordMeetingCheckOut(
  meetingId: string,
  meetingZone: string,
  projectName: string,
  lat?: number,
  lng?: number,
  employeeId?: string,
): boolean {
  const record = readAttendanceRecord();
  if (record.checkOut) return false;
  writeAttendanceRecord({
    ...record,
    checkOut: {
      at: new Date().toISOString(),
      distance: null,
      accuracy: null,
      waived: false,
      kind: "field",
      employeeId,
      meetingId,
      meetingZone,
      projectName,
      lat,
      lng,
    },
  });
  return true;
}
