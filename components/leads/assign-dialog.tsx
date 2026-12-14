"use client";

import { useState } from "react";
import { Search, UserPlus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Lead, LeadsIdentity,
  assignLead, updateLead, clearLeadActions,
} from "@/lib/leads-store";
import { nameInitials } from "@/lib/format";
import { loadEmployees } from "@/lib/employees-store";
import { avatarColor } from "./helpers";

export function AssignModal({ lead, identity, onDone, onClose }: { lead: Lead; identity: LeadsIdentity; onDone: () => void; onClose: () => void }) {
  const [employees] = useState(() => loadEmployees());
  const [toId, setToId]             = useState("");
  const [roleFilter, setRoleFilter] = useState("All");
  const [searchQ, setSearchQ]       = useState("");
  const [assignMode, setAssignMode] = useState<"fresh" | "same">("fresh");
  const [doClearHistory, setDoClearHistory] = useState(false);

  const isReassign = !!lead.assignedToId;
  const roles = ["All", ...Array.from(new Set(employees.filter(e => e.status !== "Inactive").map(e => e.role))).sort()];
  const pool = employees
    .filter(e => e.status !== "Inactive")
    .filter(e => roleFilter === "All" || e.role === roleFilter)
    .filter(e => !searchQ || e.name.toLowerCase().includes(searchQ.toLowerCase()) || e.role.toLowerCase().includes(searchQ.toLowerCase()));

  function handleAssign() {
    const emp = employees.find(e => e.id === toId);
    if (!emp) return;
    assignLead(lead.id, emp.id, emp.name, identity.employeeId, identity.employeeName);
    if (assignMode === "fresh") updateLead(lead.id, { status: "Fresh" });
    if (doClearHistory) clearLeadActions(lead.id);
    onDone(); onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="flex w-full max-w-lg flex-col rounded-2xl bg-white shadow-2xl dark:bg-slate-900 max-h-[90vh] overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-700">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-25 dark:bg-brand-900">
            <UserPlus className="h-4 w-4 text-brand-700 dark:text-brand-300" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{isReassign ? "Re-Assign Lead" : "Assign Lead"}</p>
            <p className="text-xs text-slate-400 truncate">{lead.clientName} · {lead.clientNumber}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-700">
            <X className="h-4 w-4 text-slate-400" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 border-b border-slate-100 p-4 dark:border-slate-700">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">Filter By Role</label>
            <select value={roleFilter} onChange={e => setRoleFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-700/30">
              {roles.map(r => <option key={r}>{r}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">Assign To</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input value={searchQ} onChange={e => setSearchQ(e.target.value)}
                placeholder="Search in team members"
                className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-700 placeholder-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-brand-700/30" />
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-2 py-2">
          {pool.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-400">No team members found</p>
          ) : pool.map(emp => (
            <button key={emp.id} onClick={() => setToId(emp.id)}
              className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
                toId === emp.id ? "bg-brand-25 dark:bg-brand-900/50" : "hover:bg-slate-50 dark:hover:bg-slate-800/50")}>
              <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white", avatarColor(emp.name))}>
                {nameInitials(emp.name)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-100"><bdi>{emp.name}</bdi></p>
                <p className="text-xs font-medium text-brand-700 dark:text-brand-300">{emp.role}</p>
              </div>
              <div className={cn("h-4 w-4 shrink-0 rounded-full border-2 transition-all",
                toId === emp.id ? "border-brand-700 bg-brand-700 dark:border-brand-300 dark:bg-brand-300" : "border-slate-200 dark:border-slate-600")} />
            </button>
          ))}
        </div>

        <div className="border-t border-slate-100 p-4 space-y-3 dark:border-slate-700">
          <div>
            <p className="mb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">Assign With</p>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setAssignMode("fresh")}
                className={cn("rounded-xl px-4 py-2 text-sm font-semibold transition", assignMode === "fresh" ? "bg-brand-700 text-white shadow-sm" : "border border-slate-200 text-slate-500 hover:border-brand-700 hover:text-brand-700 dark:border-slate-700 dark:text-slate-400")}>
                Fresh
              </button>
              <button onClick={() => setAssignMode("same")}
                className={cn("rounded-xl px-4 py-2 text-sm font-semibold transition", assignMode === "same" ? "bg-brand-700 text-white shadow-sm" : "border border-slate-200 text-slate-500 hover:border-brand-700 hover:text-brand-700 dark:border-slate-700 dark:text-slate-400")}>
                Same Stage
              </button>
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
            <input type="checkbox" checked={doClearHistory} onChange={e => setDoClearHistory(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-brand-700" />
            Clear History
          </label>
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
            <Button size="sm" disabled={!toId} onClick={handleAssign} className="bg-brand-700 hover:bg-brand-800 text-white">
              {isReassign ? "Re-Assign" : "Assign"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function BulkAssignModal({ leadIds, identity, onDone, onClose }: { leadIds: string[]; identity: LeadsIdentity; onDone: () => void; onClose: () => void }) {
  const [employees] = useState(() => loadEmployees());
  const [toId, setToId] = useState("");
  const assignable = employees.filter(e => e.status !== "Inactive");
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
        <h3 className="mb-1 text-sm font-semibold text-slate-800 dark:text-slate-100">Bulk Assign</h3>
        <p className="mb-1 text-xs text-slate-500">Assigning {leadIds.length} lead{leadIds.length !== 1 ? "s" : ""} to a single employee</p>
        <p className="mb-4 text-xs text-amber-600 dark:text-amber-400">Fresh leads will advance to New. All other statuses (Contacted, Qualified, Won) are preserved.</p>
        <select value={toId} onChange={e => setToId(e.target.value)}
          className="mb-4 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
          <option value="">Select employee…</option>
          {assignable.map(e => <option key={e.id} value={e.id}>{e.name} — {e.role}</option>)}
        </select>
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" disabled={!toId} onClick={() => {
            const emp = employees.find(e => e.id === toId);
            if (emp) {
              leadIds.forEach(id => assignLead(id, emp.id, emp.name, identity.employeeId, identity.employeeName));
              onDone();
              onClose();
            }
          }} className="bg-brand-700 hover:bg-brand-800 text-white">
            Assign {leadIds.length} lead{leadIds.length !== 1 ? "s" : ""}
          </Button>
        </div>
      </div>
    </div>
  );
}
