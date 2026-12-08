import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { VisitRequest } from "@/lib/requests-store";
import { canStart, needsClosure, parseDateTime } from "./meetings";

function visit(patch: Partial<VisitRequest> = {}): VisitRequest {
  return {
    id: "omr-1", employeeName: "A", employeeRole: "Broker", clientName: "C", clientNumber: "0100",
    date: "2026-12-08", time: "11:30", zone: "New Capital", projectName: "P", meetingLocation: "",
    notes: "", status: "approved", submittedAt: "", ...patch,
  };
}

describe("meeting rules", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 8, 10, 45)); });
  afterEach(() => { vi.useRealTimers(); });

  it("parses a local date and time", () => {
    expect(parseDateTime("2026-12-08", "11:30").getHours()).toBe(11);
    expect(parseDateTime("2026-12-08", "").getHours()).toBe(0);
  });

  it("needs closure: approved, today or earlier, not closed", () => {
    expect(needsClosure(visit())).toBe(true);
    expect(needsClosure(visit({ date: "2026-12-01" }))).toBe(true);
    expect(needsClosure(visit({ date: "2026-12-09" }))).toBe(false);
    expect(needsClosure(visit({ closed: true }))).toBe(false);
    expect(needsClosure(visit({ status: "pending" }))).toBe(false);
  });

  it("can start from one hour before the scheduled time, today only", () => {
    expect(canStart(visit())).toBe(true);                       // 45 min before
    expect(canStart(visit({ time: "11:46" }))).toBe(false);     // 61 min before
    expect(canStart(visit({ date: "2026-12-09" }))).toBe(false);
    expect(canStart(visit({ startedAt: "2026-12-08T08:00:00Z" }))).toBe(false);
    expect(canStart(visit({ status: "pending" }))).toBe(false);
    expect(canStart(visit({ closed: true }))).toBe(false);
  });
});
