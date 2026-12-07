"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, FileText, Plus, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { StatTile } from "@/components/ui/stat-tile";
import { Toolbar, ToolbarSearch, ToolbarFilter } from "@/components/ui/toolbar";
import { cn } from "@/lib/utils";
import {
  deleteDeal, loadDeals, dealStats,
  type Deal, type DealStatus,
} from "@/lib/deals-store";
import { loadLeads } from "@/lib/leads-store";
import { useIdentity } from "@/components/identity-context";
import { dealsAccessFor, visibleDealsFor } from "@/lib/deals-access";
import { fmtEGPFull as fmtEGP } from "@/lib/format";
import { DealCard } from "./deal-card";
import { DealForm } from "./deal-form";
import { ApproveDealModal, ReturnDealModal } from "./approve-deal";

export function DealsWorkspace() {
  const identity = useIdentity();
  const access = dealsAccessFor(identity.employeeRole);
  const [deals, setDeals]           = useState<Deal[]>([]);
  const [showForm, setShowForm]     = useState(false);
  const [editDeal, setEditDeal]     = useState<Deal | null>(null);
  const [approveDealObj, setApproveDealObj] = useState<Deal | null>(null);
  const [returnDealObj,  setReturnDealObj]  = useState<Deal | null>(null);
  const [filterStatus, setFilterStatus] = useState<DealStatus | "All">("All");
  const [filterEmp, setFilterEmp]       = useState("all");
  const [searchQ, setSearchQ]           = useState("");

  useEffect(() => { refresh(); }, []);
  function refresh() { setDeals(loadDeals()); }

  const submittedLeadIds = new Set(
    access.scope === "marketeer" ? loadLeads().filter(l => l.submittedById === identity.employeeId).map(l => l.id) : [],
  );
  const myDeals = visibleDealsFor(deals, { employeeId: identity.employeeId, role: identity.employeeRole }, submittedLeadIds);

  const visible = myDeals
    .filter(d => filterStatus === "All" || d.dealStatus === filterStatus)
    .filter(d => filterEmp === "all" || d.parties.some(p => p.employeeId === filterEmp))
    .filter(d => !searchQ || d.clientName.toLowerCase().includes(searchQ.toLowerCase()) || d.projectName.toLowerCase().includes(searchQ.toLowerCase()) || d.developerName.toLowerCase().includes(searchQ.toLowerCase()));

  const active = myDeals.filter(d => d.dealStatus !== "Cancelled");
  const stats = dealStats(deals.filter(d => d.dealStatus !== "Cancelled"));
  const tiles: { label: string; value: string | number }[] = [
    { label: "Active Deals", value: active.length },
    { label: "Reservations", value: active.filter(d => d.dealStatus === "Reservation").length },
    ...(access.commissions === "full" ? [
      { label: "Total Revenue", value: fmtEGP(stats.totalRevenue) },
      { label: "Company Net", value: fmtEGP(stats.totalCompanyNet) },
    ] : access.commissions === "own-line" ? [
      { label: "My Commission", value: fmtEGP(active.reduce((sum, d) => sum + (d.myCommission ?? 0), 0)) },
    ] : [
      { label: "Paid", value: active.filter(d => d.dealStatus === "Paid").length },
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
    ...Array.from(
      new Map(myDeals.flatMap(d => d.parties).filter(p => p.employeeId).map(p => [p.employeeId, p.employeeName]))
    ).map(([id, name]) => ({ value: id, label: name })),
  ];

  const toneMap: Record<string, "default" | "warning" | "info" | "success" | "brand"> = {
    "Active Deals": "default",
    "Reservations": "warning",
    "Total Revenue": "brand",
    "Company Net": "success",
    "My Commission": "brand",
    "Paid": "success",
  };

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
        {tiles.map(({ label, value }) => (
          <StatTile key={label} label={label} value={value} tone={toneMap[label] ?? "default"} />
        ))}
      </div>

      <Toolbar className="mb-5">
        <ToolbarSearch
          value={searchQ}
          onChange={setSearchQ}
          placeholder="Search client, project, developer…"
          className="flex-1 max-w-xs"
        />
        <ToolbarFilter
          value={filterStatus}
          onChange={v => setFilterStatus(v as typeof filterStatus)}
          options={statusOptions}
        />
        <ToolbarFilter
          value={filterEmp}
          onChange={setFilterEmp}
          options={peopleOptions}
        />
        <span className="ml-auto text-sm text-muted">{visible.length} deal{visible.length !== 1 && "s"}</span>
      </Toolbar>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border bg-surface-card p-12 text-center">
          <FileText className="mx-auto mb-3 h-10 w-10 text-muted" />
          <p className="text-muted">
            {access.canManage ? "No deals yet. Create one from a won lead or use the button above." : "No deals to show yet. Deals you are part of will appear here."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {visible.map(deal => {
            const rawDeal = deals.find(d => d.id === deal.id);
            return (
              <div key={deal.id}>
                <DealCard deal={deal}
                  onEdit={access.canManage && deal.dealStatus !== "Pending approval" ? () => setEditDeal(rawDeal ?? null) : undefined}
                  onDelete={access.canManage ? () => { deleteDeal(deal.id); refresh(); } : undefined} />
                {deal.dealStatus === "Pending approval" && access.canApproveDeal && rawDeal && (
                  <div className="mt-1 flex items-center gap-2 rounded-b-2xl border border-t-0 border-orange-200 bg-orange-50 px-5 py-3 dark:border-orange-800 dark:bg-orange-950/30">
                    <AlertCircle className="h-4 w-4 shrink-0 text-orange-500" />
                    <span className="flex-1 text-sm text-orange-700 dark:text-orange-300">
                      Submitted by {rawDeal.createdByName} — awaiting your review
                    </span>
                    <button onClick={() => setReturnDealObj(rawDeal)} className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-700 hover:bg-amber-50 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-300 dark:hover:bg-amber-950/40">
                      <RotateCcw className="inline h-3.5 w-3.5" /> Return
                    </button>
                    <button onClick={() => setApproveDealObj(rawDeal)} className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 dark:border-emerald-700 dark:bg-slate-900 dark:text-emerald-300 dark:hover:bg-emerald-950/40">
                      <CheckCircle2 className="inline h-3.5 w-3.5" /> Approve
                    </button>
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
      )}

      {showForm && access.canManage && (
        <DealForm
          creator={{ id: identity.employeeId, name: identity.employeeName }}
          onSave={() => { refresh(); setShowForm(false); }}
          onClose={() => setShowForm(false)} />
      )}
      {editDeal && access.canManage && (
        <DealForm
          editDeal={editDeal}
          creator={{ id: identity.employeeId, name: identity.employeeName }}
          onSave={() => { refresh(); setEditDeal(null); }}
          onClose={() => setEditDeal(null)} />
      )}
      {approveDealObj && (
        <ApproveDealModal
          deal={approveDealObj}
          onSave={() => { refresh(); setApproveDealObj(null); }}
          onClose={() => setApproveDealObj(null)} />
      )}
      {returnDealObj && (
        <ReturnDealModal
          deal={returnDealObj}
          onSave={() => { refresh(); setReturnDealObj(null); }}
          onClose={() => setReturnDealObj(null)} />
      )}
    </div>
  );
}
