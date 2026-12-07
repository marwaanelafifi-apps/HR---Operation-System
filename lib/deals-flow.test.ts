/**
 * Full submit → return → resubmit → approve flow tests.
 * Tests that need localStorage use an in-memory mock store.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadDeals, addDeal, submitDealFromLead, approveDeal, returnDeal, resubmitDeal,
  getDealByLeadId, isBrokerEditable, dealStats, salesProgressForPeriod,
  computeCommissionAmount, computePartyAmount, computeCompanyNet,
  type CommissionParty, type Deal,
} from "./deals-store";
import { canSeeDeal, dealsAccessFor, redactDeal, visibleDealsFor } from "./deals-access";
import { ROLE } from "./access";

// ── Helpers ───────────────────────────────────────────────────────────────────

const LEAD_ID = "lead-flow-1";
const BROKER_ID = "broker-flow";
const MGR_ID = "mgr-flow";

function party(role: CommissionParty["role"], id: string, pct: number, devCommission: number): CommissionParty {
  return { role, employeeId: id, employeeName: id, pct, amount: computePartyAmount(devCommission, pct) };
}

function makePending(): Deal {
  return {
    id: "d-pending", leadId: LEAD_ID,
    clientName: "Ahmed Test", clientNumber: "0100000001",
    projectName: "Palm Hills", developerName: "PHD",
    unitType: "Apartment", unitNumber: "B4-201", area: "140",
    unitPrice: 5_000_000, developerCommissionPct: 0, developerCommissionAmount: 0,
    parties: [], companyNet: 0,
    dealStatus: "Pending approval", reservationDate: "2026-12-01", contractDate: "", notes: "",
    createdAt: "2026-12-01T09:00:00Z", createdById: BROKER_ID, createdByName: "Broker Flow",
  };
}

// ── In-memory localStorage mock ───────────────────────────────────────────────

function makeLocalStorageMock() {
  let store: Record<string, string> = {};
  return {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => { store[key] = value; },
    removeItem: (key: string) => { delete store[key]; },
    clear: () => { store = {}; },
  };
}

const lsMock = makeLocalStorageMock();
vi.stubGlobal("localStorage", lsMock);
// Also stub window for the event dispatcher in saveDeals
vi.stubGlobal("window", { ...global, localStorage: lsMock, dispatchEvent: () => undefined, addEventListener: () => undefined, removeEventListener: () => undefined });

beforeEach(() => {
  lsMock.clear();
});

// ── submit → return → resubmit → approve ─────────────────────────────────────

describe("full deal lifecycle flow", () => {
  it("broker submits: deal lands in Pending approval, no commission", () => {
    const deal = submitDealFromLead({
      leadId: LEAD_ID, clientName: "Client", clientNumber: "010",
      projectName: "Proj", developerName: "Dev",
      unitType: "Villa", unitNumber: "V1", area: "200", unitPrice: 8_000_000,
      reservationDate: "2026-12-01", notes: "",
      createdById: BROKER_ID, createdByName: "Broker",
    });
    expect(deal.dealStatus).toBe("Pending approval");
    expect(deal.parties).toHaveLength(0);
    expect(deal.developerCommissionPct).toBe(0);
    expect(deal.developerCommissionAmount).toBe(0);
    expect(deal.companyNet).toBe(0);
  });

  it("manager returns: returnNote set, status stays Pending approval", () => {
    const submitted = submitDealFromLead({
      leadId: LEAD_ID, clientName: "C", clientNumber: "0",
      projectName: "P", developerName: "D",
      unitType: "", unitNumber: "", area: "", unitPrice: 1_000_000,
      reservationDate: "2026-12-01", notes: "",
      createdById: BROKER_ID, createdByName: "B",
    });
    returnDeal(submitted.id, "Wrong unit number", MGR_ID, "Manager");
    const updated = loadDeals().find(d => d.id === submitted.id)!;
    expect(updated.returnNote).toBe("Wrong unit number");
    expect(updated.returnedById).toBe(MGR_ID);
    expect(updated.dealStatus).toBe("Pending approval");
  });

  it("isBrokerEditable: true only when Pending + has returnNote", () => {
    const noNote: Deal = { ...makePending(), returnNote: undefined };
    const withNote: Deal = { ...makePending(), returnNote: "Fix this" };
    const approved: Deal = { ...makePending(), dealStatus: "Reservation", returnNote: "old" };
    expect(isBrokerEditable(noNote)).toBe(false);
    expect(isBrokerEditable(withNote)).toBe(true);
    expect(isBrokerEditable(approved)).toBe(false);
  });

  it("broker resubmits: return note moves to history, deal resets to Pending approval", () => {
    const submitted = submitDealFromLead({
      leadId: LEAD_ID, clientName: "C", clientNumber: "0",
      projectName: "Proj A", developerName: "DevA",
      unitType: "", unitNumber: "101", area: "", unitPrice: 2_000_000,
      reservationDate: "2026-12-01", notes: "",
      createdById: BROKER_ID, createdByName: "B",
    });
    returnDeal(submitted.id, "Unit number is wrong", MGR_ID, "Manager");
    resubmitDeal(submitted.id, {
      projectName: "Proj A", developerName: "DevA",
      unitType: "", unitNumber: "102", area: "", unitPrice: 2_000_000,
      reservationDate: "2026-12-01", notes: "Corrected unit",
    });
    const result = loadDeals().find(d => d.id === submitted.id)!;
    expect(result.dealStatus).toBe("Pending approval");
    expect(result.unitNumber).toBe("102");
    expect(result.notes).toBe("Corrected unit");
    expect(result.returnNote).toBeUndefined();
    expect(result.returnHistory).toHaveLength(1);
    expect(result.returnHistory![0].note).toBe("Unit number is wrong");
  });

  it("manager approves: status becomes Reservation, commission split stored", () => {
    const submitted = submitDealFromLead({
      leadId: LEAD_ID, clientName: "C", clientNumber: "0",
      projectName: "P", developerName: "D",
      unitType: "", unitNumber: "", area: "", unitPrice: 5_000_000,
      reservationDate: "2026-12-01", notes: "",
      createdById: BROKER_ID, createdByName: "B",
    });
    const devCommission = computeCommissionAmount(5_000_000, 4); // 200_000
    const salesAmt = computePartyAmount(devCommission, 30); // 60_000
    approveDeal(submitted.id, {
      developerCommissionPct: 4,
      developerCommissionAmount: devCommission,
      parties: [party("Sales", BROKER_ID, 30, devCommission)],
      companyNet: computeCompanyNet(devCommission, [party("Sales", BROKER_ID, 30, devCommission)]),
      reservationDate: "2026-12-01",
    });
    const result = loadDeals().find(d => d.id === submitted.id)!;
    expect(result.dealStatus).toBe("Reservation");
    expect(result.developerCommissionPct).toBe(4);
    expect(result.developerCommissionAmount).toBe(devCommission);
    expect(result.parties).toHaveLength(1);
    expect(result.parties[0].role).toBe("Sales");
    expect(result.parties[0].amount).toBe(salesAmt);
    expect(result.companyNet).toBe(devCommission - salesAmt);
    expect(result.returnNote).toBeUndefined();
  });

  it("return history preserved across multiple return/resubmit cycles", () => {
    const sub = submitDealFromLead({
      leadId: LEAD_ID, clientName: "C", clientNumber: "0",
      projectName: "P", developerName: "D", unitType: "", unitNumber: "",
      area: "", unitPrice: 1_000_000, reservationDate: "2026-12-01", notes: "",
      createdById: BROKER_ID, createdByName: "B",
    });
    returnDeal(sub.id, "Note 1", MGR_ID, "Mgr");
    resubmitDeal(sub.id, { projectName: "P", developerName: "D", unitType: "", unitNumber: "1", area: "", unitPrice: 1_000_000, reservationDate: "2026-12-01", notes: "" });
    returnDeal(sub.id, "Note 2", MGR_ID, "Mgr");
    resubmitDeal(sub.id, { projectName: "P", developerName: "D", unitType: "", unitNumber: "2", area: "", unitPrice: 1_000_000, reservationDate: "2026-12-01", notes: "" });
    const result = loadDeals().find(d => d.id === sub.id)!;
    expect(result.returnHistory).toHaveLength(2);
    expect(result.returnHistory!.map(h => h.note)).toEqual(["Note 1", "Note 2"]);
    expect(result.returnNote).toBeUndefined();
  });
});

// ── No duplicate deal per lead ────────────────────────────────────────────────

describe("no duplicate deal per lead", () => {
  it("getDealByLeadId finds the existing deal", () => {
    submitDealFromLead({
      leadId: LEAD_ID, clientName: "C", clientNumber: "0",
      projectName: "P", developerName: "D",
      unitType: "", unitNumber: "", area: "", unitPrice: 1_000_000,
      reservationDate: "2026-12-01", notes: "",
      createdById: BROKER_ID, createdByName: "B",
    });
    expect(getDealByLeadId(LEAD_ID)).toBeDefined();
    expect(getDealByLeadId("other-lead")).toBeUndefined();
  });

  it("two different leads can each have their own deal", () => {
    submitDealFromLead({
      leadId: "lead-a", clientName: "A", clientNumber: "1",
      projectName: "P1", developerName: "D1",
      unitType: "", unitNumber: "", area: "", unitPrice: 1_000_000,
      reservationDate: "2026-12-01", notes: "",
      createdById: BROKER_ID, createdByName: "B",
    });
    submitDealFromLead({
      leadId: "lead-b", clientName: "B", clientNumber: "2",
      projectName: "P2", developerName: "D2",
      unitType: "", unitNumber: "", area: "", unitPrice: 2_000_000,
      reservationDate: "2026-12-01", notes: "",
      createdById: BROKER_ID, createdByName: "B",
    });
    expect(getDealByLeadId("lead-a")?.projectName).toBe("P1");
    expect(getDealByLeadId("lead-b")?.projectName).toBe("P2");
    expect(loadDeals()).toHaveLength(2);
  });
});

// ── Visibility: pending/returned deals per role ───────────────────────────────

describe("pending and returned deal visibility", () => {
  const pending = makePending();
  const returned: Deal = { ...makePending(), id: "d-ret", returnNote: "Fix this" };

  it("CEO / Sales Manager / Finance / Ops Admin see pending and returned deals", () => {
    for (const role of [ROLE.CEO, ROLE.SALES_MANAGER, ROLE.FINANCE, ROLE.OPS_ADMIN]) {
      expect(canSeeDeal(pending, { employeeId: "x", role })).toBe(true);
      expect(canSeeDeal(returned, { employeeId: "x", role })).toBe(true);
    }
  });

  it("submitting broker sees their own pending and returned deals", () => {
    expect(canSeeDeal(pending, { employeeId: BROKER_ID, role: ROLE.BROKER })).toBe(true);
    expect(canSeeDeal(returned, { employeeId: BROKER_ID, role: ROLE.BROKER })).toBe(true);
  });

  it("other broker cannot see another broker's pending or returned deal", () => {
    const other = { employeeId: "other-broker", role: ROLE.BROKER };
    expect(canSeeDeal(pending, other)).toBe(false);
    expect(canSeeDeal(returned, other)).toBe(false);
  });

  it("Marketeer cannot see a pending deal they did not submit", () => {
    expect(canSeeDeal(pending, { employeeId: "mkt", role: ROLE.MARKETEER })).toBe(false);
  });
});

// ── Broker never sees commission figures on a pending deal ────────────────────

describe("commission redaction: broker on pending deal", () => {
  it("broker who submitted sees no commission figures (deal has none yet)", () => {
    const v = redactDeal(makePending(), { employeeId: BROKER_ID, role: ROLE.BROKER });
    expect(v.developerCommissionPct).toBeNull();
    expect(v.developerCommissionAmount).toBeNull();
    expect(v.companyNet).toBeNull();
    expect(v.parties).toHaveLength(0);
    expect(v.myCommission).toBeNull();
  });

  it("after approval broker sees only their own commission line", () => {
    const devCommission = computeCommissionAmount(5_000_000, 4);
    const approved: Deal = {
      ...makePending(),
      id: "d-approved",
      dealStatus: "Reservation",
      developerCommissionPct: 4,
      developerCommissionAmount: devCommission,
      parties: [
        party("Sales", BROKER_ID, 30, devCommission),
        party("TeamLeader", "leader-1", 10, devCommission),
      ],
      companyNet: computeCompanyNet(devCommission, [
        party("Sales", BROKER_ID, 30, devCommission),
        party("TeamLeader", "leader-1", 10, devCommission),
      ]),
    };
    const v = redactDeal(approved, { employeeId: BROKER_ID, role: ROLE.BROKER });
    expect(v.developerCommissionPct).toBeNull();
    expect(v.developerCommissionAmount).toBeNull();
    expect(v.companyNet).toBeNull();
    // Broker's own Sales line
    const salesLine = v.parties.find(p => p.employeeId === BROKER_ID)!;
    expect(salesLine.pct).toBe(30);
    expect(salesLine.amount).toBe(computePartyAmount(devCommission, 30));
    // TeamLeader line is hidden
    const leaderLine = v.parties.find(p => p.employeeId === "leader-1")!;
    expect(leaderLine.pct).toBeNull();
    expect(leaderLine.amount).toBeNull();
    expect(v.myCommission).toBe(computePartyAmount(devCommission, 30));
  });
});

// ── Sales target calculations ignore Pending approval ────────────────────────

describe("sales targets exclude Pending approval deals", () => {
  it("pending deal does not count toward any salesperson's target", () => {
    localStorage.clear();
    const pending: Deal = {
      ...makePending(),
      parties: [party("Sales", "broker-t", 30, 0)],
      unitPrice: 5_000_000,
    };
    const people = [{ id: "broker-t", name: "Broker T" }];
    const progress = salesProgressForPeriod([pending], "Q4", 2026, undefined, people);
    expect(progress[0].value).toBe(0);
  });

  it("approved Reservation deal counts toward the salesperson's target", () => {
    const devCommission = computeCommissionAmount(5_000_000, 4);
    const approved: Deal = {
      ...makePending(),
      dealStatus: "Reservation",
      developerCommissionPct: 4,
      developerCommissionAmount: devCommission,
      parties: [party("Sales", "broker-t", 30, devCommission)],
      companyNet: computeCompanyNet(devCommission, [party("Sales", "broker-t", 30, devCommission)]),
      reservationDate: "2026-12-01",
    };
    const people = [{ id: "broker-t", name: "Broker T" }];
    const progress = salesProgressForPeriod([approved], "Q4", 2026, undefined, people);
    expect(progress[0].value).toBe(5_000_000);
  });

  it("dealStats counts Pending approval separately and excludes it from revenue", () => {
    const stats = dealStats([makePending()]);
    expect(stats.byStatus["Pending approval"]).toBe(1);
    expect(stats.totalRevenue).toBe(0);
    expect(stats.totalCompanyNet).toBe(0);
  });
});

// ── Commission math helpers ───────────────────────────────────────────────────

describe("commission math", () => {
  it("developer commission = unitPrice × pct / 100 (rounded)", () => {
    expect(computeCommissionAmount(5_000_000, 4)).toBe(200_000);
    expect(computeCommissionAmount(3_750_000, 3.5)).toBe(131_250);
  });

  it("party amount = devCommission × partyPct / 100 (rounded)", () => {
    expect(computePartyAmount(200_000, 30)).toBe(60_000);
    expect(computePartyAmount(200_000, 10)).toBe(20_000);
  });

  it("companyNet = devCommission − sum(party amounts)", () => {
    const parties = [
      party("Sales", "a", 30, 200_000),
      party("TeamLeader", "b", 10, 200_000),
    ];
    expect(computeCompanyNet(200_000, parties)).toBe(200_000 - 60_000 - 20_000);
  });

  it("total allocated 100% leaves company net = 0", () => {
    const parties = [party("Sales", "a", 100, 200_000)];
    expect(computeCompanyNet(200_000, parties)).toBe(0);
  });
});
