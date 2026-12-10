import { describe, expect, it } from "vitest";
import { bypassRows, matchesPerson, withBypass } from "./attendance-bypass";

const people = [
  { id: "a", name: "Zed", role: "Broker", department: "Sales", status: "Active" },
  { id: "b", name: "Amy", role: "Finance", department: "Finance", status: "Active" },
  { id: "c", name: "Old", role: "Broker", status: "Inactive" },
];

describe("attendance bypass", () => {
  it("lists active people from the live store, bypassed first", () => {
    const rows = bypassRows(people, { a: true });
    expect(rows.map(r => r.id)).toEqual(["a", "b"]);
    expect(rows[0].bypass).toBe(true);
  });

  it("uses saved values over demo defaults", () => {
    expect(bypassRows(people, {}, { b: true }).find(r => r.id === "b")?.bypass).toBe(true);
    expect(bypassRows(people, { b: false }, { b: true }).find(r => r.id === "b")?.bypass).toBe(false);
  });

  it("persists everyone's state when one changes", () => {
    const rows = bypassRows(people, {}, { b: true });
    expect(withBypass(rows, "a", true)).toEqual({ a: true, b: true });
  });

  it("searches name, role and department", () => {
    const [row] = bypassRows(people, {});
    expect(matchesPerson(row, "finance")).toBe(true);
    expect(matchesPerson(row, "broker")).toBe(false);
  });
});
