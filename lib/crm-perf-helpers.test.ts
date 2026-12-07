import { describe, it, expect } from "vitest";
import {
  isMapsUrl, liveDuration, fmtDays, fmtD, netTone, netLabel,
  fmtDuration, isWeekend, periodMonthsFor,
} from "./crm-perf-helpers";

describe("isMapsUrl", () => {
  it("accepts Google Maps domain", () => {
    expect(isMapsUrl("https://maps.google.com/maps?q=1,2")).toBe(true);
  });
  it("accepts short goo.gl link", () => {
    expect(isMapsUrl("https://goo.gl/maps/abc")).toBe(true);
  });
  it("accepts maps.app.goo.gl", () => {
    expect(isMapsUrl("https://maps.app.goo.gl/xyz")).toBe(true);
  });
  it("accepts google.com subdomain", () => {
    expect(isMapsUrl("https://www.google.com/maps/place/Cairo")).toBe(true);
  });
  it("rejects non-maps URL", () => {
    expect(isMapsUrl("https://facebook.com/page")).toBe(false);
  });
  it("rejects garbage string", () => {
    expect(isMapsUrl("not-a-url")).toBe(false);
  });
});

describe("liveDuration", () => {
  it("returns minutes when under 60", () => {
    const start = new Date(Date.now() - 25 * 60 * 1000).toISOString();
    const end = new Date(Date.now()).toISOString();
    expect(liveDuration(start, end)).toBe("25m");
  });
  it("returns hours and minutes when >= 60", () => {
    const start = new Date(Date.now() - 90 * 60 * 1000).toISOString();
    const end = new Date(Date.now()).toISOString();
    expect(liveDuration(start, end)).toBe("1h 30m");
  });
  it("returns exactly 0m for same instant", () => {
    const t = new Date().toISOString();
    expect(liveDuration(t, t)).toBe("0m");
  });
});

describe("fmtDays", () => {
  it("formats quarter day", () => { expect(fmtDays(0.25)).toBe("¼ day"); });
  it("formats half day", () => { expect(fmtDays(0.5)).toBe("½ day"); });
  it("formats three-quarter day", () => { expect(fmtDays(0.75)).toBe("¾ day"); });
  it("formats 1 day (singular)", () => { expect(fmtDays(1)).toBe("1 day"); });
  it("formats 2 days (plural)", () => { expect(fmtDays(2)).toBe("2 days"); });
  it("formats 3 days", () => { expect(fmtDays(3)).toBe("3 days"); });
});

describe("fmtD", () => {
  it("formats 0", () => { expect(fmtD(0)).toBe("0d"); });
  it("formats 1", () => { expect(fmtD(1)).toBe("1d"); });
  it("formats 0.5", () => { expect(fmtD(0.5)).toBe("0.5d"); });
  it("formats 0.25", () => { expect(fmtD(0.25)).toBe("0.25d"); });
  it("trims redundant zeros", () => { expect(fmtD(2.0)).toBe("2d"); });
});

describe("netTone", () => {
  it("positive is emerald", () => { expect(netTone(1)).toContain("emerald"); });
  it("negative is rose", () => { expect(netTone(-1)).toContain("rose"); });
  it("zero is slate", () => { expect(netTone(0)).toContain("slate"); });
});

describe("netLabel", () => {
  it("returns em-dash for zero", () => { expect(netLabel(0)).toBe("—"); });
  it("prefixes + for bonus", () => { expect(netLabel(1)).toBe("+1d"); });
  it("prefixes − for deduction", () => { expect(netLabel(-0.5)).toBe("−0.5d"); });
});

describe("fmtDuration", () => {
  it("returns null for undefined", () => { expect(fmtDuration(undefined)).toBeNull(); });
  it("returns null for zero", () => { expect(fmtDuration(0)).toBeNull(); });
  it("returns null for negative", () => { expect(fmtDuration(-5)).toBeNull(); });
  it("formats seconds only", () => { expect(fmtDuration(45)).toBe("45s"); });
  it("formats whole minutes", () => { expect(fmtDuration(120)).toBe("2m"); });
  it("formats minutes and seconds", () => { expect(fmtDuration(185)).toBe("3m 5s"); });
});

describe("isWeekend", () => {
  // 2024-01-05 is a Friday (day 5), 2024-01-06 is Saturday (day 6)
  it("Friday is weekend in Egypt", () => { expect(isWeekend(2024, 0, 5)).toBe(true); });
  it("Saturday is weekend in Egypt", () => { expect(isWeekend(2024, 0, 6)).toBe(true); });
  it("Sunday is a workday in Egypt", () => { expect(isWeekend(2024, 0, 7)).toBe(false); });
  it("Wednesday is a workday", () => { expect(isWeekend(2024, 0, 3)).toBe(false); });
});

describe("periodMonthsFor", () => {
  it("month returns only current month", () => { expect(periodMonthsFor("month", 5)).toEqual([5]); });
  it("year returns all 12 months", () => { expect(periodMonthsFor("year", 3)).toEqual([0,1,2,3,4,5,6,7,8,9,10,11]); });
  it("Q1 returns Jan-Mar (0,1,2)", () => { expect(periodMonthsFor("Q1", 1)).toEqual([0, 1, 2]); });
  it("Q2 returns Apr-Jun (3,4,5)", () => { expect(periodMonthsFor("Q2", 4)).toEqual([3, 4, 5]); });
  it("Q3 returns Jul-Sep (6,7,8)", () => { expect(periodMonthsFor("Q3", 7)).toEqual([6, 7, 8]); });
  it("Q4 returns Oct-Dec (9,10,11)", () => { expect(periodMonthsFor("Q4", 10)).toEqual([9, 10, 11]); });
});
