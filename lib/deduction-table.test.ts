import { describe, expect, it } from "vitest";
import { DEFAULT_SCHEDULE, DEDUCTION_TABLE_FLAG, deductionForDelay, deductionLabel, isOldDefaultTable, migrateDeductionTable } from "./work-schedule";

const s = DEFAULT_SCHEDULE;

describe("company deduction table (15 → ¼, 30 → ½, more than 30 → 1 day)", () => {
  it.each([
    [0, 0], [14, 0], [15, 0.25], [29, 0.25], [30, 0.5], [31, 1], [45, 1], [60, 1], [240, 1],
  ])("%i min → %f day", (min, frac) => expect(deductionForDelay(min, s)).toBe(frac));

  it("45 min late → 1 day; 15 min covered leaves 30 → ½ day; 45 min covered leaves nothing", () => {
    expect(deductionForDelay(45, s)).toBe(1);
    expect(deductionForDelay(45 - 15, s)).toBe(0.5);
    expect(deductionForDelay(45 - 45, s)).toBe(0);
  });

  it("reads only the configured table", () => {
    const edited = { ...s, deductionRules: [{ minutesLate: 10, deductFraction: 0.75, label: "" }] };
    expect(deductionForDelay(12, edited)).toBe(0.75);
    expect(deductionForDelay(9, edited)).toBe(0);
  });
});

describe("deductionLabel", () => {
  it("shows the exact fraction", () => {
    expect(deductionLabel(0)).toBe("");
    expect(deductionLabel(0.25)).toBe("¼ day");
    expect(deductionLabel(0.5)).toBe("½ day");
    expect(deductionLabel(0.75)).toBe("¾ day");
    expect(deductionLabel(1)).toBe("1 day");
    expect(deductionLabel(2)).toBe("2 days");
    expect(deductionLabel(1.25)).toBe("1¼ days");
  });
});

function mem(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}
const KEY = "opshub-demo-work-schedule-v1";
const old = [{ minutesLate: 60, deductFraction: 1, label: "x" }, { minutesLate: 15, deductFraction: 0.25, label: "y" }, { minutesLate: 30, deductFraction: 0.5, label: "z" }];

describe("migrateDeductionTable", () => {
  it("replaces a stored old default once and keeps the rest of the schedule", () => {
    const st = mem({ [KEY]: JSON.stringify({ saturdayOffRule: "all", deductionRules: old }) });
    expect(isOldDefaultTable(old)).toBe(true);
    expect(migrateDeductionTable(st)).toBe("replaced");
    const saved = JSON.parse(st.m.get(KEY)!);
    expect(saved.saturdayOffRule).toBe("all");
    expect(saved.deductionRules.map((r: { minutesLate: number }) => r.minutesLate)).toEqual([15, 30, 31]);
    expect(st.m.get(DEDUCTION_TABLE_FLAG)).toBeTruthy();
    expect(migrateDeductionTable(st)).toBe("skipped");
  });
  it("leaves a table HR edited by hand", () => {
    const edited = [{ minutesLate: 20, deductFraction: 0.5, label: "" }];
    const st = mem({ [KEY]: JSON.stringify({ deductionRules: edited }) });
    expect(migrateDeductionTable(st)).toBe("kept");
    expect(JSON.parse(st.m.get(KEY)!).deductionRules).toEqual(edited);
  });
  it("does nothing without a saved schedule (defaults apply)", () => {
    const st = mem();
    expect(migrateDeductionTable(st)).toBe("kept");
    expect(st.m.has(KEY)).toBe(false);
  });
});

describe("deductionTableText", () => {
  it("describes the company table in one line", async () => {
    const { deductionTableText, DEFAULT_SCHEDULE } = await import("./work-schedule");
    expect(deductionTableText(DEFAULT_SCHEDULE.deductionRules)).toBe("15 min late → ¼ day · 30 min → ½ day · more than 30 min → 1 day");
  });
});
