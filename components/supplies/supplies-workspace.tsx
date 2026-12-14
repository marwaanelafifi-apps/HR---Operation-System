"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Package, Plus, SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Toolbar, ToolbarFilter, ToolbarSearch } from "@/components/ui/toolbar";
import { useIdentity, useIdentityReady } from "@/components/identity-context";
import { hasPermission } from "@/lib/permissions-store";
import { loadRequests, onSuppliesChanged, type OfficeSupplyRequest } from "@/lib/office-supplies-store";
import {
  EMPTY_SUPPLY_FILTERS, SUPPLY_TABS, filterSupplies, hasSupplyFilters, parseSupplyTab, sortSupplies, supplyCounts,
  supplyTabParam, visibleSupplies, type SortDir, type SupplyFilters, type SupplySortKey, type SupplyTab,
} from "@/lib/office-supplies-view";
import { RequestDetailsSheet } from "./request-details-sheet";
import { RequestFormDialog } from "./request-form-dialog";
import { SuppliesCards, SuppliesSkeleton, SuppliesTable } from "./supplies-list";

const PAGE = 20;

const SORT_OPTIONS: { value: string; label: string }[] = [
  { value: "submitted:desc", label: "Newest first" },
  { value: "submitted:asc", label: "Oldest first" },
  { value: "status:asc", label: "Status" },
  { value: "urgency:desc", label: "Urgent first" },
  { value: "requester:asc", label: "Requested by (A–Z)" },
];

/**
 * Office Supplies (Phase 6e Step B). Rules unchanged: everyone asks; `supplies_view_all` sees every
 * request, `supplies_manage` changes status and deletes, `supplies_view_cost` sees costs.
 */
export function SuppliesWorkspace() {
  const identity = useIdentity();
  const ready = useIdentityReady();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const role = identity.employeeRole;
  const canViewAll = hasPermission(role, "supplies_view_all");
  const canManage = hasPermission(role, "supplies_manage");
  const canViewCost = hasPermission(role, "supplies_view_cost");

  const [all, setAll] = useState<OfficeSupplyRequest[] | null>(null);
  const [filters, setFilters] = useState<SupplyFilters>({ ...EMPTY_SUPPLY_FILTERS, tab: parseSupplyTab(params.get("tab")) });
  const [sort, setSort] = useState<{ key: SupplySortKey; dir: SortDir }>({ key: "submitted", dir: "desc" });
  const [shown, setShown] = useState(PAGE);
  const [formOpen, setFormOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [status, setStatus] = useState("");

  useEffect(() => {
    const refresh = () => setAll(loadRequests());
    refresh();
    return onSuppliesChanged(refresh);
  }, []);

  const base = useMemo(() => visibleSupplies(all ?? [], identity.employeeId, canViewAll), [all, identity.employeeId, canViewAll]);
  const counts = useMemo(() => supplyCounts(base), [base]);
  const rows = useMemo(() => sortSupplies(filterSupplies(base, filters), sort.key, sort.dir), [base, filters, sort]);
  const requesters = useMemo(() => {
    const seen = new Map<string, string>();
    for (const r of base) if (!seen.has(r.employeeId)) seen.set(r.employeeId, r.employeeName);
    return [...seen].sort((a, b) => a[1].localeCompare(b[1]));
  }, [base]);
  const open = openId ? base.find(r => r.id === openId) ?? null : null;

  function setTab(tab: SupplyTab) {
    setFilters(f => ({ ...f, tab }));
    setShown(PAGE);
    const next = new URLSearchParams(params.toString());
    const p = supplyTabParam(tab);
    if (p) next.set("tab", p); else next.delete("tab");
    const q = next.toString();
    router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
  }

  function onSort(key: SupplySortKey) {
    setSort(s => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "submitted" || key === "cost" || key === "urgency" ? "desc" : "asc" }));
  }

  const filtered = hasSupplyFilters(filters);
  const tabLabel = SUPPLY_TABS.find(t => t.key === filters.tab)!.label.toLowerCase();
  const listProps = { rows: rows.slice(0, shown), showRequester: canViewAll, canManage, canViewCost, onOpen: (r: OfficeSupplyRequest) => setOpenId(r.id), onChanged: setStatus };

  return (
    <div className="pb-8">
      <PageHeader
        title="Office Supplies"
        description={canViewAll
          ? "Requests from everyone. Update the status as items are ordered and handed over."
          : "Ask for what you need at your desk. You see each request's status here."}
        actions={<Button className="h-11 shrink-0" aria-label="New request" onClick={() => setFormOpen(true)}><Plus className="h-4 w-4" aria-hidden /><span className="sm:hidden">New</span><span className="hidden sm:inline">New request</span></Button>}
      />

      <p role="status" aria-live="polite" className={status ? "mb-4 rounded-md bg-success-50 px-3 py-2 text-sm text-success-700 dark:bg-emerald-950 dark:text-emerald-300" : "sr-only"}>{status}</p>

      <Tabs value={filters.tab} onValueChange={v => setTab(v as SupplyTab)}>
        <TabsList aria-label="Requests by status" className="mb-4 grid h-auto w-full grid-cols-3 gap-1 sm:inline-flex sm:w-auto">
          {SUPPLY_TABS.map(t => (
            <TabsTrigger key={t.key} value={t.key} aria-controls="supplies-results" className="min-h-11 gap-1.5 px-3">
              {t.label}
              <span className="rounded-full bg-surface-card px-1.5 text-xs tabular-nums text-secondary dark:bg-slate-700" aria-label={`${counts[t.key]} requests`}>{counts[t.key]}</span>
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <Toolbar className="mb-4">
        <ToolbarSearch value={filters.search} onChange={search => { setFilters(f => ({ ...f, search })); setShown(PAGE); }}
          placeholder={canViewAll ? "Search items, notes or people" : "Search items or notes"} className="w-full sm:w-72" />
        <ToolbarFilter label="Urgency" value={filters.urgency}
          onChange={v => { setFilters(f => ({ ...f, urgency: v as SupplyFilters["urgency"] })); setShown(PAGE); }}
          options={[{ value: "all", label: "Any" }, { value: "Urgent", label: "Urgent" }, { value: "Normal", label: "Normal" }]} />
        {canViewAll && (
          <ToolbarFilter label="Requested by" value={filters.requester}
            onChange={v => { setFilters(f => ({ ...f, requester: v })); setShown(PAGE); }}
            options={[{ value: "all", label: "Everyone" }, ...requesters.map(([id, name]) => ({ value: id, label: name }))]} />
        )}
        <ToolbarFilter label="Sort" className="lg:hidden" value={`${sort.key}:${sort.dir}`}
          onChange={v => { const [key, dir] = v.split(":"); setSort({ key: key as SupplySortKey, dir: dir as SortDir }); }}
          options={SORT_OPTIONS} />
        {filtered && (
          <Button variant="ghost" className="h-9" onClick={() => setFilters(f => ({ ...EMPTY_SUPPLY_FILTERS, tab: f.tab }))}>Clear filters</Button>
        )}
      </Toolbar>

      <section id="supplies-results" aria-label="Requests">
      {!ready || all === null ? (
        <SuppliesSkeleton />
      ) : rows.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface-card">
          {filtered ? (
            <EmptyState icon={<SearchX className="h-8 w-8" aria-hidden />} title="No requests match these filters"
              description="Try another search, or clear the filters."
              action={<Button variant="outline" onClick={() => setFilters(f => ({ ...EMPTY_SUPPLY_FILTERS, tab: f.tab }))}>Clear filters</Button>} />
          ) : base.length === 0 ? (
            <EmptyState icon={<Package className="h-8 w-8" aria-hidden />}
              title={canViewAll ? "No supply requests yet" : "You have not asked for anything yet"}
              description={canViewAll ? "Requests appear here as soon as someone sends one." : "Need paper, pens or a charger? Send a request and follow it here."}
              action={<Button onClick={() => setFormOpen(true)}><Plus className="h-4 w-4" aria-hidden /> New request</Button>} />
          ) : (
            <EmptyState icon={<Package className="h-8 w-8" aria-hidden />} title={`No ${tabLabel} requests`}
              description={filters.tab === "New" ? "Nothing is waiting to be picked up." : "Requests move here as their status changes."} />
          )}
        </div>
      ) : (
        <>
          <div className="hidden lg:block"><SuppliesTable {...listProps} sort={sort} onSort={onSort} /></div>
          <div className="lg:hidden"><SuppliesCards {...listProps} /></div>
          {rows.length > shown && (
            <div className="mt-4 flex items-center justify-center gap-3">
              <p className="text-sm text-muted">Showing {shown} of {rows.length}</p>
              <Button variant="outline" className="h-11" onClick={() => setShown(s => s + PAGE)}>Show {Math.min(PAGE, rows.length - shown)} more</Button>
            </div>
          )}
        </>
      )}
      </section>

      <RequestFormDialog open={formOpen} onOpenChange={setFormOpen} onSubmitted={s => setStatus(`Request sent: ${s}.`)} />
      <RequestDetailsSheet req={open} onOpenChange={o => { if (!o) setOpenId(null); }}
        canManage={canManage} canViewCost={canViewCost} showRequester={canViewAll} onChanged={setStatus} />
    </div>
  );
}
