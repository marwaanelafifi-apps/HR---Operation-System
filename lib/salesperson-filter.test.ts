import { describe, expect, it } from "vitest";
import { ALL_SALESPEOPLE, ALL_SALESPEOPLE_LABEL, salespersonOptions } from "./salesperson-filter";

describe("salespersonOptions", () => {
  const people = [{ id: "a", name: "Ahmed" }, { id: "b", name: "Sara" }];

  it("puts the one 'All salespeople' option first, then each person", () => {
    expect(ALL_SALESPEOPLE_LABEL).toBe("All salespeople");
    expect(salespersonOptions(people)).toEqual([
      { value: ALL_SALESPEOPLE, label: "All salespeople" },
      { value: "a", label: "Ahmed" },
      { value: "b", label: "Sara" },
    ]);
  });

  it("keeps leading options before 'All salespeople'", () => {
    expect(salespersonOptions(people, [{ value: "me", label: "My requests" }]).map(o => o.value)).toEqual(["me", "all", "a", "b"]);
  });

  it("lists each person once and skips blank ids and ids that clash with an option", () => {
    const messy = [...people, { id: "a", name: "Ahmed again" }, { id: "", name: "Nobody" }, { id: "all", name: "Clash" }, { id: "me", name: "Me" }];
    expect(salespersonOptions(messy, [{ value: "me", label: "My requests" }]).map(o => o.label))
      .toEqual(["My requests", "All salespeople", "Ahmed", "Sara"]);
  });
});
