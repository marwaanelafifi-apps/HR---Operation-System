import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "./crm-task-config";
import { clampTarget, configChanges, customTaskSchedule, fieldTypeLabel, formatBytes, isConfigDirty, resetSummary } from "./crm-task-rules";

describe("crm task rules", () => {
  it("clamps targets to the limits the page always used", () => {
    expect(clampTarget("requestsTarget", 0)).toBe(1);
    expect(clampTarget("requestsTarget", 25)).toBe(20);
    expect(clampTarget("knowledgeTarget", 1)).toBe(2); // Projects in Market minimum is 2
    expect(clampTarget("meetingsTarget", 11)).toBe(10);
    expect(clampTarget("adsLinkCount", 6)).toBe(5);
  });

  it("summarises a custom task's schedule", () => {
    expect(customTaskSchedule({ recurrence: "daily", startDate: "2026-12-05", dueTime: "14:00" })).toBe("Every day · from 5 Dec 2026 · due 2:00 PM");
    expect(customTaskSchedule({ recurrence: "once", startDate: "", dueTime: "" })).toBe("One time");
  });

  it("formats sizes and field types", () => {
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(2048)).toBe("2 KB");
    expect(formatBytes(3 * 1024 * 1024)).toBe("3.0 MB");
    expect(fieldTypeLabel({ fieldType: "dropdown" })).toBe("Choice");
    expect(fieldTypeLabel({})).toBe("Short text");
  });

  it("detects unsaved changes", () => {
    const edited = { ...DEFAULT_CONFIG, requestsTarget: 5 };
    expect(isConfigDirty(DEFAULT_CONFIG, { ...DEFAULT_CONFIG })).toBe(false);
    expect(isConfigDirty(DEFAULT_CONFIG, edited)).toBe(true);
  });

  it("names what a reset discards", () => {
    const withTasks = { ...DEFAULT_CONFIG, customTasks: ["a", "b", "c"].map((id) => ({ id })) } as unknown as typeof DEFAULT_CONFIG;
    expect(resetSummary(withTasks)).toContain("delete 3 custom tasks");
    expect(resetSummary(DEFAULT_CONFIG)).not.toContain("delete");
  });

  it("summarises what changed for the audit trail", () => {
    const after = { ...DEFAULT_CONFIG, requestsTarget: DEFAULT_CONFIG.requestsTarget + 1, calls: { ...DEFAULT_CONFIG.calls, enabled: !DEFAULT_CONFIG.calls.enabled } };
    expect(configChanges(DEFAULT_CONFIG, after)).toBe(`Client requests ${DEFAULT_CONFIG.requestsTarget} → ${DEFAULT_CONFIG.requestsTarget + 1} · Calls ${after.calls.enabled ? "on" : "off"}`);
    expect(configChanges(DEFAULT_CONFIG, DEFAULT_CONFIG)).toBe("no visible change");
  });
});
