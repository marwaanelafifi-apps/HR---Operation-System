import { describe, it, expect } from "vitest";

/**
 * Tests for the urgent-lead assignment visibility rule.
 * The actual implementation lives in leads-workspace.tsx openDetail():
 *   Only the assigned broker opening the lead sets assignmentViewed.
 *   Managers, Ops Admin, and other brokers must not clear the flag.
 */

interface UrgentLead {
  assignedToId: string | undefined;
  assignmentUrgent: boolean;
  assignmentViewed: boolean | undefined;
}

function shouldSetViewed(lead: UrgentLead, viewerId: string): boolean {
  return !!(lead.assignmentUrgent && !lead.assignmentViewed && lead.assignedToId === viewerId);
}

describe("urgent lead assignmentViewed", () => {
  const urgentLead: UrgentLead = {
    assignedToId: "broker-1",
    assignmentUrgent: true,
    assignmentViewed: undefined,
  };

  it("assigned broker opening the lead sets assignmentViewed", () => {
    expect(shouldSetViewed(urgentLead, "broker-1")).toBe(true);
  });

  it("manager opening the lead does NOT set assignmentViewed", () => {
    expect(shouldSetViewed(urgentLead, "manager-1")).toBe(false);
  });

  it("different broker opening the lead does NOT set assignmentViewed", () => {
    expect(shouldSetViewed(urgentLead, "broker-2")).toBe(false);
  });

  it("already-viewed lead is not set again", () => {
    const viewed = { ...urgentLead, assignmentViewed: true as boolean | undefined };
    expect(shouldSetViewed(viewed, "broker-1")).toBe(false);
  });

  it("non-urgent lead is not affected", () => {
    const normal = { ...urgentLead, assignmentUrgent: false };
    expect(shouldSetViewed(normal, "broker-1")).toBe(false);
  });

  it("unassigned urgent lead (no assignedToId) is not affected", () => {
    const unassigned = { ...urgentLead, assignedToId: undefined };
    expect(shouldSetViewed(unassigned, "broker-1")).toBe(false);
  });
});
