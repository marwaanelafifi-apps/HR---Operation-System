"use client";

import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { addAdjustment, addExtraTask } from "@/lib/crm-store";
import { todayISO } from "@/lib/format";
import { type Employee } from "@/lib/employees-store";

const inputCls = "w-full rounded-xl border border-border bg-surface-card px-4 py-2.5 text-sm text-primary placeholder:text-muted focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/20";
const labelCls = "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-muted";

const AMOUNTS: { v: number; label: string }[] = [
  { v: 0, label: "None" },
  { v: 0.25, label: "¼ day" },
  { v: 0.5, label: "0.5 day" },
  { v: 1, label: "1 day" },
  { v: 2, label: "2 days" },
  { v: 3, label: "3 days" },
];

export function AssignTaskModal({ emp, defaultDate, onClose }: { emp: Employee; defaultDate: string; onClose: () => void }) {
  const [date, setDate] = useState(defaultDate);
  const [task, setTask] = useState("");
  const [reason, setReason] = useState("");
  const [deduction, setDeduction] = useState<number>(0);
  const [bonus, setBonus] = useState<number>(0);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  const hasTask = task.trim().length > 0;
  const hasReason = reason.trim().length > 0;
  const hasAdjustment = deduction > 0 || bonus > 0;

  // Must have at least ONE action (task or adjustment). Adjustment-only requires a reason.
  const canSubmit = (hasTask || hasAdjustment) && !(hasAdjustment && !hasTask && !hasReason);

  function handleSubmit() {
    if (!canSubmit) return;
    const t = task.trim();
    const r = reason.trim();

    if (hasTask) {
      addExtraTask({
        targetEmployeeId: emp.id,
        targetEmployeeName: emp.name,
        assignedDate: date,
        note: t,
        createdBy: "Manager",
        deductionDays: 0,
      });
    }
    if (deduction > 0) {
      addAdjustment({ employeeId: emp.id, employeeName: emp.name, date, kind: "deduction", days: deduction, note: r, createdBy: "Manager" });
    }
    if (bonus > 0) {
      addAdjustment({ employeeId: emp.id, employeeName: emp.name, date, kind: "bonus", days: bonus, note: r, createdBy: "Manager" });
    }
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="w-full max-w-lg rounded-2xl border border-border bg-surface-card shadow-lg">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h2 className="text-lg font-semibold text-primary">Extra Task · Deduction · Bonus — {emp.name}</h2>
          <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg text-muted transition hover:bg-brand-25"><X className="h-4 w-4" /></button>
        </div>
        <div className="space-y-4 p-6">
          <div>
            <label className={labelCls}>Date</label>
            <DatePicker value={date} onChange={setDate} max={todayISO()} />
          </div>
          <div>
            <label className={labelCls}>
              Task description <span className="text-muted">(optional — fill to assign an extra task)</span>
            </label>
            <textarea rows={2} value={task} onChange={e => setTask(e.target.value)}
              placeholder="e.g. Follow up with the client about the proposal…"
              className={`${inputCls} resize-none`} />
          </div>
          <div>
            <label className={labelCls}>
              Reason for deduction / bonus{" "}
              {hasAdjustment && !hasTask && !hasReason
                ? <span className="text-rose-500">* required</span>
                : <span className="text-muted">(optional{hasAdjustment && hasTask ? " — defaults to the task text" : ""})</span>}
            </label>
            <textarea rows={2} value={reason} onChange={e => setReason(e.target.value)}
              placeholder="e.g. Missed check-in · exceeded monthly target · etc."
              className={`${inputCls} resize-none`} />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Deduction</label>
              <div className="grid grid-cols-3 gap-1.5">
                {AMOUNTS.map(({ v, label }) => (
                  <label key={v} className={`flex cursor-pointer items-center justify-center rounded-xl border p-2.5 text-sm font-semibold transition ${deduction === v ? "border-rose-400 bg-rose-50 text-rose-600 dark:border-rose-700 dark:bg-rose-950 dark:text-rose-300" : "border-border text-secondary hover:border-rose-200"}`}>
                    <input type="radio" name="deduction" value={v} checked={deduction === v} onChange={() => setDeduction(v)} className="sr-only" />
                    {label}
                  </label>
                ))}
              </div>
              {deduction > 0 && <p className="mt-1.5 text-xs text-rose-500">Appears in finance & calendar.</p>}
            </div>
            <div>
              <label className={labelCls}>Bonus</label>
              <div className="grid grid-cols-3 gap-1.5">
                {AMOUNTS.map(({ v, label }) => (
                  <label key={v} className={`flex cursor-pointer items-center justify-center rounded-xl border p-2.5 text-sm font-semibold transition ${bonus === v ? "border-emerald-400 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "border-border text-secondary hover:border-emerald-200"}`}>
                    <input type="radio" name="bonus" value={v} checked={bonus === v} onChange={() => setBonus(v)} className="sr-only" />
                    {label}
                  </label>
                ))}
              </div>
              {bonus > 0 && <p className="mt-1.5 text-xs text-emerald-600">Appears in finance & calendar.</p>}
            </div>
          </div>

          <div className="flex justify-end gap-3 border-t border-border pt-4">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button onClick={handleSubmit} disabled={!canSubmit}>
              <Check className="h-4 w-4" /> Save
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
