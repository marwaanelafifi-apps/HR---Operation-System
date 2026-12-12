/**
 * Office Supplies screen rules (Phase 6e Step B; Phase 7 A1: withdraw, cost required for Done,
 * office-team note, latest cost only). Pure: no storage, no React. The store applies these
 * (lib/office-supplies-store.ts); storage key and permissions are unchanged.
 */
import { localDateISO } from "./format";
import type { OfficeSupplyRequest, SupplyItem, SupplyStatus } from "./office-supplies-store";

/** Statuses the office team can choose. "Withdrawn" is set only by the requester (withdrawSupply). */
export const SUPPLY_STATUSES: SupplyStatus[] = ["New", "In Progress", "Done", "Cancelled"];

/** Nothing more will happen to these requests (no urgent highlight, no status change by the requester). */
export function isClosedSupply(status: SupplyStatus): boolean {
  return status === "Done" || status === "Cancelled" || status === "Withdrawn";
}

export type SupplyTab = "all" | SupplyStatus;
export const SUPPLY_TABS: { key: SupplyTab; label: string }[] = [
  { key: "all", label: "All" },
  { key: "New", label: "New" },
  { key: "In Progress", label: "In progress" },
  { key: "Done", label: "Done" },
  { key: "Cancelled", label: "Cancelled" },
  { key: "Withdrawn", label: "Withdrawn" },
];

/** Shown words for a status (the stored value stays "In Progress"). */
export const SUPPLY_STATUS_LABEL: Record<SupplyStatus, string> = {
  New: "New",
  "In Progress": "In progress",
  Done: "Done",
  Cancelled: "Cancelled",
  Withdrawn: "Withdrawn",
};

/** `?tab=` value → tab; anything unknown opens All. */
export function parseSupplyTab(v: string | null | undefined): SupplyTab {
  if (!v) return "all";
  const hit = SUPPLY_TABS.find(t => t.key.toLowerCase().replace(" ", "-") === v.toLowerCase());
  return hit?.key ?? "all";
}

export function supplyTabParam(tab: SupplyTab): string | null {
  return tab === "all" ? null : tab.toLowerCase().replace(" ", "-");
}

/** Which requests a person sees: everyone's with `supplies_view_all`, else only their own. */
export function visibleSupplies(all: OfficeSupplyRequest[], viewerId: string, canViewAll: boolean): OfficeSupplyRequest[] {
  return canViewAll ? all : all.filter(r => r.employeeId === viewerId);
}

export function supplyCounts(reqs: OfficeSupplyRequest[]): Record<SupplyTab, number> {
  const out: Record<SupplyTab, number> = { all: reqs.length, New: 0, "In Progress": 0, Done: 0, Cancelled: 0, Withdrawn: 0 };
  for (const r of reqs) out[r.status] += 1;
  return out;
}

export type SupplyFilters = {
  tab: SupplyTab;
  search: string;
  urgency: "all" | "Normal" | "Urgent";
  requester: string; // "all" or an employee id
};

export const EMPTY_SUPPLY_FILTERS: SupplyFilters = { tab: "all", search: "", urgency: "all", requester: "all" };

/** Search covers item names and notes, the requester and the HR/admin note. */
export function filterSupplies(reqs: OfficeSupplyRequest[], f: SupplyFilters): OfficeSupplyRequest[] {
  const q = f.search.trim().toLowerCase();
  return reqs.filter(r =>
    (f.tab === "all" || r.status === f.tab)
    && (f.urgency === "all" || r.urgency === f.urgency)
    && (f.requester === "all" || r.employeeId === f.requester)
    && (!q || [r.employeeName, r.adminNote, ...r.items.flatMap(i => [i.name, i.notes])].some(s => s?.toLowerCase().includes(q))),
  );
}

/** Filters other than the tab are set (for "Clear filters" and the empty-state wording). */
export function hasSupplyFilters(f: SupplyFilters): boolean {
  return !!f.search.trim() || f.urgency !== "all" || f.requester !== "all";
}

export type SupplySortKey = "submitted" | "requester" | "items" | "urgency" | "status" | "cost";
export type SortDir = "asc" | "desc";

const STATUS_ORDER: Record<SupplyStatus, number> = { New: 0, "In Progress": 1, Done: 2, Cancelled: 3, Withdrawn: 4 };

/** Sort; ties fall back to newest first so the order never jumps. */
export function sortSupplies(reqs: OfficeSupplyRequest[], key: SupplySortKey, dir: SortDir): OfficeSupplyRequest[] {
  const sign = dir === "asc" ? 1 : -1;
  const cmp = (a: OfficeSupplyRequest, b: OfficeSupplyRequest): number => {
    switch (key) {
      case "submitted": return a.createdAt.localeCompare(b.createdAt);
      case "requester": return a.employeeName.localeCompare(b.employeeName);
      case "items": return itemsSummary(a.items).localeCompare(itemsSummary(b.items));
      case "urgency": return (a.urgency === "Urgent" ? 1 : 0) - (b.urgency === "Urgent" ? 1 : 0);
      case "status": return STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
      case "cost": return (a.cost ?? -1) - (b.cost ?? -1);
    }
  };
  return [...reqs].sort((a, b) => sign * cmp(a, b) || b.createdAt.localeCompare(a.createdAt));
}

/** "Pens ×10, A4 paper ×2 +1 more" for one line in a table. */
export function itemsSummary(items: SupplyItem[], max = 2): string {
  const named = items.filter(i => i.name.trim());
  const shown = named.slice(0, max).map(i => (i.quantity.trim() && i.quantity.trim() !== "1" ? `${i.name} ×${i.quantity.trim()}` : i.name));
  const rest = named.length - shown.length;
  return shown.join(", ") + (rest > 0 ? ` +${rest} more` : "");
}

// ── New request form ─────────────────────────────────────────────────────────

export const EMPTY_ITEM: SupplyItem = { name: "", quantity: "1", notes: "" };

export type ItemErrors = { name?: string; quantity?: string };

/**
 * Rows left completely empty are dropped (as before). A row with a quantity or notes but no name,
 * or a name with no quantity, is named back to the person instead of being dropped silently.
 */
export function validateSupplyItems(items: SupplyItem[]): { items: SupplyItem[]; rowErrors: ItemErrors[]; error: string | null } {
  const rowErrors: ItemErrors[] = items.map(it => {
    const blank = !it.name.trim() && !it.notes.trim() && (!it.quantity.trim() || it.quantity.trim() === "1");
    if (blank) return {};
    const e: ItemErrors = {};
    if (!it.name.trim()) e.name = "Name the item.";
    if (!it.quantity.trim()) e.quantity = "Say how many.";
    return e;
  });
  const kept = items
    .filter((it, i) => it.name.trim() && !rowErrors[i].name && !rowErrors[i].quantity)
    .map(it => ({ name: it.name.trim(), quantity: it.quantity.trim(), notes: it.notes.trim() }));
  const bad = rowErrors.filter(e => e.name || e.quantity).length;
  const error = bad > 0
    ? `${bad === 1 ? "One item needs" : `${bad} items need`} a name and a quantity.`
    : kept.length === 0 ? "Add at least one item." : null;
  return { items: kept, rowErrors, error };
}

// ── Done → cost ─────────────────────────────────────────────────────────────

export const COST_REQUIRED = "Enter the cost. Use 0 if it came from stock.";

/** Cost typed when a request is marked Done. Required (Phase 7 A1); 0 is allowed (from stock). */
export function parseSupplyCost(input: string): { ok: true; cost: number } | { ok: false; error: string } {
  const t = input.trim().replace(/,/g, "");
  if (!t) return { ok: false, error: COST_REQUIRED };
  const n = Number(t);
  if (!Number.isFinite(n)) return { ok: false, error: "Enter the cost as a number, e.g. 350." };
  if (n < 0) return { ok: false, error: "The cost cannot be negative." };
  return { ok: true, cost: Math.round(n * 100) / 100 };
}

/** Moving to Done asks for the cost first; every other status changes at once. */
export function statusNeedsCost(next: SupplyStatus, current: SupplyStatus): boolean {
  return next === "Done" && current !== "Done";
}

// ── Changes (applied by the store) ──────────────────────────────────────────

export type Actor = { id: string; name: string };
export type CostChange = { from: number | undefined; to: number };
export type SupplyChange =
  | { ok: true; req: OfficeSupplyRequest; costChange: CostChange | null }
  | { ok: false; error: string };

/**
 * A status change by the office team. Done needs a cost (0 allowed) and stamps `doneAt`, so a
 * request marked Done again counts once, with its latest cost, on the day of its latest Done.
 * The requester's "Withdrawn" is not a choice here, and a withdrawn request stays withdrawn.
 */
export function applyStatusChange(r: OfficeSupplyRequest, next: SupplyStatus, by: Actor, now: string, cost?: number): SupplyChange {
  if (r.status === "Withdrawn") return { ok: false, error: "The requester withdrew this request." };
  if (!SUPPLY_STATUSES.includes(next)) return { ok: false, error: "Choose a status." };
  const base = { ...r, status: next, updatedById: by.id, updatedByName: by.name, updatedAt: now };
  if (next !== "Done") return { ok: true, req: base, costChange: null };
  if (cost === undefined || !Number.isFinite(cost) || cost < 0) return { ok: false, error: COST_REQUIRED };
  const costChange = r.cost === cost ? null : { from: r.cost, to: cost };
  return { ok: true, req: { ...base, cost, doneAt: now }, costChange };
}

/** The requester withdraws their own request, and only while it is still New. */
export function canWithdrawSupply(r: OfficeSupplyRequest, viewerId: string): boolean {
  return !!viewerId && r.employeeId === viewerId && r.status === "New";
}

export function applyWithdraw(r: OfficeSupplyRequest, viewerId: string, viewerName: string, now: string): SupplyChange {
  if (r.employeeId !== viewerId) return { ok: false, error: "Only the person who asked can withdraw a request." };
  if (r.status !== "New") return { ok: false, error: "The office team has already picked this up. Ask them instead." };
  return {
    ok: true,
    req: { ...r, status: "Withdrawn", withdrawnAt: now, updatedById: viewerId, updatedByName: viewerName, updatedAt: now },
    costChange: null,
  };
}

export const SUPPLY_NOTE_MAX = 500;

/** The office team's note, shown to the requester. Empty clears it. */
export function applyNote(r: OfficeSupplyRequest, note: string, by: Actor, now: string): SupplyChange {
  const t = note.trim();
  if (t.length > SUPPLY_NOTE_MAX) return { ok: false, error: `Keep the note under ${SUPPLY_NOTE_MAX} characters.` };
  return { ok: true, req: { ...r, adminNote: t, updatedById: by.id, updatedByName: by.name, updatedAt: now }, costChange: null };
}

/** "350 EGP → 0 EGP" for the audit trail; "none" when there was no cost before. */
export function costChangeDetails(c: CostChange): string {
  const f = (n: number | undefined) => (n === undefined ? "none" : `${n.toLocaleString("en")} EGP`);
  return `${f(c.from)} → ${f(c.to)}`;
}

// ── Finance ─────────────────────────────────────────────────────────────────

/** The day a fulfilled request counts as spent: its latest Done (older records: last update). */
export function supplyExpenseDay(r: OfficeSupplyRequest): string {
  return localDateISO(new Date(r.doneAt ?? r.updatedAt));
}

/** Total cost of Done requests whose expense day is in [from, to]. Each request counts once, latest cost. */
export function supplyExpenseTotal(reqs: OfficeSupplyRequest[], from: string, to: string): number {
  return reqs
    .filter(r => r.status === "Done" && r.cost != null)
    .filter(r => { const d = supplyExpenseDay(r); return d >= from && d <= to; })
    .reduce((sum, r) => sum + (r.cost ?? 0), 0);
}
