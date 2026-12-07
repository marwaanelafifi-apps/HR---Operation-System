"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, FileText, Plus, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { StatTile } from "@/components/ui/stat-tile";
import { Toolbar, ToolbarSearch, ToolbarFilter } from "@/components/ui/toolbar";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { StatusPill } from "@/components/ui/status-pill";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";
import {
  deleteDeal, loadDeals, dealStats,
  type Deal, type DealStatus,
} from "@/lib/deals-store";
import { loadLeads } from "@/lib/leads-store";
import { useIdentity } from "@/components/identity-context";
import { dealsAccessFor, visibleDealsFor, type DealView } from "@/lib/deals-access";
import { fmtEGPFull as fmtEGP, fmtDateGB, todayISO } from "@/lib/format";
import { DealCard } from "./deal-card";
import { DealForm } from "./deal-form";
import { ApproveDealModal, ReturnDealModal } from "./approve-deal";
import { DealDetailSheet } from "./deal-detail";

type SortKey = "clientName" | "projectName" | "dealStatus" | "unitPrice" | "reservationDate";
type PeriodFilter = "all" | "this-month" | "last-month" | "this-quarter" | "this-year";

function sortDeals(deals: DealView[], key: SortKey, dir: "asc" | "desc"): DealView[] {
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

function inPeriod(deal: DealView, period: PeriodFilter): boolean {
  if (period === "all") return true;
  const dateStr = deal.contractDate || deal.reservationDate;
  if (!dateStr) return false;
  const d = new Date(dateStr);
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth();
  if (period === "this-month")   return d.getFullYear() === y && d.getMonth() === m;
  if (period === "last-month")   { const lm = m === 0 ? 11 : m - 1, ly = m === 0 ? y - 1 : y; return d.getFullYear() === ly && d.getMonth() === lm; }
  if (period === "this-quarter") { const q = Math.floor(m / 3); return d.getFullYear() === y && Math.floor(d.getMonth() / 3) === q; }
  if (period === "this-year")    return d.getFullYear() === y;
  return true;
}

export function DealsWorkspace() {
  const identity = useIdentity();
  const access   = dealsAccessFor(identity.employeeRole);
  const [deals, setDeals]               = useState<Deal[]>([]);
  const [showForm, setShowForm]         = useState(false);
  const [editDeal, setEditDeal]         = useState<Deal | null>(null);
  const [approveDealObj, setApproveDealObj] = useState<Deal | null>(null);
  const [returnDealObj,  setReturnDealObj]  = useState<Deal | null>(null);
  const [detailDeal, setDetailDeal]     = useState<{ view: DealView; raw: Deal } | null>(null);
  const [filterStatus, setFilterStatus] = useState<DealStatus | "All">("All");
  const [filterEmp, setFilterEmp]       = useState("all");
  const [filterPeriod, setFilterPeriod] = useState<PeriodFilter>("all");
  const [quickPending, setQuickPending] = useState(false);
  const [searchQ, setSearchQ]           = useState("");
  const [sortKey, setSortKey]           = useState<SortKey>("reservationDate");
  const [sortDir, setSortDir]           = useState<"asc" | "desc">("desc");

  useEffect(() => { refresh(); }, []);
  function refresh() { setDeals(loadDeals()); }

  function toggleSort(key: SortKey) {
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
      .filter(d => inPeriod(d, filterPeriod))
      .filter(d => !searchQ || d.clientName.toLowerCase().includes(searchQ.toLowerCase()) || d.projectName.toLowerCase().includes(searchQ.toLowerCase()) || d.developerName.toLowerCase().includes(searchQ.toLowerCase())),
    sortKey, sortDir,
  );

  const active = myDeals.filter(d => d.dealStatus !== "Cancelled");
  const stats  = dealStats(deals.filter(d => d.dealStatus !== "Cancelled"));
  const tiles: { label: string; value: string | number; tone: "default" | "warning" | "info" | "success" | "brand" }[] = [
    { label: "Active Deals", value: active.length, tone: "default" },
    { label: "Reservations", value: active.filter(d => d.dealStatus === "Reservation").length, tone: "warning" },
    ...(access.commissions === "full" ? [
      { label: "Total Revenue", value: fmtEGP(stats.totalRevenue), tone: "brand" as const },
      { label: "Company Net", value: fmtEGP(stats.totalCompanyNet), tone: "success" as const },
    ] : access.commissions === "own-line" ? [
      { label: "My Commission", value: fmtEGP(active.reduce((sum, d) => sum + (d.myCommission ?? 0), 0)), tone: "brand" as const },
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

  const peopleOptions = [
    { value: "all", label: "All People" },
    ...Array.from(new Map(myDeals.flatMap(d => d.parties).filter(p => p.employeeId).map(p => [p.employeeId, p.employeeName]))).map(([id, name]) => ({ value: id, label: name })),
  ];

  const periodOptions = [
    { value: "all", label: "All time" },
    { value: "this-month", label: "This month" },
    { value: "last-month", label: "Last month" },
    { value: "this-quarter", label: "This quarter" },
    { value: "this-year", label: "This year" },
  ];

  const pendingCount = myDeals.filter(d => d.dealStatus === "Pending approval").length;

  function SortIcon({ col }: { col: SortKey }) {
    if (sortKey !== col) return <span className="ml-1 opacity-30">↕</span>;
    return <span className="ml-1">{sortDir === "asc" ? "↑" : "↓"}</span>;
  }

  return (
    <div className="pb-10">
      <PageHeader
        title="Deals"
        description="Track won deals, commission splits, and revenue."
        actions={access.canManage ? (
          <Button onClick={() => setShowForm(true)} className="bg-brand-700 hover:bg-brand-800 text-white">
            <Plus className="h-4 w-4" /> New Deal
          </Button>
        ) : undefined}
      />

      <div className={cn("mb-6 grid grid-cols-2 gap-3", tiles.length === 4 ? "sm:grid-cols-4" : "sm:grid-cols-3")}>
        {tiles.map(({ label, value, tone }) => (
          <StatTile key={label} label={label} value={value} tone={tone} />
        ))}
      </div>

      {/* Quick filter: Pending approval */}
      {access.canApproveDeal && pendingCount > 0 && (
        <div className="mb-4 flex flex-wrap gap-2">
          <button onClick={() => setQuickPending(v => !v)}
            className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition",
              quickPending ? "border-orange-500 bg-orange-500 text-white" : "border-orange-300 bg-orange-50 text-orange-700 hover:bg-orange-100 dark:border-orange-700/50 dark:bg-orange-500/10 dark:text-orange-400")}>
            <AlertCircle className="h-3.5 w-3.5" />
            Pending approval
            <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] leading-none", quickPending ? "bg-white/20" : "bg-orange-200 dark:bg-orange-500/20")}>{pendingCount}</span>
          </button>
        </div>
      )}

      <Toolbar className="mb-5">
        <ToolbarSearch value={searchQ} onChange={setSearchQ} placeholder="Search client, project, developer…" className="flex-1 max-w-xs" />
        <ToolbarFilter value={filterStatus} onChange={v => setFilterStatus(v as typeof filterStatus)} options={statusOptions} />
        <ToolbarFilter value={filterEmp} onChange={setFilterEmp} options={peopleOptions} />
        <ToolbarFilter value={filterPeriod} onChange={v => setFilterPeriod(v as PeriodFilter)} options={periodOptions} />
        <span className="ml-auto text-sm text-muted">{filtered.length} deal{filtered.length !== 1 && "s"}</span>
      </Toolbar>

      {filtered.length === 0 ? (
        <EmptyState
          title={quickPending ? "No pending deals" : "No deals found"}
          description={access.canManage ? "Create one from a won lead or use the button above." : "Deals you are part of will appear here."}
          action={access.canManage ? <Button size="sm" onClick={() => setShowForm(true)}>New Deal</Button> : undefined}
        />
      ) : (
        <>
          {/* Desktop table */}
          <div className="mb-4 hidden sm:block rounded-2xl border border-border bg-surface-card overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="cursor-pointer select-none" onClick={() => toggleSort("clientName")}>Client <SortIcon col="clientName" /></TableHead>
                  <TableHead className="cursor-pointer select-none" onClick={() => toggleSort("projectName")}>Project <SortIcon col="projectName" /></TableHead>
                  <TableHead className="cursor-pointer select-none" onClick={() => toggleSort("dealStatus")}>Status <SortIcon col="dealStatus" /></TableHead>
                  <TableHead className="cursor-pointer select-none" onClick={() => toggleSort("unitPrice")}>Price <SortIcon col="unitPrice" /></TableHead>
                  {access.commissions === "full" && <TableHead>Dev. Commission</TableHead>}
                  {access.commissions === "full" && <TableHead>Company Net</TableHead>}
                  {access.commissions === "own-line" && <TableHead>My Commission</TableHead>}
                  <TableHead className="cursor-pointer select-none" onClick={() => toggleSort("reservationDate")}>Date <SortIcon col="reservationDate" /></TableHead>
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
                        <p className="font-medium text-primary">{deal.projectName}</p>
                        <p className="text-xs text-muted">{deal.developerName}</p>
                      </TableCell>
                      <TableCell><StatusPill status={deal.dealStatus} /></TableCell>
                      <TableCell className="tabular-nums text-sm font-medium text-primary">{fmtEGP(deal.unitPrice)}</TableCell>
                      {access.commissions === "full" && <TableCell className="tabular-nums text-sm text-brand-700 dark:text-brand-300">{deal.developerCommissionAmount !== null ? fmtEGP(deal.developerCommissionAmount) : "—"}</TableCell>}
                      {access.commissions === "full" && <TableCell className={cn("tabular-nums text-sm font-semibold", (deal.companyNet ?? 0) >= 0 ? "text-success-700 dark:text-success-500" : "text-danger-500")}>{deal.companyNet !== null ? fmtEGP(deal.companyNet) : "—"}</TableCell>}
                      {access.commissions === "own-line" && <TableCell className="tabular-nums text-sm text-brand-700 dark:text-brand-300">{deal.myCommission !== null ? fmtEGP(deal.myCommission) : "—"}</TableCell>}
                      <TableCell className="text-xs text-muted">{fmtDateGB(deal.contractDate || deal.reservationDate || "")}</TableCell>
                      <TableCell className="text-right" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          {deal.dealStatus === "Pending approval" && access.canApproveDeal && rawDeal && (
                            <>
                              <button onClick={e => { e.stopPropagation(); setReturnDealObj(rawDeal); }} className="rounded-lg border border-amber-300 bg-white px-2 py-1 text-xs font-medium text-amber-700 hover:bg-amber-50 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-300">
                                <RotateCcw className="inline h-3 w-3" /> Return
                              </button>
                              <button onClick={e => { e.stopPropagation(); setApproveDealObj(rawDeal); }} className="rounded-lg border border-emerald-300 bg-white px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-300">
                                <CheckCircle2 className="inline h-3 w-3" /> Approve
                              </button>
                            </>
                          )}
                          {access.canManage && deal.dealStatus !== "Pending approval" && rawDeal && (
                            <button onClick={e => { e.stopPropagation(); setEditDeal(rawDeal); }} className="rounded-lg border border-border px-2 py-1 text-xs text-muted hover:border-brand-700 hover:text-brand-700">Edit</button>
                          )}
                          {access.canManage && rawDeal && (
                            <button onClick={e => { e.stopPropagation(); deleteDeal(deal.id); refresh(); }} className="rounded-lg border border-border px-2 py-1 text-xs text-muted hover:border-danger-500 hover:text-danger-500">Del</button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          {/* Mobile cards */}
          <div className="sm:hidden space-y-4">
            {filtered.map(deal => {
              const rawDeal = deals.find(d => d.id === deal.id);
              return (
                <div key={deal.id}>
                  <DealCard deal={deal}
                    onEdit={access.canManage && deal.dealStatus !== "Pending approval" ? () => setEditDeal(rawDeal ?? null) : undefined}
                    onDelete={access.canManage ? () => { deleteDeal(deal.id); refresh(); } : undefined} />
                  {deal.dealStatus === "Pending approval" && access.canApproveDeal && rawDeal && (
                    <div className="mt-1 flex items-center gap-2 rounded-b-2xl border border-t-0 border-orange-200 bg-orange-50 px-5 py-3 dark:border-orange-800 dark:bg-orange-950/30">
                      <AlertCircle className="h-4 w-4 shrink-0 text-orange-500" />
                      <span className="flex-1 text-sm text-orange-700 dark:text-orange-300">Submitted by {rawDeal.createdByName}</span>
                      <button onClick={() => setReturnDealObj(rawDeal)} className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-700 hover:bg-amber-50 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-300"><RotateCcw className="inline h-3.5 w-3.5" /> Return</button>
                      <button onClick={() => setApproveDealObj(rawDeal)} className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-300"><CheckCircle2 className="inline h-3.5 w-3.5" /> Approve</button>
                    </div>
                  )}
                  {deal.dealStatus === "Pending approval" && deal.returnNote && (
                    <div className="mt-1 rounded-b-2xl border border-t-0 border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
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
    </div>
  );
}
