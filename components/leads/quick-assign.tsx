"use client";

import { useState } from "react";
import { ArrowLeftRight, Check, CheckCircle2, Search, UserPlus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Lead, LeadsIdentity, assignLead } from "@/lib/leads-store";
import { LeadAsk, LeadAskResponse } from "@/lib/lead-ask-store";
import { loadEmployees } from "@/lib/employees-store";

interface QuickAssignProps {
  mode: "assign" | "reassign";
  leads: Lead[];
  identity: LeadsIdentity;
  activeAsk: LeadAsk | null;
  onDone: () => void;
  onClose: () => void;
}

export function QuickAssignModal({ mode, leads, identity, activeAsk, onDone, onClose }: QuickAssignProps) {
  const isReassign = mode === "reassign";
  const [agentId, setAgentId]         = useState("");
  const [selectedLeadIds, setSelectedLeadIds] = useState<Set<string>>(new Set());
  const [leadSearch, setLeadSearch]   = useState("");

  const salesAgents = loadEmployees().filter(e => e.role === "Broker" && e.status !== "Inactive");
  const readyAgentIds = new Set(activeAsk ? activeAsk.responses.filter((r: LeadAskResponse) => r.answer === "ready").map((r: LeadAskResponse) => r.employeeId) : []);
  const sortedAgents = [...salesAgents].sort((a, b) => (readyAgentIds.has(b.id) ? 1 : 0) - (readyAgentIds.has(a.id) ? 1 : 0));
  const selectedAgent = salesAgents.find(e => e.id === agentId);

  const leadPool = isReassign
    ? leads.filter(l => !!l.assignedToId && l.assignedToId !== agentId)
    : leads.filter(l => !l.assignedToId);
  const filtered = leadPool.filter(l =>
    !leadSearch ||
    l.clientName.toLowerCase().includes(leadSearch.toLowerCase()) ||
    l.clientNumber.includes(leadSearch)
  );
  const allSel = filtered.length > 0 && filtered.every(l => selectedLeadIds.has(l.id));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="bg-gradient-to-br from-brand-700 to-brand-800 px-6 py-5 flex items-center gap-3 shrink-0">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-white/15">
            {isReassign ? <ArrowLeftRight className="h-5 w-5 text-white" /> : <UserPlus className="h-5 w-5 text-white" />}
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-300">{isReassign ? "Reassign" : "Assign"} Leads</p>
            <h2 className="text-lg font-bold text-white">
              {isReassign
                ? `${leadPool.length} assigned lead${leadPool.length !== 1 ? "s" : ""}`
                : `${leadPool.length} unassigned lead${leadPool.length !== 1 ? "s" : ""}`}
            </h2>
          </div>
          <button onClick={onClose} className="ml-auto text-white/60 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {isReassign ? "Reassign to" : "Assign to"}
              {readyAgentIds.size > 0 && <span className="ml-2 text-emerald-500">{readyAgentIds.size} ready from Lead Ask</span>}
            </label>
            <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto pr-1">
              {sortedAgents.map(e => (
                <button key={e.id} onClick={() => { setAgentId(e.id); setSelectedLeadIds(new Set()); }}
                  className={cn("flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition",
                    agentId === e.id
                      ? "border-brand-700 bg-brand-700 text-white"
                      : readyAgentIds.has(e.id)
                        ? "border-emerald-400 bg-emerald-50 text-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-300 hover:border-emerald-500"
                        : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-brand-700"
                  )}>
                  {agentId === e.id ? <Check className="h-3.5 w-3.5 shrink-0" /> : readyAgentIds.has(e.id) ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" /> : null}
                  <span className="truncate font-medium"><bdi>{e.name}</bdi></span>
                  {readyAgentIds.has(e.id) && agentId !== e.id && <span className="ml-auto shrink-0 text-[10px] font-bold text-emerald-600">READY</span>}
                </button>
              ))}
            </div>
          </div>

          {isReassign && !agentId ? (
            <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-6 text-center">
              <ArrowLeftRight className="mx-auto mb-2 h-6 w-6 text-slate-300" />
              <p className="text-sm text-slate-400">Select an agent above to see their leads</p>
            </div>
          ) : null}

          {(!isReassign || agentId) && (
            <div>
              <div className="mb-2 flex items-center gap-2">
                <div className="flex flex-1 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5">
                  <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <input value={leadSearch} onChange={e => { setLeadSearch(e.target.value); setSelectedLeadIds(new Set()); }}
                    placeholder="Search by name or phone…"
                    className="flex-1 bg-transparent text-xs text-slate-700 dark:text-slate-200 placeholder:text-slate-400 outline-none" />
                </div>
                <span className="text-xs text-slate-400 shrink-0">{filtered.length}</span>
                <button onClick={() => setSelectedLeadIds(allSel ? new Set() : new Set(filtered.map(l => l.id)))}
                  className="text-xs font-semibold text-brand-700 dark:text-brand-300 hover:underline whitespace-nowrap">
                  {allSel ? "Deselect all" : "Select all"}
                </button>
              </div>
              {filtered.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-6 text-center text-sm text-slate-400">
                  {leadPool.length === 0
                    ? (isReassign ? "No assigned leads." : "No unassigned leads.")
                    : "No leads match your search."}
                </p>
              ) : (
                <div className="rounded-xl border border-brand-100 dark:border-slate-700 divide-y divide-brand-100 dark:divide-slate-700 max-h-56 overflow-y-auto">
                  {filtered.map(l => (
                    <label key={l.id} className="flex items-center gap-3 px-4 py-2.5 cursor-pointer hover:bg-brand-50 dark:hover:bg-brand-800">
                      <input type="checkbox"
                        checked={selectedLeadIds.has(l.id)}
                        onChange={ev => setSelectedLeadIds(prev => {
                          const next = new Set(prev);
                          if (ev.target.checked) next.add(l.id); else next.delete(l.id);
                          return next;
                        })}
                        className="accent-brand-700" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-white"><bdi>{l.clientName}</bdi></p>
                        <p className="truncate text-xs text-slate-400">
                          {l.status} · {l.interestType}
                          {isReassign && l.assignedToName && <span className="ml-1 text-amber-500">· {l.assignedToName}</span>}
                        </p>
                      </div>
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="border-t border-brand-100 dark:border-slate-800 px-6 py-4 flex justify-between items-center shrink-0">
          <p className="text-xs text-slate-400">{selectedLeadIds.size} lead{selectedLeadIds.size !== 1 ? "s" : ""} selected</p>
          <div className="flex gap-2">
            <button onClick={onClose}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">
              Cancel
            </button>
            <button
              disabled={!agentId || selectedLeadIds.size === 0}
              onClick={() => {
                selectedLeadIds.forEach(leadId => {
                  assignLead(leadId, agentId, selectedAgent!.name, identity.employeeId, identity.employeeName, readyAgentIds.has(agentId));
                });
                onDone();
                onClose();
              }}
              className="flex items-center gap-2 rounded-xl bg-brand-700 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-50 disabled:cursor-not-allowed transition">
              {isReassign ? <ArrowLeftRight className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
              {isReassign ? "Reassign" : "Assign"} {selectedLeadIds.size > 0 ? selectedLeadIds.size : ""} lead{selectedLeadIds.size !== 1 ? "s" : ""}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
