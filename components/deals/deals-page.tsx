"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, FileText, Plus, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  const tiles: { label: string; value: string | number; color: string }[] = [
    { label: "Active Deals", value: active.length, color: "text-slate-900 dark:text-white" },
    { label: "Reservations", value: active.filter(d => d.dealStatus === "Reservation").length, color: "text-amber-700 dark:text-amber-400" },
    ...(access.commissions === "full" ? [
      { label: "Total Revenue", value: fmtEGP(stats.totalRevenue), color: "text-brand-700 dark:text-brand-300" },
      { label: "Company Net", value: fmtEGP(stats.totalCompanyNet), color: "text-emerald-700 dark:text-emerald-400" },
    ] : access.commissions === "own-line" ? [
      { label: "My Commission", value: fmtEGP(active.reduce((sum, d) => sum + (d.myCommission ?? 0), 0)), color: "text-brand-700 dark:text-brand-300" },
    ] : [
      { label: "Paid", value: active.filter(d => d.dealStatus === "Paid").length, color: "text-emerald-700 dark:text-emerald-400" },
    ]),
  ];

  return (
    <div className="pb-10">
      <header className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-brand-700 dark:text-brand-300">Management</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-[-0.03em] text-slate-950 dark:text-white sm:text-4xl">Deals</h1>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">Track won deals, commission splits, and revenue.</p>
      </header>

      <div className={cn("mb-6 grid grid-cols-2 gap-3", tiles.length === 4 ? "sm:grid-cols-4" : "sm:grid-cols-3")}>
        {tiles.map(({ label, value, color }) => (
          <div key={label} className="rounded-2xl border border-brand-100 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
            <p className={cn("mt-1.5 text-xl font-bold", color)}>{value}</p>
          </div>
        ))}
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <input value={searchQ} onChange={e => setSearchQ(e.target.value)}
          placeholder="Search client, project, developer…"
          className="flex-1 max-w-xs rounded-xl border border-brand-100 bg-white px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" />
        <select value={filterStatus} onChange={e => setFilterStatus(e.target.value as typeof filterStatus)}
          className="rounded-xl border border-brand-100 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
          <option value="All">All statuses</option>
          {access.canApproveDeal && <option value="Pending approval">Pending approval</option>}
          <option value="Reservation">Reservation</option>
          <option value="Contract">Contract</option>
          <option value="Paid">Paid</option>
          <option value="Cancelled">Cancelled</option>
        </select>
        <select value={filterEmp} onChange={e => setFilterEmp(e.target.value)}
          className="rounded-xl border border-brand-100 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
          <option value="all">All People</option>
          {Array.from(
            new Map(myDeals.flatMap(d => d.parties).filter(p => p.employeeId).map(p => [p.employeeId, p.employeeName]))
          ).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <span className="text-sm text-slate-400">{visible.length} deal{visible.length !== 1 && "s"}</span>
        {access.canManage && (
          <Button onClick={() => setShowForm(true)} className="ml-auto bg-brand-700 hover:bg-brand-800 text-white">
            <Plus className="h-4 w-4" /> New Deal
          </Button>
        )}
      </div>

      {visible.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-brand-100 bg-white p-12 text-center dark:border-slate-700 dark:bg-slate-900">
          <FileText className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="text-slate-400">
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
