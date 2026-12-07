// Who sees which deals, and how much of each commission split (decision 2 in docs/RULES.md).
//
//   CEO / Owner, Sales Manager, Finance  → all deals, full commissions; may create/edit/delete.
//   Operations Admin                      → all deals, every commission figure hidden.
//   Broker     → deals where they are a Sales, TeamLeader or Supervisor party; own line only.
//   Marketeer  → deals from leads they submitted + deals where they are MarketingAgent; own line only.
//   Any other role                        → no deals.
//
// Redaction happens here, before data reaches a component, so hidden figures are never rendered.
// Prototype note: the backend phase must apply the same rules server-side.

import type { CommissionParty, CommissionRole, Deal } from "./deals-store";
import { ROLE } from "./access";

export type DealsScope = "all" | "broker" | "marketeer" | "none";
export type CommissionView = "full" | "own-line" | "hidden";

export interface DealsAccess {
  scope: DealsScope;
  commissions: CommissionView;
  /** Create, edit and delete deals (only roles that see full commissions). */
  canManage: boolean;
  /** Submit a deal for manager approval (Broker only). */
  canSubmitDeal: boolean;
  /** Approve or return pending deals (management only). */
  canApproveDeal: boolean;
}

export function dealsAccessFor(role: string): DealsAccess {
  switch (role) {
    case ROLE.CEO:
    case ROLE.SALES_MANAGER:
    case ROLE.FINANCE:
      return { scope: "all", commissions: "full", canManage: true, canSubmitDeal: false, canApproveDeal: role !== ROLE.FINANCE };
    case ROLE.OPS_ADMIN:
      return { scope: "all", commissions: "hidden", canManage: false, canSubmitDeal: false, canApproveDeal: false };
    case ROLE.BROKER:
      return { scope: "broker", commissions: "own-line", canManage: false, canSubmitDeal: true, canApproveDeal: false };
    case ROLE.MARKETEER:
      return { scope: "marketeer", commissions: "own-line", canManage: false, canSubmitDeal: false, canApproveDeal: false };
    default:
      return { scope: "none", commissions: "hidden", canManage: false, canSubmitDeal: false, canApproveDeal: false };
  }
}

export interface DealViewer {
  employeeId: string;
  role: string;
}

/** A commission line as the viewer may see it: `pct`/`amount` are null when hidden. */
export type PartyView = Omit<CommissionParty, "pct" | "amount"> & { pct: number | null; amount: number | null };

/** A deal as the viewer may see it: commission figures are null when hidden. */
export type DealView = Omit<Deal, "parties" | "developerCommissionPct" | "developerCommissionAmount" | "companyNet"> & {
  parties: PartyView[];
  developerCommissionPct: number | null;
  developerCommissionAmount: number | null;
  companyNet: number | null;
  /** Sum of the viewer's own commission lines (null when the viewer has none or sees no figures). */
  myCommission: number | null;
};

const BROKER_PARTY_ROLES: ReadonlySet<CommissionRole> = new Set(["Sales", "TeamLeader", "Supervisor"]);

/** Whether `viewer` may see `deal` at all. `submittedLeadIds`: ids of leads the viewer submitted. */
export function canSeeDeal(deal: Deal, viewer: DealViewer, submittedLeadIds: ReadonlySet<string> = new Set()): boolean {
  const { scope } = dealsAccessFor(viewer.role);
  if (scope === "all") return true;
  if (scope === "broker") {
    // Broker sees deals they are a party to, plus pending deals they submitted
    return deal.parties.some(p => p.employeeId === viewer.employeeId && BROKER_PARTY_ROLES.has(p.role))
      || (deal.dealStatus === "Pending approval" && deal.createdById === viewer.employeeId);
  }
  if (scope === "marketeer") {
    return submittedLeadIds.has(deal.leadId)
      || deal.parties.some(p => p.employeeId === viewer.employeeId && p.role === "MarketingAgent");
  }
  return false;
}

/** Strips the commission figures `viewer` may not see. */
export function redactDeal(deal: Deal, viewer: DealViewer): DealView {
  const { commissions } = dealsAccessFor(viewer.role);
  const own = deal.parties.filter(p => p.employeeId === viewer.employeeId);
  const ownTotal = own.length ? own.reduce((s, p) => s + p.amount, 0) : null;

  if (commissions === "full") {
    return { ...deal, myCommission: ownTotal };
  }
  return {
    ...deal,
    developerCommissionPct: null,
    developerCommissionAmount: null,
    companyNet: null,
    parties: deal.parties.map(p => {
      const visible = commissions === "own-line" && p.employeeId === viewer.employeeId;
      return { ...p, pct: visible ? p.pct : null, amount: visible ? p.amount : null };
    }),
    myCommission: commissions === "own-line" ? ownTotal : null,
  };
}

/** The deals `viewer` may see, already redacted. */
export function visibleDealsFor(deals: readonly Deal[], viewer: DealViewer, submittedLeadIds: ReadonlySet<string> = new Set()): DealView[] {
  return deals.filter(d => canSeeDeal(d, viewer, submittedLeadIds)).map(d => redactDeal(d, viewer));
}
