import { describe, expect, it } from "vitest";
import { ATTENDANCE_PER_PERSON_FLAG, attendancePersonKey, migrateAttendancePerPerson } from "./attendance-store";

function storage(init: Record<string, unknown>) {
  const m = new Map(Object.entries(init).map(([k, v]) => [k, JSON.stringify(v)]));
  return {
    m,
    get length() { return m.size; },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}
const s = (employeeId?: string) => ({ at: "2026-12-07T09:00:00.000Z", distance: 5, waived: false, ...(employeeId ? { employeeId } : {}) });

describe("migrateAttendancePerPerson", () => {
  it("moves each stamp to the person it names, with its note, and keeps unnamed stamps where they are", () => {
    const st = storage({
      "opshub-demo-attendance-2026-12-07": { checkIn: s("ahmed"), deductionNote: "traffic", checkOut: s("sara"), earlyNote: "doctor" },
      "opshub-demo-attendance-2026-12-08": { checkIn: s(), deductionNote: "old" },
      "opshub-demo-attendance-unlocks": { x: 1 },
    });
    expect(migrateAttendancePerPerson(st)).toBe(2);
    expect(JSON.parse(st.m.get(attendancePersonKey("ahmed", "2026-12-07"))!)).toEqual({ checkIn: s("ahmed"), deductionNote: "traffic" });
    expect(JSON.parse(st.m.get(attendancePersonKey("sara", "2026-12-07"))!)).toEqual({ checkOut: s("sara"), earlyNote: "doctor" });
    expect(st.m.has("opshub-demo-attendance-2026-12-07")).toBe(false);
    expect(JSON.parse(st.m.get("opshub-demo-attendance-2026-12-08")!)).toEqual({ checkIn: s(), deductionNote: "old" });
    expect(st.m.has("opshub-demo-attendance-unlocks")).toBe(true);
    expect(st.m.get(ATTENDANCE_PER_PERSON_FLAG)).toBeTruthy();
    expect(migrateAttendancePerPerson(st)).toBe(0); // once
  });
  it("never overwrites a stamp the person already has", () => {
    const own = { checkIn: { ...s("ahmed"), at: "2026-12-07T08:00:00.000Z" } };
    const st = storage({ "opshub-demo-attendance-2026-12-07": { checkIn: s("ahmed") }, [attendancePersonKey("ahmed", "2026-12-07")]: own });
    expect(migrateAttendancePerPerson(st)).toBe(0);
    expect(JSON.parse(st.m.get(attendancePersonKey("ahmed", "2026-12-07"))!)).toEqual(own);
    expect(st.m.has("opshub-demo-attendance-2026-12-07")).toBe(true);
  });
});
