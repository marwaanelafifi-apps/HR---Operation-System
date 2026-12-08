import { describe, expect, it } from "vitest";
import { clampISO, initialFocus, isOutOfRange, isValidISO, monthGrid, moveFocus, shiftMonths } from "./date-grid";

describe("isValidISO", () => {
  it("accepts real dates and rejects the rest", () => {
    expect(isValidISO("2026-12-08")).toBe(true);
    expect(isValidISO("2028-02-29")).toBe(true);
    expect(isValidISO("2026-02-29")).toBe(false);
    expect(isValidISO("2026-13-01")).toBe(false);
    expect(isValidISO("")).toBe(false);
    expect(isValidISO("08/12/2026")).toBe(false);
  });
});

describe("monthGrid", () => {
  it("starts on the right weekday and pads to whole weeks", () => {
    const dec = monthGrid(2026, 11); // 1 Dec 2026 is a Tuesday
    expect(dec.slice(0, 3)).toEqual([null, null, "2026-12-01"]);
    expect(dec.length % 7).toBe(0);
    expect(dec.filter(Boolean)).toHaveLength(31);
    expect(dec.filter(Boolean).at(-1)).toBe("2026-12-31");
  });
  it("handles a month that starts on Sunday", () => {
    expect(monthGrid(2026, 1)[0]).toBe("2026-02-01");
  });
});

describe("range helpers", () => {
  it("checks and clamps inclusive bounds", () => {
    expect(isOutOfRange("2026-12-07", "2026-12-08")).toBe(true);
    expect(isOutOfRange("2026-12-08", "2026-12-08", "2026-12-08")).toBe(false);
    expect(isOutOfRange("2026-12-09", undefined, "2026-12-08")).toBe(true);
    expect(clampISO("2026-12-01", "2026-12-08")).toBe("2026-12-08");
    expect(clampISO("2027-01-01", undefined, "2026-12-31")).toBe("2026-12-31");
    expect(clampISO("2026-12-10", "2026-12-08", "2026-12-31")).toBe("2026-12-10");
  });
});

describe("shiftMonths", () => {
  it("keeps the day, clamped to the target month", () => {
    expect(shiftMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(shiftMonths("2028-03-31", -1)).toBe("2028-02-29");
    expect(shiftMonths("2026-12-15", 1)).toBe("2027-01-15");
    expect(shiftMonths("2026-01-15", -1)).toBe("2025-12-15");
    expect(shiftMonths("2028-02-29", 12)).toBe("2029-02-28");
  });
});

describe("moveFocus", () => {
  const d = "2026-12-08"; // Tuesday
  it("moves by day and week across month edges", () => {
    expect(moveFocus(d, "ArrowLeft")).toBe("2026-12-07");
    expect(moveFocus(d, "ArrowRight")).toBe("2026-12-09");
    expect(moveFocus(d, "ArrowUp")).toBe("2026-12-01");
    expect(moveFocus(d, "ArrowDown")).toBe("2026-12-15");
    expect(moveFocus("2026-12-31", "ArrowRight")).toBe("2027-01-01");
    expect(moveFocus("2026-12-03", "ArrowUp")).toBe("2026-11-26");
  });
  it("Home / End go to Sunday / Saturday of the week", () => {
    expect(moveFocus(d, "Home")).toBe("2026-12-06");
    expect(moveFocus(d, "End")).toBe("2026-12-12");
  });
  it("PageUp / PageDown move a month, or a year with Shift", () => {
    expect(moveFocus(d, "PageUp")).toBe("2026-11-08");
    expect(moveFocus(d, "PageDown")).toBe("2027-01-08");
    expect(moveFocus(d, "PageUp", true)).toBe("2025-12-08");
    expect(moveFocus(d, "PageDown", true)).toBe("2027-12-08");
  });
});

describe("initialFocus", () => {
  it("uses the value, else today, inside the bounds", () => {
    expect(initialFocus("2026-12-20", "2026-12-08")).toBe("2026-12-20");
    expect(initialFocus("", "2026-12-08")).toBe("2026-12-08");
    expect(initialFocus("", "2026-12-08", "2026-12-10")).toBe("2026-12-10");
    expect(initialFocus("2026-12-01", "2026-12-08", "2026-12-05")).toBe("2026-12-05");
  });
});
