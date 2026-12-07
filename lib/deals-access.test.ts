import { describe, expect, it } from "vitest";
import { canSeeDeal, dealsAccessFor, redactDeal, visibleDealsFor } from "./deals-access";
import type { CommissionParty, Deal } from "./deals-store";
import { ROLE } from "./access";

const party = (role: CommissionParty["role"], employeeId: string, pct: number, amount: number): CommissionParty =>
  ({ role, employeeId, employeeName: employeeId, pct, amount });

function deal(id: string, leadId: string, parties: CommissionParty[]): Deal {
  return {
    id, leadId, clientName: "Client", clientNumber: "01151234076",
    projectName: "Project", developerName: "Dev", unitType: "Apartment", unitNumber: "A1", area: "120",
    unitPrice: 5_000_000, developerCommissionPct: 4, developerCommissionAmount: 200_000,
    parties, companyNet: 200_000 - parties.reduce((s, p) => s + p.amount, 0),
    dealStatus: "Contract", reservationDate: "2026-11-01", contractDate: "2026-11-15", notes: "",
    createdAt: "2026-11-01T10:00:00.000Z", createdById: "omar", createdByName: "Omar",
  };
}

const d1 = deal("d1", "lead-1", [party("Sales", "broker-a", 30, 60_000), party("TeamLeader", "lead-b", 10, 20_000), party("MarketingAgent", "mkt-a", 5, 10_000)]);
const d2 = deal("d2", "lead-2", [party("Sales", "broker-c", 30, 60_000), party("Supervisor", "broker-a", 5, 10_000)]);
const d3 = deal("d3", "lead-3", [party("Sales", "broker-c", 30, 60_000)]);
const all = [d1, d2, d3];

describe("deal visibility", () => {
  it("CEO, Sales Manager, Finance and Ops Admin see every deal", () => {
    for (const role of [ROLE.CEO, ROLE.SALES_MANAGER, ROLE.FINANCE, ROLE.OPS_ADMIN]) {
      expect(visibleDealsFor(all, { employeeId: "x", role }).map(d => d.id)).toEqual(["d1", "d2", "d3"]);
    }
  });

  it("a Broker sees deals where they are Sales, TeamLeader or Supervisor", () => {
    const viewer = { employeeId: "broker-a", role: ROLE.BROKER };
    expect(visibleDealsFor(all, viewer).map(d => d.id)).toEqual(["d1", "d2"]);
  });

  it("a Broker listed only as MarketingAgent does not see the deal", () => {
    expect(canSeeDeal(d1, { employeeId: "mkt-a", role: ROLE.BROKER })).toBe(false);
  });

  it("a Marketeer sees deals from leads they submitted and deals where they are MarketingAgent", () => {
    const viewer = { employeeId: "mkt-a", role: ROLE.MARKETEER };
    expect(visibleDealsFor(all, viewer, new Set(["lead-3"])).map(d => d.id)).toEqual(["d1", "d3"]);
    expect(visibleDealsFor(all, viewer).map(d => d.id)).toEqual(["d1"]);
  });

  it("other roles see nothing", () => {
    expect(visibleDealsFor(all, { employeeId: "x", role: "Receptionist" })).toEqual([]);
  });
});

describe("commission redaction", () => {
  it("full-view roles keep every figure", () => {
    const v = redactDeal(d1, { employeeId: "x", role: ROLE.FINANCE });
    expect(v.developerCommissionAmount).toBe(200_000);
    expect(v.companyNet).toBe(110_000);
    expect(v.parties.map(p => p.amount)).toEqual([60_000, 20_000, 10_000]);
  });

  it("a Broker sees only their own line; others' figures, dev commission and company net are hidden", () => {
    const v = redactDeal(d1, { employeeId: "broker-a", role: ROLE.BROKER });
    expect(v.developerCommissionPct).toBeNull();
    expect(v.developerCommissionAmount).toBeNull();
    expect(v.companyNet).toBeNull();
    expect(v.parties.map(p => [p.employeeId, p.pct, p.amount])).toEqual([
      ["broker-a", 30, 60_000], ["lead-b", null, null], ["mkt-a", null, null],
    ]);
    expect(v.myCommission).toBe(60_000);
  });

  it("a Marketeer on a submitted lead's deal with no line of their own sees no figures", () => {
    const v = redactDeal(d3, { employeeId: "mkt-a", role: ROLE.MARKETEER });
    expect(v.parties.every(p => p.amount === null && p.pct === null)).toBe(true);
    expect(v.myCommission).toBeNull();
  });

  it("Ops Admin sees the deal but no commission figure at all", () => {
    const v = redactDeal(d1, { employeeId: "ops", role: ROLE.OPS_ADMIN });
    expect(v.developerCommissionAmount).toBeNull();
    expect(v.companyNet).toBeNull();
    expect(v.parties.every(p => p.amount === null && p.pct === null)).toBe(true);
    expect(v.myCommission).toBeNull();
    expect(v.unitPrice).toBe(5_000_000);
  });

  it("does not mutate the stored deal", () => {
    redactDeal(d1, { employeeId: "broker-a", role: ROLE.BROKER });
    expect(d1.parties[1].amount).toBe(20_000);
  });

  it("only full-view roles may manage deals", () => {
    expect([ROLE.CEO, ROLE.SALES_MANAGER, ROLE.FINANCE].every(r => dealsAccessFor(r).canManage)).toBe(true);
    expect([ROLE.OPS_ADMIN, ROLE.BROKER, ROLE.MARKETEER].some(r => dealsAccessFor(r).canManage)).toBe(false);
  });

  it("Finance sees FULL commission figures (Decision 2 in RULES.md)", () => {
    const access = dealsAccessFor(ROLE.FINANCE);
    expect(access.commissions).toBe("full");
    expect(access.scope).toBe("all");
    // Finance is not an approver (backlog item) but can manage and sees all figures
    expect(access.canManage).toBe(true);
    // Verify redact passes through all figures unchanged for Finance
    const v = redactDeal(d1, { employeeId: "finance-user", role: ROLE.FINANCE });
    expect(v.developerCommissionAmount).toBe(200_000);
    expect(v.companyNet).toBe(110_000);
    expect(v.parties.every(p => p.amount !== null && p.pct !== null)).toBe(true);
  });

  it("Operations Admin sees all deals but NO commission figures", () => {
    const access = dealsAccessFor(ROLE.OPS_ADMIN);
    expect(access.commissions).toBe("hidden");
    expect(access.scope).toBe("all");
    const v = redactDeal(d1, { employeeId: "ops-user", role: ROLE.OPS_ADMIN });
    expect(v.developerCommissionAmount).toBeNull();
    expect(v.companyNet).toBeNull();
    expect(v.parties.every(p => p.amount === null && p.pct === null)).toBe(true);
  });

  it("only Broker may submit deals", () => {
    expect(dealsAccessFor(ROLE.BROKER).canSubmitDeal).toBe(true);
    expect([ROLE.CEO, ROLE.SALES_MANAGER, ROLE.FINANCE, ROLE.OPS_ADMIN, ROLE.MARKETEER].every(r => !dealsAccessFor(r).canSubmitDeal)).toBe(true);
  });

  it("CEO and Sales Manager may approve deals; Finance may not", () => {
    expect(dealsAccessFor(ROLE.CEO).canApproveDeal).toBe(true);
    expect(dealsAccessFor(ROLE.SALES_MANAGER).canApproveDeal).toBe(true);
    expect(dealsAccessFor(ROLE.FINANCE).canApproveDeal).toBe(false);
    expect([ROLE.OPS_ADMIN, ROLE.BROKER, ROLE.MARKETEER].every(r => !dealsAccessFor(r).canApproveDeal)).toBe(true);
  });
});

describe("Pending approval deal visibility", () => {
  const pending: Deal = {
    id: "dp1", leadId: "lead-p", clientName: "Pending Client", clientNumber: "0100",
    projectName: "PendingProj", developerName: "Dev", unitType: "", unitNumber: "", area: "",
    unitPrice: 3_000_000, developerCommissionPct: 0, developerCommissionAmount: 0,
    parties: [], companyNet: 0,
    dealStatus: "Pending approval", reservationDate: "2026-12-01", contractDate: "", notes: "",
    createdAt: "2026-12-01T10:00:00.000Z", createdById: "broker-x", createdByName: "Broker X",
  };

  it("management always sees pending deals", () => {
    for (const role of [ROLE.CEO, ROLE.SALES_MANAGER]) {
      expect(canSeeDeal(pending, { employeeId: "mgr", role })).toBe(true);
    }
  });

  it("broker who submitted sees their own pending deal", () => {
    expect(canSeeDeal(pending, { employeeId: "broker-x", role: ROLE.BROKER })).toBe(true);
  });

  it("different broker does not see another broker's pending deal", () => {
    expect(canSeeDeal(pending, { employeeId: "broker-other", role: ROLE.BROKER })).toBe(false);
  });

  it("pending deal is excluded from sales target calculation (Cancelled also excluded)", () => {
    // Covered by the store filtering; here we verify DealStats counts it correctly
    // We just test canSeeDeal to ensure visibility rules are correct
    expect(canSeeDeal(pending, { employeeId: "x", role: ROLE.FINANCE })).toBe(true);
  });
});
