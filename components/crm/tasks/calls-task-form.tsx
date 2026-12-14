"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { addDailyTask, type CallsTaskData } from "@/lib/crm-store";
import { loadActions, loadLeads } from "@/lib/leads-store";
import { useIdentity } from "@/components/identity-context";
import { cn } from "@/lib/utils";
import { inputCls, labelCls } from "./task-form-styles";

export function CallsTaskForm({ date, onDone }: { date: string; onDone: () => void }) {
  const { employeeId: ME_ID, employeeName: ME_NAME } = useIdentity();
  const [fresh, setFresh] = useState("");
  const [old, setOld] = useState("");
  const startedAt = useRef(Date.now());
  const [delay, setDelay] = useState("");
  const [detectedCalls, setDetectedCalls] = useState<{
    leadId: string; clientName: string; actionType: string; category: "fresh" | "old" | "delay"; time: string;
  }[]>([]);

  useEffect(() => {
    const allActions = loadActions();
    const leads = loadLeads();
    const myCallActions = allActions.filter(a =>
      a.createdById === ME_ID &&
      a.createdAt.startsWith(date) &&
      (a.actionType === "No Answer" || a.actionType === "No Answer At All" ||
       a.actionType === "Follow up" || a.actionType === "Follow up to meeting"),
    );
    if (myCallActions.length === 0) return;

    let freshCount = 0, oldCount = 0, delayCount = 0;
    const detailList: typeof detectedCalls = [];

    myCallActions.forEach(a => {
      const lead = leads.find(l => l.id === a.leadId);
      if (!lead) return;
      const priorActions = allActions
        .filter(x => x.leadId === a.leadId && new Date(x.createdAt) < new Date(a.createdAt))
        .sort((x, y) => new Date(y.createdAt).getTime() - new Date(x.createdAt).getTime());
      let category: "fresh" | "old" | "delay";
      if (priorActions.length === 0) {
        category = "fresh"; freshCount++;
      } else {
        const lastPrior = priorActions[0];
        if (lastPrior.stageDate && new Date(lastPrior.stageDate) < new Date(a.createdAt)) {
          category = "delay"; delayCount++;
        } else {
          category = "old"; oldCount++;
        }
      }
      detailList.push({
        leadId: lead.id, clientName: lead.clientName, actionType: a.actionType, category,
        time: new Date(a.createdAt).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit", hour12: false }),
      });
    });

    setDetectedCalls(detailList.sort((a, b) => b.time.localeCompare(a.time)));
    setFresh(String(freshCount));
    setOld(String(oldCount));
    setDelay(String(delayCount));
  }, [date, ME_ID]);

  const freshN = parseInt(fresh) || 0;
  const oldN = parseInt(old) || 0;
  const delayN = parseInt(delay) || 0;
  const total = freshN + oldN + delayN;
  const canSubmit = fresh !== "" && old !== "" && delay !== "";

  function handleSubmit() {
    if (!canSubmit) return;
    const data: CallsTaskData = { freshCalls: freshN, oldCalls: oldN, delayCalls: delayN };
    addDailyTask({ employeeId: ME_ID, employeeName: ME_NAME, date, taskType: "calls", data, durationSeconds: Math.round((Date.now() - startedAt.current) / 1000) });
    onDone();
  }

  const catStyles: Record<"fresh" | "old" | "delay", string> = {
    fresh: "bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300",
    old:   "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
    delay: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
  };

  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-500 dark:text-slate-400">
        {detectedCalls.length > 0
          ? `Auto-filled from ${detectedCalls.length} CRM action${detectedCalls.length > 1 ? "s" : ""} today. Review and confirm.`
          : "Log your call activity for today by category."}
      </p>
      {detectedCalls.length > 0 && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 dark:border-emerald-900/40 dark:bg-emerald-950/30">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">Detected from CRM actions</p>
          <ul className="max-h-40 space-y-1 overflow-y-auto text-xs">
            {detectedCalls.map((c, i) => (
              <li key={i} className="flex items-center gap-2 rounded-md bg-white/60 px-2 py-1 dark:bg-slate-900/40">
                <span className="font-mono text-[10px] text-slate-400">{c.time}</span>
                <span className="font-medium text-slate-800 dark:text-slate-100"><bdi>{c.clientName}</bdi></span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-600 dark:text-slate-300">{c.actionType}</span>
                <span className={cn("ml-auto rounded-full px-1.5 py-0.5 text-[10px] font-semibold capitalize", catStyles[c.category])}>{c.category}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Fresh Calls", val: fresh, setter: setFresh, desc: "New leads called today" },
          { label: "Old Calls", val: old, setter: setOld, desc: "Previous leads followed up" },
          { label: "Delay Calls", val: delay, setter: setDelay, desc: "Overdue follow-ups" },
        ].map(({ label, val, setter, desc }) => (
          <div key={label} className="rounded-2xl border border-brand-100 bg-brand-25 p-4 dark:border-slate-700 dark:bg-slate-800">
            <label className={labelCls}>{label} *</label>
            <input type="number" min="0" value={val} onChange={e => setter(e.target.value)} placeholder="0" className={inputCls} />
            <p className="mt-1.5 text-xs text-slate-400">{desc}</p>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2 rounded-xl border border-brand-100 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-900">
        <Phone className="h-4 w-4 text-brand-700" />
        <span className="text-sm text-slate-600 dark:text-slate-300">Total calls today:</span>
        <span className="ml-auto text-lg font-semibold text-slate-900 dark:text-white">{total}</span>
      </div>
      <div className="flex justify-end gap-3 border-t border-border pt-4">
        <Button variant="outline" onClick={onDone}>Cancel</Button>
        <Button onClick={handleSubmit} disabled={!canSubmit}>
          <Check className="h-4 w-4" /> Mark Complete
        </Button>
      </div>
    </div>
  );
}
