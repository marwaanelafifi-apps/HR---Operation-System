import { afterEach, describe, expect, it, vi } from "vitest";
import { addDaysISO, addMonthsISO, localDateISO, parseLocalDate, todayISO } from "./format";

// The config pins TZ=Africa/Cairo (UTC+2 in December).
afterEach(() => { vi.useRealTimers(); });

describe("local calendar dates (Africa/Cairo)", () => {
  it("runs in the Cairo timezone", () => {
    expect(new Date("2026-12-05T23:30:00Z").getTimezoneOffset()).toBe(-120);
  });

  it("todayISO is the local date just after midnight, not the UTC date", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-05T23:30:00Z")); // 01:30 on Dec 6 in Cairo
    expect(new Date().toISOString().slice(0, 10)).toBe("2026-12-05"); // the old, wrong value
    expect(todayISO()).toBe("2026-12-06");
  });

  it("localDateISO formats the local calendar day", () => {
    expect(localDateISO(new Date(2026, 0, 9, 0, 15))).toBe("2026-01-09");
  });

  it("parseLocalDate is local midnight", () => {
    const d = parseLocalDate("2026-03-01");
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 2, 1, 0]);
  });

  it("addDaysISO crosses month and year boundaries without UTC drift", () => {
    expect(addDaysISO(1, "2026-12-31")).toBe("2027-01-01");
    expect(addDaysISO(-1, "2026-03-01")).toBe("2026-02-28");
    // Previously maxEndDate("2026-12-10", 4) returned "2026-12-12" in Cairo.
    expect(addDaysISO(4 - 1, "2026-12-10")).toBe("2026-12-13");
  });

  it("addDaysISO defaults to today (local)", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-05T22:30:00Z")); // 00:30 on Dec 6 in Cairo
    expect(addDaysISO(1)).toBe("2026-12-07");
  });

  it("addMonthsISO adds calendar months", () => {
    expect(addMonthsISO(3, "2026-01-15")).toBe("2026-04-15");
  });
});
