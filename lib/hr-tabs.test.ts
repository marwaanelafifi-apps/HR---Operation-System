import { describe, expect, it } from "vitest";
import { HR_TABS, hrTabHref, hrTabQuery, parseHRTab } from "./hr-tabs";

describe("HR tabs", () => {
  it("lists six tabs in the agreed order", () => {
    expect(HR_TABS.map(t => t.key)).toEqual(["employees", "recruitment", "approvals", "office-schedule", "holidays", "announcements"]);
  });
  it("builds tab links (holiday notification, attendance office links)", () => {
    expect(hrTabHref("holidays")).toBe("/hr?tab=holidays");
    expect(hrTabHref("office-schedule")).toBe("/hr?tab=office-schedule");
  });
  it("parses ?tab= and falls back to Employees", () => {
    expect(parseHRTab("approvals")).toBe("approvals");
    expect(parseHRTab("bogus")).toBe("employees");
    expect(parseHRTab(null)).toBe("employees");
  });
  it("drops the open application when leaving Recruitment", () => {
    expect(hrTabQuery("tab=recruitment&application=a1", "recruitment")).toBe("tab=recruitment&application=a1");
    expect(hrTabQuery("tab=recruitment&application=a1", "holidays")).toBe("tab=holidays");
  });
});
