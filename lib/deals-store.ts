// Deals — post-Won deal records with flexible commission splits

import { employees } from "@/lib/mock-data";
import { loadEmployees, type Employee } from "@/lib/employees-store";
import { uid } from "./ids";

// ── Types ─────────────────────────────────────────────────────────────────────
export type DealStatus = "Pending approval" | "Reservation" | "Contract" | "Paid" | "Cancelled";
export type CommissionRole = "Sales" | "TeamLeader" | "Supervisor" | "MarketingAgent";

export interface CommissionParty {
  role: CommissionRole;
  employeeId: string;
  employeeName: string;
  /** Percentage of the developer commission amount */
  pct: number;
  /** EGP amount = developerCommissionAmount × pct / 100 */
  amount: number;
}

export interface Deal {
  id: string;
  leadId: string;

  // Client snapshot from lead
  clientName: string;
  clientNumber: string;

  // Property
  projectName: string;
  developerName: string;
  unitType: string;
  unitNumber: string;
  area: string;          // m² or free text

  // Pricing
  unitPrice: number;     // EGP

  // Developer commission
  developerCommissionPct: number;
  developerCommissionAmount: number; // unitPrice × pct / 100

  // Commission parties — Sales is always present; others are optional
  parties: CommissionParty[];

  // Company net = developerCommissionAmount − sum(party amounts)
  companyNet: number;

  // Deal lifecycle
  dealStatus: DealStatus;
  reservationDate: string;
  contractDate: string;

  notes: string;

  // Current manager return note (set when the deal is returned; cleared on resubmit)
  returnNote?: string;
  returnedAt?: string;
  returnedById?: string;
  returnedByName?: string;
  // History of past return notes (each prior returnNote is appended here on resubmit)
  returnHistory?: Array<{ note: string; returnedAt: string; returnedById: string; returnedByName: string }>;

  // Metadata
  createdAt: string;
  createdById: string;
  createdByName: string;
}

// ── Storage ───────────────────────────────────────────────────────────────────
const DEALS_KEY = "opshub_deals";

export function loadDeals(): Deal[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(DEALS_KEY);
    return raw ? (JSON.parse(raw) as Deal[]) : [];
  } catch { return []; }
}

const DEALS_EVENT = "opshub-deals-changed";

function saveDeals(deals: Deal[]) {
  localStorage.setItem(DEALS_KEY, JSON.stringify(deals));
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(DEALS_EVENT));
}

export function onDealsChanged(cb: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(DEALS_EVENT, cb);
  return () => window.removeEventListener(DEALS_EVENT, cb);
}

export function addDeal(deal: Omit<Deal, "id" | "createdAt">): Deal {
  const newDeal: Deal = {
    ...deal,
    id: uid("deal"),
    createdAt: new Date().toISOString(),
  };
  saveDeals([newDeal, ...loadDeals()]);
  return newDeal;
}

export function updateDeal(id: string, patch: Partial<Deal>) {
  saveDeals(loadDeals().map(d => d.id === id ? { ...d, ...patch } : d));
}

export function deleteDeal(id: string) {
  saveDeals(loadDeals().filter(d => d.id !== id));
}

export function getDealByLeadId(leadId: string): Deal | undefined {
  return loadDeals().find(d => d.leadId === leadId);
}

/** Broker submits a deal for manager review. No commission fields required. */
export function submitDealFromLead(
  draft: Pick<Deal, "leadId" | "clientName" | "clientNumber" | "projectName" | "developerName" | "unitType" | "unitNumber" | "area" | "unitPrice" | "reservationDate" | "notes" | "createdById" | "createdByName">
): Deal {
  const newDeal: Deal = {
    ...draft,
    id: uid("deal"),
    developerCommissionPct: 0,
    developerCommissionAmount: 0,
    parties: [],
    companyNet: 0,
    dealStatus: "Pending approval",
    contractDate: "",
    createdAt: new Date().toISOString(),
  };
  saveDeals([newDeal, ...loadDeals()]);
  return newDeal;
}

/** Manager approves a pending deal (optionally completing the commission split). Advances to Reservation. */
export function approveDeal(
  id: string,
  patch: {
    developerCommissionPct: number;
    developerCommissionAmount: number;
    parties: CommissionParty[];
    companyNet: number;
    reservationDate?: string;
    notes?: string;
  }
): void {
  updateDeal(id, { ...patch, dealStatus: "Reservation", returnNote: undefined });
}

/** Manager returns a pending deal to the broker with a note. */
export function returnDeal(
  id: string,
  note: string,
  returnedById: string,
  returnedByName: string
): void {
  updateDeal(id, {
    returnNote: note,
    returnedAt: new Date().toISOString(),
    returnedById,
    returnedByName,
  });
}

/** Broker resubmits a returned deal with corrected fields. Archives the return note to history. */
export function resubmitDeal(
  id: string,
  patch: Pick<Deal, "projectName" | "developerName" | "unitType" | "unitNumber" | "area" | "unitPrice" | "reservationDate" | "notes">
): void {
  const deals = loadDeals();
  const existing = deals.find(d => d.id === id);
  if (!existing) return;
  const prevHistory = existing.returnHistory ?? [];
  const archiveEntry = existing.returnNote
    ? [{ note: existing.returnNote, returnedAt: existing.returnedAt ?? "", returnedById: existing.returnedById ?? "", returnedByName: existing.returnedByName ?? "" }]
    : [];
  updateDeal(id, {
    ...patch,
    dealStatus: "Pending approval",
    returnNote: undefined,
    returnedAt: undefined,
    returnedById: undefined,
    returnedByName: undefined,
    returnHistory: [...prevHistory, ...archiveEntry],
  });
}

/** True when a deal may still be edited by the broker who submitted it.
 *  Only "Pending approval" deals that have been returned (have a returnNote) are editable. */
export function isBrokerEditable(deal: Deal): boolean {
  return deal.dealStatus === "Pending approval" && !!deal.returnNote;
}

// ── Helpers ───────────────────────────────────────────────────────────────────
export function computeCommissionAmount(unitPrice: number, pct: number): number {
  return Math.round((unitPrice * pct) / 100);
}

export function computePartyAmount(devCommission: number, partyPct: number): number {
  return Math.round((devCommission * partyPct) / 100);
}

export function computeCompanyNet(devCommission: number, parties: CommissionParty[]): number {
  const allocated = parties.reduce((s, p) => s + p.amount, 0);
  return devCommission - allocated;
}

export function totalAllocatedPct(parties: CommissionParty[]): number {
  return parties.reduce((s, p) => s + p.pct, 0);
}

/** Returns true if this lead source/channel is organic (Marketing Agent commission applies) */
export const ORGANIC_SOURCES = new Set([
  "Walk-in", "Referral", "Previous Client", "Cold Call", "Exhibition / Event", "Other",
]);
export function isOrganicLead(channel: string, source: string): boolean {
  return channel === "Marketing Organic" || ORGANIC_SOURCES.has(source);
}

/** Static seed list of sales employees. Kept for the Home dashboard, which must not change;
 *  new screens should use getSalesEmployees() so new hires appear. */
export const SALES_EMPLOYEES = employees.filter(e => e.department === "Sales");

/** Active sales employees from the live employee store (includes people added in HR). */
export function getSalesEmployees(): Employee[] {
  return loadEmployees().filter(e => e.department === "Sales" && e.status !== "Inactive");
}

// ── Sales targets ─────────────────────────────────────────────────────────────
/** Monthly sales volume target per salesperson (EGP). Quarterly target = 3× this. */
export const QUARTERLY_SALES_TARGET_EGP = 50_000_000;
export const MONTHLY_SALES_TARGET_EGP = Math.round(QUARTERLY_SALES_TARGET_EGP / 3);
export const YEARLY_SALES_TARGET_EGP = QUARTERLY_SALES_TARGET_EGP * 4;

export type SalesPeriod = "Q1" | "Q2" | "Q3" | "Q4" | "year";

export function currentSalesPeriod(ref: Date = new Date()): SalesPeriod {
  return `Q${Math.floor(ref.getMonth() / 3) + 1}` as SalesPeriod;
}

export function periodLabel(period: SalesPeriod, year: number): string {
  return period === "year" ? `Year ${year}` : `${period} ${year}`;
}

export function periodTarget(period: SalesPeriod): number {
  return period === "year" ? YEARLY_SALES_TARGET_EGP : QUARTERLY_SALES_TARGET_EGP;
}

function periodMonths(period: SalesPeriod): number[] {
  if (period === "year") return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const q = parseInt(period.slice(1), 10);
  const start = (q - 1) * 3;
  return [start, start + 1, start + 2];
}

export interface SalesTargetProgress {
  employeeId: string;
  employeeName: string;
  monthValue: number;
  monthTarget: number;
  monthPct: number;
  quarterValue: number;
  quarterTarget: number;
  quarterPct: number;
}

/** Deal date used for target attribution: contractDate when set, else reservationDate. */
export function dealDate(d: Deal): string {
  return d.contractDate || d.reservationDate || "";
}

function isInMonth(iso: string, year: number, month0: number): boolean {
  if (!iso) return false;
  const d = new Date(`${iso}T00:00`);
  return d.getFullYear() === year && d.getMonth() === month0;
}

function isInQuarter(iso: string, year: number, quarter0: number): boolean {
  if (!iso) return false;
  const d = new Date(`${iso}T00:00`);
  return d.getFullYear() === year && Math.floor(d.getMonth() / 3) === quarter0;
}

/** Progress for one employee against a selectable period (month, Q1-Q4, year). */
export interface SalesPeriodProgress {
  employeeId: string;
  employeeName: string;
  value: number;
  target: number;
  pct: number;
}

/** Per-employee sales volume for a specific period of a specific year. */
export function salesProgressForPeriod(
  deals: Deal[],
  period: SalesPeriod | "month",
  year: number,
  monthForMonthly?: number,
  /** Who to report on. Defaults to the static seed list (Home dashboard). */
  people: ReadonlyArray<{ id: string; name: string }> = SALES_EMPLOYEES,
): SalesPeriodProgress[] {
  const isMonthly = period === "month";
  const target = isMonthly ? MONTHLY_SALES_TARGET_EGP : periodTarget(period);
  const months = isMonthly
    ? [monthForMonthly ?? new Date().getMonth()]
    : periodMonths(period);

  return people.map(emp => {
    let value = 0;
    for (const d of deals) {
      if (d.dealStatus === "Cancelled" || d.dealStatus === "Pending approval") continue;
      if (!d.parties.some(p => p.role === "Sales" && p.employeeId === emp.id)) continue;
      const iso = dealDate(d);
      if (!iso) continue;
      const dt = new Date(`${iso}T00:00`);
      if (dt.getFullYear() !== year) continue;
      if (!months.includes(dt.getMonth())) continue;
      value += d.unitPrice;
    }
    return {
      employeeId: emp.id,
      employeeName: emp.name,
      value,
      target,
      pct: Math.min(100, Math.round((value / target) * 100)),
    };
  });
}

/** Returns per-sales-employee progress against monthly and quarterly targets. */
export function salesTargetProgress(deals: Deal[], reference: Date = new Date()): SalesTargetProgress[] {
  const year = reference.getFullYear();
  const month0 = reference.getMonth();
  const quarter0 = Math.floor(month0 / 3);

  return SALES_EMPLOYEES.map(emp => {
    let monthValue = 0;
    let quarterValue = 0;
    for (const d of deals) {
      if (d.dealStatus === "Cancelled" || d.dealStatus === "Pending approval") continue;
      const salesParty = d.parties.find(p => p.role === "Sales" && p.employeeId === emp.id);
      if (!salesParty) continue;
      const iso = dealDate(d);
      if (isInMonth(iso, year, month0)) monthValue += d.unitPrice;
      if (isInQuarter(iso, year, quarter0)) quarterValue += d.unitPrice;
    }
    return {
      employeeId: emp.id,
      employeeName: emp.name,
      monthValue,
      monthTarget: MONTHLY_SALES_TARGET_EGP,
      monthPct: Math.min(100, Math.round((monthValue / MONTHLY_SALES_TARGET_EGP) * 100)),
      quarterValue,
      quarterTarget: QUARTERLY_SALES_TARGET_EGP,
      quarterPct: Math.min(100, Math.round((quarterValue / QUARTERLY_SALES_TARGET_EGP) * 100)),
    };
  });
}

/** Summary stats for the deals list */
export interface DealStats {
  total: number;
  totalRevenue: number;      // sum of developerCommissionAmount
  totalCompanyNet: number;
  byStatus: Record<DealStatus, number>;
}
export function dealStats(deals: Deal[]): DealStats {
  const byStatus: Record<DealStatus, number> = {
    "Pending approval": 0, Reservation: 0, Contract: 0, Paid: 0, Cancelled: 0,
  };
  let totalRevenue = 0, totalCompanyNet = 0;
  for (const d of deals) {
    byStatus[d.dealStatus]++;
    if (d.dealStatus !== "Cancelled" && d.dealStatus !== "Pending approval") {
      totalRevenue += d.developerCommissionAmount;
      totalCompanyNet += d.companyNet;
    }
  }
  return { total: deals.length, totalRevenue, totalCompanyNet, byStatus };
}

// ── Table filter / sort helpers (pure, used by DealsWorkspace + tests) ─────────

export type DealSortKey = "clientName" | "projectName" | "dealStatus" | "unitPrice" | "reservationDate";
export type DealPeriodFilter = "all" | "this-month" | "last-month" | "this-quarter" | "this-year";

/** Minimal shape required by sort/filter — satisfied by both Deal and DealView. */
interface DealSortable {
  clientName: string; projectName: string; dealStatus: DealStatus;
  unitPrice: number; reservationDate: string; contractDate: string;
}

export function sortDeals<T extends DealSortable>(deals: T[], key: DealSortKey, dir: "asc" | "desc"): T[] {
  const d = dir === "asc" ? 1 : -1;
  return [...deals].sort((a, b) => {
    switch (key) {
      case "clientName":    return d * a.clientName.localeCompare(b.clientName);
      case "projectName":   return d * a.projectName.localeCompare(b.projectName);
      case "dealStatus":    return d * a.dealStatus.localeCompare(b.dealStatus);
      case "unitPrice":     return d * (a.unitPrice - b.unitPrice);
      case "reservationDate": return d * (a.reservationDate || "").localeCompare(b.reservationDate || "");
      default: return 0;
    }
  });
}

export function dealInPeriod(deal: DealSortable, period: DealPeriodFilter, now: Date = new Date()): boolean {
  if (period === "all") return true;
  const dateStr = deal.contractDate || deal.reservationDate;
  if (!dateStr) return false;
  const d = new Date(dateStr);
  const y = now.getFullYear(), m = now.getMonth();
  if (period === "this-month")   return d.getFullYear() === y && d.getMonth() === m;
  if (period === "last-month")   {
    const lm = m === 0 ? 11 : m - 1, ly = m === 0 ? y - 1 : y;
    return d.getFullYear() === ly && d.getMonth() === lm;
  }
  if (period === "this-quarter") {
    const q = Math.floor(m / 3);
    return d.getFullYear() === y && Math.floor(d.getMonth() / 3) === q;
  }
  if (period === "this-year")    return d.getFullYear() === y;
  return true;
}
