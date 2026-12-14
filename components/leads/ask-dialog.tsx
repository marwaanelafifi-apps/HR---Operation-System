"use client";

import { useState } from "react";
import { Megaphone, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { LeadsIdentity } from "@/lib/leads-store";
import { addLeadAsk } from "@/lib/lead-ask-store";
import { loadEmployees } from "@/lib/employees-store";

interface AskSalesDialogProps {
  identity: LeadsIdentity;
  onSent: () => void;
  onClose: () => void;
}

export function AskSalesDialog({ identity, onSent, onClose }: AskSalesDialogProps) {
  const [message, setMessage]       = useState("");
  const [targetMode, setTargetMode] = useState<"all" | "select">("all");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const brokers = loadEmployees().filter(e => e.role === "Broker" && e.status !== "Inactive");

  function send() {
    if (!message.trim()) return;
    if (targetMode === "select" && selectedIds.size === 0) return;
    addLeadAsk({
      message: message.trim(),
      targetIds: targetMode === "all" ? "all" : Array.from(selectedIds),
      createdById: identity.employeeId,
      createdByName: identity.employeeName,
      createdAt: new Date().toISOString(),
    });
    onSent();
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 shadow-2xl overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="bg-gradient-to-br from-brand-700 to-brand-800 px-6 py-6 flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-white/15">
            <Megaphone className="h-5 w-5 text-white" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-300">Lead Ask</p>
            <h2 className="text-lg font-bold text-white">Ask Sales Team</h2>
          </div>
          <button onClick={onClose} className="ml-auto text-white/60 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Message to agents
            </label>
            <textarea rows={3} value={message} onChange={e => setMessage(e.target.value)}
              placeholder="e.g. We have 5 urgent fresh leads. Who is ready to take them now?"
              className="w-full resize-none rounded-xl border border-brand-100 dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none transition focus:border-brand-700 focus:ring-2 focus:ring-brand-700/20" />
          </div>

          <div>
            <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Who to ask
            </label>
            <div className="flex gap-2 mb-3">
              {(["all", "select"] as const).map(m => (
                <button key={m} onClick={() => setTargetMode(m)}
                  className={cn("flex-1 rounded-xl border py-2 text-sm font-medium transition",
                    targetMode === m
                      ? "border-brand-700 bg-brand-700 text-white"
                      : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-brand-700")}>
                  {m === "all" ? "All Sales Agents" : "Select Specific"}
                </button>
              ))}
            </div>
            {targetMode === "select" && (
              <div className="rounded-xl border border-brand-100 dark:border-slate-700 divide-y divide-brand-100 dark:divide-slate-700 max-h-48 overflow-y-auto">
                {brokers.map(e => (
                  <label key={e.id} className="flex items-center gap-3 px-4 py-2.5 cursor-pointer hover:bg-brand-50 dark:hover:bg-brand-800">
                    <input type="checkbox" checked={selectedIds.has(e.id)}
                      onChange={ev => setSelectedIds(prev => {
                        const next = new Set(prev);
                        if (ev.target.checked) next.add(e.id); else next.delete(e.id);
                        return next;
                      })}
                      className="accent-brand-700" />
                    <span className="text-sm text-slate-700 dark:text-slate-200"><bdi>{e.name}</bdi></span>
                    <span className="ml-auto text-xs text-slate-400">{e.role}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-1">
            <button onClick={onClose}
              className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">
              Cancel
            </button>
            <button disabled={!message.trim() || (targetMode === "select" && selectedIds.size === 0)}
              onClick={send}
              className="flex items-center gap-2 rounded-xl bg-brand-700 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-50 disabled:cursor-not-allowed transition">
              <Megaphone className="h-4 w-4" /> Send Ask
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
