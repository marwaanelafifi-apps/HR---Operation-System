"use client";

import { useEffect, useState } from "react";
import { Check, Megaphone, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useIdentity } from "@/components/identity-context";
import { MANAGEMENT } from "@/lib/access";
import { assignLead, loadLeads, type Lead } from "@/lib/leads-store";
import { getActiveAsk, onLeadAsksChanged, type LeadAsk, type LeadAskResponse } from "@/lib/lead-ask-store";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";

const byUnassignedFirst = (a: Lead, b: Lead) => (a.assignedToId ? 1 : 0) - (b.assignedToId ? 1 : 0);

/**
 * Sales management only (Ops Admin is read-only in Leads; Finance has no Leads): when an agent
 * answers "ready" to the active Lead Ask, a banner offers to assign leads without leaving the page.
 * Rendered inside the shell's floating dock, so it never overlaps the chat button.
 */
export function LeadAskBanner({ hideBanner = false }: { hideBanner?: boolean }) {
  const identity = useIdentity();
  const isManager = (MANAGEMENT as readonly string[]).includes(identity.employeeRole);
  const [readyAsk, setReadyAsk] = useState<LeadAsk | null>(null);
  const [dismissedFor, setDismissedFor] = useState<string | null>(null);
  const [showAssign, setShowAssign] = useState(false);
  const [agent, setAgent] = useState<LeadAskResponse | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [leads, setLeads] = useState<Lead[]>([]);
  const [search, setSearch] = useState("");
  const [unassignedOnly, setUnassignedOnly] = useState(false);

  useEffect(() => {
    function refresh() {
      if (!isManager) { setReadyAsk(null); return; }
      const ask = getActiveAsk();
      const hasReady = ask && !ask.closed && ask.responses.some(r => r.answer === "ready");
      setReadyAsk(hasReady ? ask : null);
    }
    refresh();
    return onLeadAsksChanged(refresh);
  }, [isManager]);

  if (!readyAsk) return null;
  const readyAgents = readyAsk.responses.filter(r => r.answer === "ready");
  // Dismissal lasts until another agent answers "ready".
  const dismissKey = `${readyAsk.id}:${readyAgents.length}`;

  function openAssign() {
    setLeads(loadLeads().sort(byUnassignedFirst));
    setSelected(new Set());
    setSearch("");
    setUnassignedOnly(true);
    setAgent(readyAgents.length === 1 ? readyAgents[0] : null);
    setShowAssign(true);
  }

  const filtered = leads.filter(l => {
    if (unassignedOnly && l.assignedToId) return false;
    if (agent && l.assignedToId === agent.employeeId) return false; // already theirs
    if (!search) return true;
    return l.clientName.toLowerCase().includes(search.toLowerCase()) || l.clientNumber.includes(search);
  });
  const unassignedCount = leads.filter(l => !l.assignedToId).length;
  const allSelected = filtered.length > 0 && filtered.every(l => selected.has(l.id));

  function doAssign() {
    if (!agent || selected.size === 0) return;
    selected.forEach(id => assignLead(id, agent.employeeId, agent.employeeName, identity.employeeId, identity.employeeName, true));
    setSelected(new Set());
    setLeads(loadLeads().sort(byUnassignedFirst));
  }

  return (
    <>
      {dismissedFor !== dismissKey && !showAssign && !hideBanner && (
        <div role="status" className="flex w-[min(24rem,calc(100vw-2rem))] items-center gap-3 rounded-xl border border-success-500/40 bg-success-50 py-3 pl-4 pr-3 shadow-lg dark:border-emerald-700/60 dark:bg-emerald-950">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-success-700 text-white">
            <Megaphone aria-hidden className="h-4 w-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-success-700 dark:text-emerald-200">
              {readyAgents.length} agent{readyAgents.length !== 1 ? "s" : ""} ready for leads
            </p>
            <p className="truncate text-xs text-success-700 dark:text-emerald-300">{readyAgents.map(r => r.employeeName).join(", ")}</p>
          </div>
          <button type="button" onClick={openAssign} className="shrink-0 rounded-md bg-success-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors duration-fast hover:bg-emerald-800">
            Assign
          </button>
          <button type="button" onClick={() => setDismissedFor(dismissKey)} aria-label="Dismiss" className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-success-700 hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-900">
            <X aria-hidden className="h-4 w-4" />
          </button>
        </div>
      )}

      <Dialog open={showAssign} onOpenChange={setShowAssign}>
        <DialogContent className="max-w-md gap-0 overflow-hidden p-0 [&>button]:text-white [&>button]:opacity-80">
          <div className="bg-brand-800 px-5 py-4 pr-12">
            <DialogTitle className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-300">Lead Ask · Assign</DialogTitle>
            <DialogDescription className="mt-0.5 truncate text-sm font-semibold text-white"><bdi>{readyAsk.message}</bdi></DialogDescription>
          </div>

          <div className="border-b px-5 py-3">
            <p id="ready-agents-label" className="mb-2 text-xs font-semibold text-muted">Ready agents</p>
            <div role="group" aria-labelledby="ready-agents-label" className="flex flex-wrap gap-2">
              {readyAgents.map(r => {
                const on = agent?.employeeId === r.employeeId;
                return (
                  <button key={r.employeeId} type="button" aria-pressed={on}
                    onClick={() => { setAgent(r); setSelected(new Set()); }}
                    className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors duration-fast",
                      on ? "border-success-700 bg-success-700 text-white"
                         : "border-success-500/40 bg-success-50 text-success-700 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-300")}>
                    <Check aria-hidden className={cn("h-3 w-3", on ? "opacity-100" : "opacity-0")} />
                    {r.employeeName}
                  </button>
                );
              })}
            </div>
          </div>

          {!agent && readyAgents.length > 1 && (
            <p className="px-5 py-8 text-center text-sm text-muted">Select an agent above to pick leads.</p>
          )}

          {agent && (
            <div className="flex max-h-[18rem] flex-col">
              <div className="space-y-2 border-b px-5 py-2.5">
                <div className="flex gap-1.5">
                  {([false, true] as const).map(only => (
                    <button key={String(only)} type="button" aria-pressed={unassignedOnly === only}
                      onClick={() => { setUnassignedOnly(only); setSelected(new Set()); }}
                      className={cn("rounded-full px-3 py-1 text-xs font-semibold transition-colors duration-fast",
                        unassignedOnly === only ? "bg-brand-700 text-white" : "bg-slate-100 text-secondary hover:bg-slate-200 dark:bg-slate-800")}>
                      {only ? `Unassigned (${unassignedCount})` : `All leads (${leads.length})`}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input type="search" aria-label="Search leads by name or phone" placeholder="Search by name or phone…" value={search} onChange={e => setSearch(e.target.value)}
                    className="flex-1 rounded-md border bg-surface-page px-3 py-1.5 text-base text-primary outline-none focus:border-brand-600 sm:text-xs" />
                  <button type="button" onClick={() => {
                    const next = new Set(selected);
                    filtered.forEach(l => (allSelected ? next.delete(l.id) : next.add(l.id)));
                    setSelected(next);
                  }} className="shrink-0 whitespace-nowrap text-xs font-semibold text-link hover:underline">
                    {allSelected ? "Deselect all" : "Select all"}
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto px-3 py-2">
                {filtered.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted">No leads found</p>
                ) : (
                  <ul className="space-y-0.5">
                    {filtered.map(l => (
                      <li key={l.id}>
                        <label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 hover:bg-brand-25 dark:hover:bg-white/[0.05]">
                          <input type="checkbox" className="h-4 w-4 rounded accent-brand-700" checked={selected.has(l.id)}
                            onChange={e => { const next = new Set(selected); if (e.target.checked) next.add(l.id); else next.delete(l.id); setSelected(next); }} />
                          <span className="min-w-0 flex-1">
                            <span dir="auto" className="block truncate text-sm font-medium text-primary"><bdi>{l.clientName}</bdi></span>
                            <span className="block truncate text-xs text-muted">
                              {l.clientNumber} · {l.interestType} ·{" "}
                              {l.assignedToName ? <span className="text-warning-700 dark:text-amber-300"><bdi>{l.assignedToName}</bdi></span> : <span className="text-success-700 dark:text-emerald-300">Unassigned</span>}
                            </span>
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between border-t px-5 py-3">
            <button type="button" onClick={() => setShowAssign(false)} className="text-sm font-medium text-muted hover:text-primary">Close</button>
            <button type="button" onClick={doAssign} disabled={!agent || selected.size === 0}
              className="rounded-md bg-brand-700 px-4 py-1.5 text-sm font-semibold text-white transition-colors duration-fast hover:bg-brand-800 disabled:cursor-not-allowed disabled:opacity-40">
              Assign {selected.size > 0 ? `${selected.size} lead${selected.size !== 1 ? "s" : ""}` : "leads"}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
