import { describe, expect, it } from "vitest";
import type { AuditEntry } from "./audit-log";
import { auditCsv, auditStats, auditTone } from "./audit-view";

const now = new Date("2026-12-10T12:00:00").getTime();
const e = (p: Partial<AuditEntry>): AuditEntry => ({ id: "x", at: "2026-12-10T10:00:00", category: "admin", action: "role_added", description: "d", ...p } as AuditEntry);

describe("audit view", () => {
  it("counts today, failed logins in 7 days and HR decisions", () => {
    const s = auditStats([
      e({}),
      e({ action: "login_failed", at: "2026-12-05T10:00:00" }),
      e({ action: "login_failed", at: "2026-11-01T10:00:00" }),
      e({ action: "leave_approved", at: "2026-12-01T10:00:00" }),
    ], now);
    expect(s).toEqual({ total: 4, today: 1, failedLogins7d: 1, hrDecisions: 1 });
  });

  it("gives deletions and failures a danger tone", () => {
    expect(auditTone("employee_deleted")).toBe("danger");
    expect(auditTone("role_deleted")).toBe("danger");
    expect(auditTone("leave_approved")).toBe("success");
    expect(auditTone("permissions_saved")).toBe("neutral");
  });

  it("neutralises spreadsheet formulas in the CSV", () => {
    const csv = auditCsv([e({ description: "=HYPERLINK(\"x\")", actorName: "Karim" })]);
    expect(csv).toContain("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csv.split("\r\n")[0]).toContain("Time");
  });
});
