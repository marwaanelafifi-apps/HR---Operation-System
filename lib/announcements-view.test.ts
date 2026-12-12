import { describe, expect, it } from "vitest";
import type { Announcement } from "./announcements-store";
import type { Department } from "./departments-store";
import { audienceLabel, composeErrors, isForMe, sortAnnouncements, canDeleteAnnouncement, canPinAnnouncements, canPostAnnouncements } from "./announcements-view";

const ann = (over: Partial<Announcement> = {}): Announcement => ({
  id: "a", title: "T", body: "B", priority: "normal", pinned: false, postedBy: "HR", postedAt: "2026-12-10T09:00:00",
  audience: "all", targetIds: [], ...over,
});
const depts = [{ id: "d1", name: "Sales", memberIds: ["ahmed"] }] as unknown as Department[];
const people = [{ id: "ahmed", name: "Ahmed Khalil" }, { id: "mona", name: "Mona Adel" }, { id: "omar", name: "Omar Nasser" }];

describe("announcements view", () => {
  it("decides who an announcement is for", () => {
    expect(isForMe(ann(), depts, "x")).toBe(true);
    expect(isForMe(ann({ audience: "department", departmentId: "d1" }), depts, "ahmed")).toBe(true);
    expect(isForMe(ann({ audience: "department", departmentId: "d1" }), depts, "mona")).toBe(false);
    expect(isForMe(ann({ audience: "specific", targetIds: ["mona"] }), depts, "mona")).toBe(true);
  });
  it("labels the audience from the live employee list", () => {
    expect(audienceLabel(ann(), depts, people)).toBe("Everyone");
    expect(audienceLabel(ann({ audience: "department", departmentId: "d1" }), depts, people)).toBe("Sales");
    expect(audienceLabel(ann({ audience: "specific", targetIds: ["ahmed", "mona"] }), depts, people)).toBe("Ahmed Khalil & Mona Adel");
    expect(audienceLabel(ann({ audience: "specific", targetIds: ["ahmed", "mona", "omar", "gone"] }), depts, people)).toBe("Ahmed Khalil, Mona Adel +2");
  });
  it("puts pinned posts first, then newest", () => {
    const list = [ann({ id: "old" }), ann({ id: "new", postedAt: "2026-12-11T09:00:00" }), ann({ id: "pin", pinned: true, postedAt: "2026-11-01T09:00:00" })];
    expect(sortAnnouncements(list).map(a => a.id)).toEqual(["pin", "new", "old"]);
  });
  it("names what is missing before posting", () => {
    const f = { title: "", body: "", audience: "specific" as const, departmentId: "", targetIds: [] };
    expect(Object.keys(composeErrors(f)).sort()).toEqual(["audience", "body", "title"]);
    expect(composeErrors({ ...f, title: "x", body: "y", targetIds: ["mona"] })).toEqual({});
  });
});

describe("announcement permissions (Phase 6d A6)", () => {
  const me = (employeeRole: string, employeeId = "u1", employeeName = "Mona Adel") => ({ employeeId, employeeName, employeeRole });
  it("only roles with hr_manage post and pin (Phase 6e: CEO / Owner and Operations Admin by default)", () => {
    for (const r of ["CEO / Owner", "Operations Admin"]) {
      expect(canPostAnnouncements(r)).toBe(true);
      expect(canPinAnnouncements(r)).toBe(true);
    }
    for (const r of ["Sales Manager", "Broker", "Marketeer", "Finance", "", "HR Officer"]) {
      expect(canPostAnnouncements(r)).toBe(false);
      expect(canPinAnnouncements(r)).toBe(false);
    }
  });
  it("those roles delete any post; authors delete their own (older posts by name)", () => {
    const other = { postedBy: "Karim Mansour", postedById: "karim" };
    expect(canDeleteAnnouncement(other, me("Operations Admin"))).toBe(true);
    expect(canDeleteAnnouncement(other, me("Sales Manager"))).toBe(false);
    expect(canDeleteAnnouncement({ postedBy: "Mona Adel", postedById: "u1" }, me("Broker"))).toBe(true);
    expect(canDeleteAnnouncement({ postedBy: "Mona Adel", postedById: "u2" }, me("Broker"))).toBe(false);
    expect(canDeleteAnnouncement({ postedBy: "mona adel" }, me("Broker"))).toBe(true);
    expect(canDeleteAnnouncement({ postedBy: "Admin" }, me("Broker"))).toBe(false);
  });
});
