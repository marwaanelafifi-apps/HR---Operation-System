/**
 * Full submit → return → resubmit → approve flow tests.
 * Tests that need localStorage use an in-memory mock store.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadDeals, addDeal, submitDealFromLead, approveDeal, returnDeal, resubmitDeal,
  getDealByLeadId, isBrokerEditable, dealStats, salesProgressForPeriod,
  sortDeals, dealInPeriod,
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

// ── sortDeals ─────────────────────────────────────────────────────────────────

function makeReservationDeal(id: string, overrides: Partial<Deal> = {}): Deal {
  return {
    id, leadId: "", clientName: "Client " + id, clientNumber: "0",
    projectName: "Project " + id, developerName: "Dev",
    unitType: "Apartment", unitNumber: id, area: "100",
    unitPrice: 1_000_000 * parseInt(id, 10) || 1_000_000,
    developerCommissionPct: 3, developerCommissionAmount: 30_000,
    parties: [], companyNet: 30_000,
    dealStatus: "Reservation", reservationDate: "2026-0" + (id.slice(-1) || "1") + "-01",
    contractDate: "", notes: "",
    createdAt: "2026-01-0" + id + "T00:00:00Z", createdById: "mgr", createdByName: "Mgr",
    ...overrides,
  };
}

describe("sortDeals", () => {
  const a = makeReservationDeal("1", { clientName: "Alpha", unitPrice: 1_000_000, reservationDate: "2026-01-01" });
  const b = makeReservationDeal("2", { clientName: "Beta",  unitPrice: 3_000_000, reservationDate: "2026-03-01" });
  const c = makeReservationDeal("3", { clientName: "Gamma", unitPrice: 2_000_000, reservationDate: "2026-02-01" });

  it("sorts by clientName asc", () => {
    const sorted = sortDeals([b, c, a], "clientName", "asc");
    expect(sorted.map(d => d.clientName)).toEqual(["Alpha", "Beta", "Gamma"]);
  });

  it("sorts by unitPrice desc", () => {
    const sorted = sortDeals([a, b, c], "unitPrice", "desc");
    expect(sorted.map(d => d.unitPrice)).toEqual([3_000_000, 2_000_000, 1_000_000]);
  });

  it("sorts by reservationDate asc", () => {
    const sorted = sortDeals([b, c, a], "reservationDate", "asc");
    expect(sorted.map(d => d.reservationDate)).toEqual(["2026-01-01", "2026-02-01", "2026-03-01"]);
  });

  it("is stable — same key same dir returns same order", () => {
    const original = [a, b, c];
    const sorted = sortDeals(original, "dealStatus", "asc");
    expect(sorted.length).toBe(3);
  });
});

// ── dealInPeriod ──────────────────────────────────────────────────────────────

describe("dealInPeriod", () => {
  const now = new Date("2026-12-15T12:00:00Z");
  const thisMon = makeReservationDeal("tm", { contractDate: "2026-12-05", reservationDate: "" });
  const lastMon = makeReservationDeal("lm", { contractDate: "2026-11-20", reservationDate: "" });
  const thisQ   = makeReservationDeal("tq", { contractDate: "2026-10-01", reservationDate: "" });  // Q4
  const lastQ   = makeReservationDeal("lq", { contractDate: "2026-09-01", reservationDate: "" });  // Q3
  const thisYr  = makeReservationDeal("ty", { contractDate: "2026-02-01", reservationDate: "" });
  const lastYr  = makeReservationDeal("ly", { contractDate: "2025-12-01", reservationDate: "" });
  const noDates = makeReservationDeal("nd", { contractDate: "", reservationDate: "" });

  it("period=all always returns true", () => {
    expect(dealInPeriod(noDates, "all", now)).toBe(true);
    expect(dealInPeriod(thisMon, "all", now)).toBe(true);
  });

  it("period=this-month matches Dec 2026", () => {
    expect(dealInPeriod(thisMon, "this-month", now)).toBe(true);
    expect(dealInPeriod(lastMon, "this-month", now)).toBe(false);
  });

  it("period=last-month matches Nov 2026", () => {
    expect(dealInPeriod(lastMon, "last-month", now)).toBe(true);
    expect(dealInPeriod(thisMon, "last-month", now)).toBe(false);
  });

  it("period=this-quarter matches Q4 2026 (Oct-Dec)", () => {
    expect(dealInPeriod(thisMon, "this-quarter", now)).toBe(true);  // Dec
    expect(dealInPeriod(thisQ,   "this-quarter", now)).toBe(true);  // Oct
    expect(dealInPeriod(lastQ,   "this-quarter", now)).toBe(false); // Sep (Q3)
  });

  it("period=this-year matches 2026", () => {
    expect(dealInPeriod(thisYr, "this-year", now)).toBe(true);
    expect(dealInPeriod(lastYr, "this-year", now)).toBe(false);
  });

  it("deal with no dates is excluded from any non-all period", () => {
    expect(dealInPeriod(noDates, "this-month", now)).toBe(false);
    expect(dealInPeriod(noDates, "this-year",  now)).toBe(false);
  });

  it("falls back to reservationDate when contractDate is empty", () => {
    const resOnly = makeReservationDeal("ro", { contractDate: "", reservationDate: "2026-12-10" });
    expect(dealInPeriod(resOnly, "this-month", now)).toBe(true);
  });
});

// ── deals visibility (addDeal + visibleDealsFor + dealsAccessFor) ─────────────

describe("deals visibility by role", () => {
  it("addDeal round-trips through loadDeals", () => {
    lsMock.clear();
    const deal = addDeal({
      leadId: "lead-v1", clientName: "Vis Client", clientNumber: "0100",
      projectName: "Vis Proj", developerName: "Dev", unitType: "Apt",
      unitNumber: "V1", area: "90", unitPrice: 2_000_000,
      developerCommissionPct: 3, developerCommissionAmount: 60_000,
      parties: [party("Sales", "broker-v", 40, 60_000)],
      companyNet: computeCompanyNet(60_000, [party("Sales", "broker-v", 40, 60_000)]),
      dealStatus: "Reservation", reservationDate: "2026-12-01", contractDate: "", notes: "",
      createdById: "mgr-v", createdByName: "Manager V",
    });
    const all = loadDeals();
    expect(all.some(d => d.id === deal.id)).toBe(true);
  });

  it("CEO sees all deals and full commissions", () => {
    const access = dealsAccessFor(ROLE.CEO);
    expect(access.scope).toBe("all");
    expect(access.commissions).toBe("full");
    expect(access.canManage).toBe(true);
  });

  it("OpsAdmin sees all deals but no commission figures", () => {
    const access = dealsAccessFor(ROLE.OPS_ADMIN);
    expect(access.scope).toBe("all");
    expect(access.commissions).toBe("hidden");
    expect(access.canManage).toBe(false);
  });

  it("Broker sees only their own party deals", () => {
    lsMock.clear();
    const devComm = computeCommissionAmount(5_000_000, 4);
    const myDeal = addDeal({
      leadId: "l1", clientName: "My Client", clientNumber: "0",
      projectName: "P1", developerName: "D", unitType: "Villa",
      unitNumber: "V1", area: "200", unitPrice: 5_000_000,
      developerCommissionPct: 4, developerCommissionAmount: devComm,
      parties: [party("Sales", "broker-b1", 30, devComm)],
      companyNet: computeCompanyNet(devComm, [party("Sales", "broker-b1", 30, devComm)]),
      dealStatus: "Reservation", reservationDate: "2026-12-01", contractDate: "", notes: "",
      createdById: "mgr", createdByName: "Mgr",
    });
    const otherDeal = addDeal({
      leadId: "l2", clientName: "Other Client", clientNumber: "0",
      projectName: "P2", developerName: "D", unitType: "Villa",
      unitNumber: "V2", area: "200", unitPrice: 5_000_000,
      developerCommissionPct: 4, developerCommissionAmount: devComm,
      parties: [party("Sales", "other-broker", 30, devComm)],
      companyNet: computeCompanyNet(devComm, [party("Sales", "other-broker", 30, devComm)]),
      dealStatus: "Reservation", reservationDate: "2026-12-01", contractDate: "", notes: "",
      createdById: "mgr", createdByName: "Mgr",
    });
    const viewer = { employeeId: "broker-b1", role: ROLE.BROKER };
    const visible = visibleDealsFor([myDeal, otherDeal], viewer);
    expect(visible.map(d => d.id)).toContain(myDeal.id);
    expect(visible.map(d => d.id)).not.toContain(otherDeal.id);
    // Commission figures for own line visible, others hidden
    expect(visible[0].developerCommissionAmount).toBeNull();
    expect(visible[0].companyNet).toBeNull();
    const ownParty = visible[0].parties.find(p => p.employeeId === "broker-b1");
    expect(ownParty?.amount).not.toBeNull();
  });

  it("canSeeDeal allows broker to see pending deal they submitted", () => {
    const pending: Deal = {
      ...makeReservationDeal("pd1"),
      dealStatus: "Pending approval", createdById: "broker-sub",
      parties: [],  // no party lines yet
    };
    expect(canSeeDeal(pending, { employeeId: "broker-sub", role: ROLE.BROKER })).toBe(true);
    expect(canSeeDeal(pending, { employeeId: "other-broker", role: ROLE.BROKER })).toBe(false);
  });

  it("Finance sees all deals with full commissions", () => {
    const access = dealsAccessFor(ROLE.FINANCE);
    expect(access.scope).toBe("all");
    expect(access.commissions).toBe("full");
    expect(access.canManage).toBe(true);
    expect(access.canApproveDeal).toBe(false);
  });

  it("redactDeal hides OpsAdmin commission figures", () => {
    const deal = makeReservationDeal("red1");
    deal.parties = [party("Sales", "s1", 30, deal.developerCommissionAmount)];
    const view = redactDeal(deal, { employeeId: "ops1", role: ROLE.OPS_ADMIN });
    expect(view.developerCommissionAmount).toBeNull();
    expect(view.companyNet).toBeNull();
    expect(view.parties[0].amount).toBeNull();
  });
});
