"use client";

import { type ReactNode, useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Eye, Plus, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { StatTile } from "@/components/ui/stat-tile";
import { Toolbar, ToolbarSearch, ToolbarFilter } from "@/components/ui/toolbar";
import { SalespersonFilter } from "@/components/crm/salesperson-filter";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { SortableHead } from "@/components/ui/sortable-head";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/status-pill";
import { EmptyState } from "@/components/ui/empty-state";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { cn } from "@/lib/utils";
import {
  deleteDeal, loadDeals, onDealsChanged, dealStats, sortDeals, dealInPeriod,
  type Deal, type DealStatus, type DealSortKey, type DealPeriodFilter,
} from "@/lib/deals-store";
import { loadLeads } from "@/lib/leads-store";
import { useIdentity } from "@/components/identity-context";
import { dealsAccessFor, visibleDealsFor, type DealView } from "@/lib/deals-access";
import { fmtEGPFull as fmtEGP, fmtDateGB } from "@/lib/format";
import { DealCard } from "./deal-card";
import { DealForm } from "./deal-form";
import { ApproveDealModal, ReturnDealModal } from "./approve-deal";
import { DealDetailSheet } from "./deal-detail";

// sortDeals and dealInPeriod are imported from deals-store (pure, testable)

/** `embedded`: shown as a tab inside Team Pipeline, which owns the page heading. */
export function DealsWorkspace({ embedded = false }: { embedded?: boolean } = {}) {
  const identity = useIdentity();
  const access   = dealsAccessFor(identity.employeeRole);
  const [deals, setDeals]               = useState<Deal[]>([]);
  const [ready, setReady]               = useState(false);
  const [showForm, setShowForm]         = useState(false);
  const [editDeal, setEditDeal]         = useState<Deal | null>(null);
  const [approveDealObj, setApproveDealObj] = useState<Deal | null>(null);
  const [returnDealObj,  setReturnDealObj]  = useState<Deal | null>(null);
  const [detailDeal, setDetailDeal]     = useState<{ view: DealView; raw: Deal } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DealView | null>(null);
  const [filterStatus, setFilterStatus] = useState<DealStatus | "All">("All");
  const [filterEmp, setFilterEmp]       = useState("all");
  const [filterPeriod, setFilterPeriod] = useState<DealPeriodFilter>("all");
  const [quickPending, setQuickPending] = useState(false);
  const [searchQ, setSearchQ]           = useState("");
  const [sortKey, setSortKey]           = useState<DealSortKey>("reservationDate");
  const [sortDir, setSortDir]           = useState<"asc" | "desc">("desc");

  // Load once, then follow changes from other screens (no "No deals found" flash before the first load).
  useEffect(() => { refresh(); setReady(true); return onDealsChanged(refresh); }, []);
  function refresh() { setDeals(loadDeals()); }

  function toggleSort(key: DealSortKey) {
    if (sortKey === key) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortKey(key); setSortDir("desc"); }
  }

  const submittedLeadIds = new Set(
    access.scope === "marketeer" ? loadLeads().filter(l => l.submittedById === identity.employeeId).map(l => l.id) : [],
  );
  const myDeals  = visibleDealsFor(deals, { employeeId: identity.employeeId, role: identity.employeeRole }, submittedLeadIds);

  const filtered = sortDeals(
    myDeals
      .filter(d => filterStatus === "All" || d.dealStatus === filterStatus)
      .filter(d => filterEmp === "all" || d.parties.some(p => p.employeeId === filterEmp))
      .filter(d => !quickPending || d.dealStatus === "Pending approval")
      .filter(d => dealInPeriod(d, filterPeriod))
      .filter(d => !searchQ || d.clientName.toLowerCase().includes(searchQ.toLowerCase()) || d.projectName.toLowerCase().includes(searchQ.toLowerCase()) || d.developerName.toLowerCase().includes(searchQ.toLowerCase())),
    sortKey, sortDir,
  );

  const active = myDeals.filter(d => d.dealStatus !== "Cancelled");
  const stats  = dealStats(deals.filter(d => d.dealStatus !== "Cancelled"));
  // Money tiles take a full row below 640 px and never wrap "EGP" onto its own line.
  const money = (n: number) => (
    <span className="whitespace-nowrap">
      {fmtEGP(n).replace(/\s*EGP$/, "")}<span className="ml-1 text-sm font-semibold text-muted">EGP</span>
    </span>
  );
  const tiles: { label: string; value: ReactNode; tone: "default" | "warning" | "info" | "success" | "brand"; wide?: boolean }[] = [
    { label: "Active Deals", value: active.length, tone: "default" },
    { label: "Reservations", value: active.filter(d => d.dealStatus === "Reservation").length, tone: "warning" },
    ...(access.commissions === "full" ? [
      { label: "Total Revenue", value: money(stats.totalRevenue), tone: "brand" as const, wide: true },
      { label: "Company Net", value: money(stats.totalCompanyNet), tone: "success" as const, wide: true },
    ] : access.commissions === "own-line" ? [
      { label: "My Commission", value: money(active.reduce((sum, d) => sum + (d.myCommission ?? 0), 0)), tone: "brand" as const, wide: true },
    ] : [
      { label: "Paid", value: active.filter(d => d.dealStatus === "Paid").length, tone: "success" as const },
    ]),
  ];

  const statusOptions = [
    { value: "All", label: "All statuses" },
    ...(access.canApproveDeal ? [{ value: "Pending approval", label: "Pending approval" }] : []),
    { value: "Reservation", label: "Reservation" },
    { value: "Contract", label: "Contract" },
    { value: "Paid", label: "Paid" },
    { value: "Cancelled", label: "Cancelled" },
  ] as { value: string; label: string }[];

  // Everyone who is a party on a visible deal, once each.
  const dealPeople = myDeals.flatMap(d => d.parties).map(p => ({ id: p.employeeId, name: p.employeeName }));

  const periodOptions = [
    { value: "all", label: "All time" },
    { value: "this-month", label: "This month" },
    { value: "last-month", label: "Last month" },
    { value: "this-quarter", label: "This quarter" },
    { value: "this-year", label: "This year" },
  ];

  const pendingCount = myDeals.filter(d => d.dealStatus === "Pending approval").length;

  const newDealButton = access.canManage ? (
    <Button onClick={() => setShowForm(true)} className="whitespace-nowrap">
      <Plus className="h-4 w-4" aria-hidden /> New deal
    </Button>
  ) : undefined;

  return (
    <div className={embedded ? "" : "pb-10"}>
      {!embedded && (
        <PageHeader
          title="Deals"
          description="Track won deals, commission splits, and revenue."
          actions={newDealButton}
        />
      )}
      {embedded && newDealButton && <div className="mb-4 flex justify-end">{newDealButton}</div>}

      <div className={cn("mb-6 grid grid-cols-2 gap-3", tiles.length === 4 ? "xl:grid-cols-4" : "lg:grid-cols-3")}>
        {tiles.map(({ label, value, tone, wide }) => (
          <StatTile key={label} label={label} value={value} tone={tone} className={cn("min-w-0", wide && "col-span-2 sm:col-span-1")} />
        ))}
      </div>

      {/* Quick filter: Pending approval */}
      {access.canApproveDeal && pendingCount > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          <button type="button" aria-pressed={quickPending} onClick={() => setQuickPending(v => !v)}
            className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition",
              quickPending ? "border-orange-500 bg-orange-500 text-white" : "border-orange-300 bg-orange-50 text-orange-700 hover:bg-orange-100 dark:border-orange-700/50 dark:bg-orange-500/10 dark:text-orange-400")}>
            <AlertCircle className="h-3.5 w-3.5" aria-hidden />
            Pending approval
            <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] leading-none", quickPending ? "bg-white/20" : "bg-orange-200 dark:bg-orange-500/20")}>{pendingCount}</span>
          </button>
        </div>
      )}

      <Toolbar className="mb-5">
        <ToolbarSearch value={searchQ} onChange={setSearchQ} placeholder="Search client, project, developer…" className="flex-1 max-w-xs" />
        <ToolbarFilter ariaLabel="Deal status" value={filterStatus} onChange={v => setFilterStatus(v as typeof filterStatus)} options={statusOptions} />
        <SalespersonFilter value={filterEmp} onChange={setFilterEmp} people={dealPeople} />
        <ToolbarFilter ariaLabel="Period" value={filterPeriod} onChange={v => setFilterPeriod(v as DealPeriodFilter)} options={periodOptions} />
        <span className="ml-auto text-sm text-muted">{filtered.length} deal{filtered.length !== 1 && "s"}</span>
      </Toolbar>

      {!ready ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading deals"><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /><Skeleton className="h-14 w-full" /></div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title={quickPending ? "No pending deals" : "No deals found"}
          description={access.canManage ? "Create one from a won lead or use the button above." : "Deals you are part of will appear here."}
          action={access.canManage ? <Button size="sm" onClick={() => setShowForm(true)}>New deal</Button> : undefined}
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="mb-4 hidden lg:block rounded-xl border border-border bg-surface-card overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <SortableHead label="Client" col="clientName" sort={{ key: sortKey, dir: sortDir }} onSort={toggleSort} />
                  <SortableHead label="Project" col="projectName" sort={{ key: sortKey, dir: sortDir }} onSort={toggleSort} />
                  <SortableHead label="Status" col="dealStatus" sort={{ key: sortKey, dir: sortDir }} onSort={toggleSort} />
                  <SortableHead label="Price" col="unitPrice" sort={{ key: sortKey, dir: sortDir }} onSort={toggleSort} />
                  {access.commissions === "full" && <TableHead>Developer commission</TableHead>}
                  {access.commissions === "full" && <TableHead>Company net</TableHead>}
                  {access.commissions === "own-line" && <TableHead>My commission</TableHead>}
                  <SortableHead label="Date" col="reservationDate" sort={{ key: sortKey, dir: sortDir }} onSort={toggleSort} />
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((deal, i) => {
                  const rawDeal = deals.find(d => d.id === deal.id);
                  return (
                    <TableRow key={deal.id} className={cn("cursor-pointer", i === filtered.length - 1 && "border-0")}
                      onClick={() => rawDeal && setDetailDeal({ view: deal, raw: rawDeal })}>
                      <TableCell>
                        <p className="font-semibold text-primary">{deal.clientName || "—"}</p>
                        <p className="text-xs text-muted">{deal.clientNumber}</p>
                      </TableCell>
                      <TableCell>
                        <p className="font-medium text-primary"><bdi>{deal.projectName}</bdi></p>
                        <p className="text-xs text-muted">{deal.developerName}</p>
                      </TableCell>
                      <TableCell><StatusPill status={deal.dealStatus} /></TableCell>
                      <TableCell className="tabular-nums text-sm font-medium text-primary">{fmtEGP(deal.unitPrice)}</TableCell>
                      {access.commissions === "full" && <TableCell className="tabular-nums text-sm text-brand-700 dark:text-brand-300">{deal.developerCommissionAmount !== null ? fmtEGP(deal.developerCommissionAmount) : "—"}</TableCell>}
                      {access.commissions === "full" && <TableCell className={cn("tabular-nums text-sm font-semibold", (deal.companyNet ?? 0) >= 0 ? "text-success-700 dark:text-emerald-300" : "text-danger-700 dark:text-rose-300")}>{deal.companyNet !== null ? fmtEGP(deal.companyNet) : "—"}</TableCell>}
                      {access.commissions === "own-line" && <TableCell className="tabular-nums text-sm text-brand-700 dark:text-brand-300">{deal.myCommission !== null ? fmtEGP(deal.myCommission) : "—"}</TableCell>}
                      <TableCell className="text-xs text-muted">{fmtDateGB(deal.contractDate || deal.reservationDate || "")}</TableCell>
                      <TableCell className="text-right" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          {rawDeal && (
                            <Button size="sm" variant="outline" onClick={e => { e.stopPropagation(); setDetailDeal({ view: deal, raw: rawDeal }); }} aria-label={`Details: ${deal.clientName}, ${deal.projectName}`}>
                              <Eye className="h-3.5 w-3.5" aria-hidden /> Details
                            </Button>
                          )}
                          {deal.dealStatus === "Pending approval" && access.canApproveDeal && rawDeal && (
                            <>
                              <Button size="sm" variant="outline" onClick={e => { e.stopPropagation(); setReturnDealObj(rawDeal); }}>
                                <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Return
                              </Button>
                              <Button size="sm" onClick={e => { e.stopPropagation(); setApproveDealObj(rawDeal); }}>
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Approve
                              </Button>
                            </>
                          )}
                          {access.canManage && deal.dealStatus !== "Pending approval" && rawDeal && (
                            <Button size="sm" variant="ghost" onClick={e => { e.stopPropagation(); setEditDeal(rawDeal); }} aria-label={`Edit deal: ${deal.clientName}, ${deal.projectName}`}>Edit</Button>
                          )}
                          {access.canManage && rawDeal && (
                            <Button size="sm" variant="ghost" className="text-danger-700 hover:bg-danger-50 dark:text-rose-300 dark:hover:bg-rose-950" onClick={e => { e.stopPropagation(); setDeleteTarget(deal); }} aria-label={`Delete deal: ${deal.clientName}, ${deal.projectName}`}>Delete</Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* Cards below 1024 px: no sideways scrolling */}
          <div className="lg:hidden space-y-4">
            {filtered.map(deal => {
              const rawDeal = deals.find(d => d.id === deal.id);
              return (
                <div key={deal.id}>
                  <DealCard deal={deal} attached={deal.dealStatus === "Pending approval" && (!!deal.returnNote || (access.canApproveDeal && !!rawDeal))}
                    onOpen={rawDeal ? () => setDetailDeal({ view: deal, raw: rawDeal }) : undefined}
                    onEdit={access.canManage && deal.dealStatus !== "Pending approval" ? () => setEditDeal(rawDeal ?? null) : undefined}
                    onDelete={access.canManage ? () => setDeleteTarget(deal) : undefined} />
                  {deal.dealStatus === "Pending approval" && access.canApproveDeal && rawDeal && (
                    <div className="flex flex-wrap items-center gap-2 rounded-b-xl border border-t-0 border-orange-200 bg-orange-50 px-5 py-3 dark:border-orange-800 dark:bg-orange-950/30">
                      <AlertCircle className="h-4 w-4 shrink-0 text-orange-700 dark:text-orange-300" aria-hidden />
                      <span className="flex-1 text-sm text-orange-700 dark:text-orange-300">Submitted by {rawDeal.createdByName}</span>
                      <Button size="sm" variant="outline" onClick={() => setReturnDealObj(rawDeal)}><RotateCcw className="h-3.5 w-3.5" aria-hidden /> Return</Button>
                      <Button size="sm" onClick={() => setApproveDealObj(rawDeal)}><CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Approve</Button>
                    </div>
                  )}
                  {deal.dealStatus === "Pending approval" && deal.returnNote && (
                    <div className="rounded-b-xl border border-t-0 border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                      <span className="font-medium">Manager note: </span>{deal.returnNote}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {showForm && access.canManage && (
        <DealForm creator={{ id: identity.employeeId, name: identity.employeeName }} onSave={() => { refresh(); setShowForm(false); }} onClose={() => setShowForm(false)} />
      )}
      {editDeal && access.canManage && (
        <DealForm editDeal={editDeal} creator={{ id: identity.employeeId, name: identity.employeeName }} onSave={() => { refresh(); setEditDeal(null); }} onClose={() => setEditDeal(null)} />
      )}
      {approveDealObj && (
        <ApproveDealModal deal={approveDealObj} onSave={() => { refresh(); setApproveDealObj(null); }} onClose={() => setApproveDealObj(null)} />
      )}
      {returnDealObj && (
        <ReturnDealModal deal={returnDealObj} onSave={() => { refresh(); setReturnDealObj(null); }} onClose={() => setReturnDealObj(null)} />
      )}
      {detailDeal && (
        <DealDetailSheet deal={detailDeal.view} rawDeal={detailDeal.raw} open={true} onClose={() => setDetailDeal(null)} />
      )}
      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
        title="Delete this deal?"
        description={deleteTarget ? `${deleteTarget.clientName} · ${deleteTarget.projectName}. The deal and its commission split are removed from this browser and no longer count toward sales targets. This cannot be undone.` : undefined}
        confirmLabel="Delete deal"
        onConfirm={() => { if (deleteTarget) { deleteDeal(deleteTarget.id); refresh(); } }}
      />
    </div>
  );
}
