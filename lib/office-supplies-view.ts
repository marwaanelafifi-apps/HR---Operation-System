/**
 * Office Supplies screen rules (Phase 6e Step B). Pure: no storage, no React.
 * Store shape, statuses, permissions and storage key are unchanged (lib/office-supplies-store.ts).
 */
import type { OfficeSupplyRequest, SupplyItem, SupplyStatus } from "./office-supplies-store";

export const SUPPLY_STATUSES: SupplyStatus[] = ["New", "In Progress", "Done", "Cancelled"];

export type SupplyTab = "all" | SupplyStatus;
export const SUPPLY_TABS: { key: SupplyTab; label: string }[] = [
  { key: "all", label: "All" },
  { key: "New", label: "New" },
  { key: "In Progress", label: "In progress" },
  { key: "Done", label: "Done" },
  { key: "Cancelled", label: "Cancelled" },
];

/** Shown words for a status (the stored value stays "In Progress"). */
export const SUPPLY_STATUS_LABEL: Record<SupplyStatus, string> = {
  New: "New",
  "In Progress": "In progress",
  Done: "Done",
  Cancelled: "Cancelled",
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
  const out: Record<SupplyTab, number> = { all: reqs.length, New: 0, "In Progress": 0, Done: 0, Cancelled: 0 };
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

const STATUS_ORDER: Record<SupplyStatus, number> = { New: 0, "In Progress": 1, Done: 2, Cancelled: 3 };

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

/** Cost typed when a request is marked Done. Empty is allowed (cost not known yet), as before. */
export function parseSupplyCost(input: string): { ok: true; cost: number | undefined } | { ok: false; error: string } {
  const t = input.trim().replace(/,/g, "");
  if (!t) return { ok: true, cost: undefined };
  const n = Number(t);
  if (!Number.isFinite(n)) return { ok: false, error: "Enter the cost as a number, e.g. 350." };
  if (n < 0) return { ok: false, error: "The cost cannot be negative." };
  return { ok: true, cost: Math.round(n * 100) / 100 };
}

/** Moving to Done asks for the cost first; every other status changes at once. */
export function statusNeedsCost(next: SupplyStatus, current: SupplyStatus): boolean {
  return next === "Done" && current !== "Done";
}
