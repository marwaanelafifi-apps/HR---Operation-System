import { describe, expect, it } from "vitest";
import type { DailyTask, ProjectAssessment } from "./crm-store";
import { assessmentFields, filterSubmissions, unitRows } from "./project-submissions";

const a = { projectName: "Palm", companyName: " Emaar ", location: "", unitTable: [
  { unitType: "Apartment", floor: "Typical", areaFrom: "120", areaTo: "", gardenArea: "", terraceArea: "", startingPrice: "5M" },
  { unitType: "", floor: "Typical", areaFrom: "", areaTo: "", gardenArea: "", terraceArea: "", startingPrice: "" },
] } as unknown as ProjectAssessment;

describe("project submissions", () => {
  it("lists filled text fields and never the unit table array", () => {
    const f = assessmentFields(a);
    expect(f).toEqual([{ label: "Company", value: "Emaar" }]);
    expect(f.some(x => x.value.includes("[object"))).toBe(false);
  });

  it("keeps only unit rows with content and tolerates old shapes", () => {
    expect(unitRows(a)).toHaveLength(1);
    expect(unitRows({ unitTable: "old text" } as unknown as ProjectAssessment)).toEqual([]);
    expect(unitRows(undefined)).toEqual([]);
  });

  it("filters by person, inclusive date range and search", () => {
    const tasks = [
      { id: "1", employeeName: "Ahmed", date: "2026-12-01", data: { assessment: a } },
      { id: "2", employeeName: "Nour", date: "2026-12-05", data: { assessment: { ...a, projectName: "Zed" } } },
    ] as unknown as DailyTask[];
    expect(filterSubmissions(tasks, { employee: "Nour", from: "", to: "", q: "" }).map(t => t.id)).toEqual(["2"]);
    expect(filterSubmissions(tasks, { employee: "all", from: "2026-12-01", to: "2026-12-01", q: "" }).map(t => t.id)).toEqual(["1"]);
    expect(filterSubmissions(tasks, { employee: "all", from: "", to: "", q: "zed" }).map(t => t.id)).toEqual(["2"]);
  });
});
