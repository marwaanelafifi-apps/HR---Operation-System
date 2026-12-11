import { describe, expect, it } from "vitest";
import { DEFAULT_SCHEDULE } from "./work-schedule";
import { lateLabel, mergeSchedule, officeError, sameOffice, sameSchedule, scheduleEdits } from "./office-schedule-form";

const office = { name: "HQ", radius: "150", lat: "29.9285", lng: "30.9188", link: "" };

describe("office form", () => {
  it("validates name, coordinates and radius", () => {
    expect(officeError(office)).toBeUndefined();
    expect(officeError({ ...office, name: " " })).toMatch(/name/);
    expect(officeError({ ...office, lat: "" })).toMatch(/coordinates/);
    expect(officeError({ ...office, lat: "95" })).toMatch(/coordinates/);
    expect(officeError({ ...office, radius: "10" })).toMatch(/20 and 2000/);
  });
  it("compares ignoring surrounding spaces", () => {
    expect(sameOffice(office, { ...office, name: "HQ " })).toBe(true);
    expect(sameOffice(office, { ...office, radius: "200" })).toBe(false);
  });
});

describe("schedule form", () => {
  it("detects edits and never writes over holidays", () => {
    const base = scheduleEdits(DEFAULT_SCHEDULE);
    expect(sameSchedule(base, scheduleEdits(DEFAULT_SCHEDULE))).toBe(true);
    const edited = { ...base, saturdayOffRule: "all" as const };
    expect(sameSchedule(base, edited)).toBe(false);
    const stored = { ...DEFAULT_SCHEDULE, holidays: [{ date: "2026-12-25", name: "Added meanwhile", kind: "civil" as const }] };
    const merged = mergeSchedule(stored, edited);
    expect(merged.holidays).toEqual(stored.holidays);
    expect(merged.saturdayOffRule).toBe("all");
  });
  it("describes lateness relative to each day's start", () => {
    expect(lateLabel(15)).toBe("15 minutes after the shift starts");
    expect(lateLabel(60)).toBe("1 hour after the shift starts");
    expect(lateLabel(120)).toBe("2 hours after the shift starts");
    expect(lateLabel(90)).toBe("1 h 30 min after the shift starts");
  });
});
