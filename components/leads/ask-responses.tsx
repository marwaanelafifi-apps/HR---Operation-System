"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Megaphone, Search, UserPlus, X, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { Lead, LeadsIdentity, assignLead } from "@/lib/leads-store";
import { LeadAsk, LeadAskResponse, closeLeadAsk } from "@/lib/lead-ask-store";
import { loadEmployees } from "@/lib/employees-store";

interface AskResponsesPanelProps {
  activeAsk: LeadAsk;
  leads: Lead[];
  identity: LeadsIdentity;
  onDone: () => void;
  onClose: () => void;
}

export function AskResponsesPanel({ activeAsk, leads, identity, onDone, onClose }: AskResponsesPanelProps) {
  const [assignAgent, setAssignAgent]   = useState<{ id: string; name: string } | null>(null);
  const [assignLeadIds, setAssignLeadIds] = useState<Set<string>>(new Set());
  const [leadSearch, setLeadSearch]     = useState("");
  const [leadFilter, setLeadFilter]     = useState<"all" | "unassigned">("unassigned");

  const brokers  = loadEmployees().filter(e => e.role === "Broker" && e.status !== "Inactive");
  const targeted = activeAsk.targetIds === "all"
    ? brokers
    : brokers.filter(e => (activeAsk.targetIds as string[]).includes(e.id));
  const readyIds    = new Set(activeAsk.responses.filter((r: LeadAskResponse) => r.answer === "ready").map((r: LeadAskResponse) => r.employeeId));
  const notReadyIds = new Set(activeAsk.responses.filter((r: LeadAskResponse) => r.answer === "not_ready").map((r: LeadAskResponse) => r.employeeId));

  // sub-panel lead pool
  const leadPool = leadFilter === "unassigned" ? leads.filter(l => !l.assignedToId) : leads;
  const filtered = leadPool.filter(l =>
    !leadSearch ||
    l.clientName.toLowerCase().includes(leadSearch.toLowerCase()) ||
    l.clientNumber.includes(leadSearch)
  );
  const unassignedCount = leads.filter(l => !l.assignedToId).length;
  const allSel = filtered.length > 0 && filtered.every(l => assignLeadIds.has(l.id));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        {/* header */}
        <div className="bg-gradient-to-br from-brand-700 to-brand-800 px-6 py-5 flex items-start gap-3 shrink-0">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-white/15 shrink-0">
            <Megaphone className="h-5 w-5 text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-300">Lead Ask · Responses</p>
            <p className="mt-0.5 text-sm text-white/80 truncate"><bdi>{activeAsk.message}</bdi></p>
          </div>
          <button onClick={onClose} className="text-white/60 hover:text-white shrink-0">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* response list */}
        <div className="overflow-y-auto flex-1">
          <div className="divide-y divide-brand-100 dark:divide-slate-800">
            {targeted.map(e => {
              const isReady    = readyIds.has(e.id);
              const isNotReady = notReadyIds.has(e.id);
              return (
                <div key={e.id} className="flex items-center gap-3 px-5 py-3.5">
                  <div className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-bold",
                    isReady    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                    : isNotReady ? "bg-slate-100 text-slate-500 dark:bg-slate-800"
                    : "bg-amber-50 text-amber-600 dark:bg-amber-900/20 dark:text-amber-400")}>
                    {isReady    ? <CheckCircle2 className="h-5 w-5" />
                     : isNotReady ? <XCircle className="h-5 w-5" />
                     : <Loader2 className="h-4 w-4 animate-spin" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white truncate"><bdi>{e.name}</bdi></p>
                    <p className={cn("text-xs font-medium",
                      isReady    ? "text-emerald-600 dark:text-emerald-400"
                      : isNotReady ? "text-slate-400"
                      : "text-amber-500 dark:text-amber-400")}>
                      {isReady ? "Ready — waiting for leads" : isNotReady ? "Not ready right now" : "Waiting for response…"}
                    </p>
                  </div>
                  {isReady && (
                    <button onClick={() => { setAssignAgent({ id: e.id, name: e.name }); setAssignLeadIds(new Set()); }}
                      className="flex items-center gap-1.5 rounded-xl bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800 transition shrink-0">
                      <UserPlus className="h-3.5 w-3.5" /> Assign leads
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* footer */}
        <div className="border-t border-brand-100 dark:border-slate-800 px-5 py-3.5 flex justify-between items-center shrink-0">
          <p className="text-xs text-slate-400">
            {readyIds.size} ready · {notReadyIds.size} not ready · {targeted.length - readyIds.size - notReadyIds.size} waiting
          </p>
          <button onClick={() => { closeLeadAsk(activeAsk.id); onClose(); }}
            className="rounded-xl border border-rose-200 dark:border-rose-800 px-3 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/20 transition">
            Close ask
          </button>
        </div>

        {/* quick assign sub-panel */}
        {assignAgent && (
          <div className="border-t border-brand-100 dark:border-slate-800 bg-brand-25 dark:bg-slate-950 p-5">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Assign leads → <span className="text-brand-700 dark:text-brand-300"><bdi>{assignAgent.name}</bdi></span>
              </p>
              <button onClick={() => { setAssignAgent(null); setAssignLeadIds(new Set()); setLeadSearch(""); }}
                className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
            </div>
            <div className="mb-2 flex gap-1.5">
              <button onClick={() => { setLeadFilter("all"); setAssignLeadIds(new Set()); }}
                className={cn("rounded-full px-3 py-1 text-[11px] font-semibold transition",
                  leadFilter === "all" ? "bg-brand-700 text-white" : "bg-white text-slate-500 border border-slate-200 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400")}>
                All leads ({leads.length})
              </button>
              <button onClick={() => { setLeadFilter("unassigned"); setAssignLeadIds(new Set()); }}
                className={cn("rounded-full px-3 py-1 text-[11px] font-semibold transition",
                  leadFilter === "unassigned" ? "bg-emerald-500 text-white" : "bg-white text-slate-500 border border-slate-200 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400")}>
                Unassigned ({unassignedCount})
              </button>
            </div>
            <div className="mb-2 flex items-center gap-2">
              <div className="flex flex-1 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5">
                <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                <input value={leadSearch} onChange={e => { setLeadSearch(e.target.value); setAssignLeadIds(new Set()); }}
                  placeholder="Search by name or phone…"
                  className="flex-1 bg-transparent text-xs text-slate-700 dark:text-slate-200 placeholder:text-slate-400 outline-none" />
              </div>
              <button onClick={() => setAssignLeadIds(allSel ? new Set() : new Set(filtered.map(l => l.id)))}
                className="text-xs font-semibold text-brand-700 dark:text-brand-300 hover:underline whitespace-nowrap">
                {allSel ? "Deselect all" : "Select all"}
              </button>
            </div>
            {filtered.length === 0 ? (
              <p className="text-xs text-slate-400 py-2 text-center">No leads match.</p>
            ) : (
              <div className="rounded-xl border border-brand-100 dark:border-slate-700 divide-y divide-brand-100 dark:divide-slate-700 max-h-44 overflow-y-auto bg-white dark:bg-slate-900">
                {filtered.map(l => (
                  <label key={l.id} className="flex items-center gap-3 px-4 py-2.5 cursor-pointer hover:bg-brand-50 dark:hover:bg-brand-800">
                    <input type="checkbox" checked={assignLeadIds.has(l.id)}
                      onChange={ev => setAssignLeadIds(prev => {
                        const next = new Set(prev);
                        if (ev.target.checked) next.add(l.id); else next.delete(l.id);
                        return next;
                      })}
                      className="accent-brand-700" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-white"><bdi>{l.clientName}</bdi></p>
                      <p className="truncate text-xs text-slate-400">
                        {l.status} · {l.interestType}
                        {l.assignedToName
                          ? <span className="ml-1 text-amber-500">· {l.assignedToName}</span>
                          : <span className="ml-1 text-emerald-500">· Unassigned</span>}
                      </p>
                    </div>
                  </label>
                ))}
              </div>
            )}
            <div className="mt-3 flex justify-end">
              <button disabled={assignLeadIds.size === 0}
                onClick={() => {
                  assignLeadIds.forEach(leadId => {
                    assignLead(leadId, assignAgent.id, assignAgent.name, identity.employeeId, identity.employeeName, true);
                  });
                  onDone();
                  setAssignAgent(null);
                  setAssignLeadIds(new Set());
                  setLeadSearch("");
                }}
                className="flex items-center gap-2 rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-50 disabled:cursor-not-allowed transition">
                <UserPlus className="h-4 w-4" />
                Assign {assignLeadIds.size > 0 ? assignLeadIds.size : ""} lead{assignLeadIds.size !== 1 ? "s" : ""}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
