"use client";

import { fmtDateGB, todayISO } from "@/lib/format";
import { useIdentity } from "@/components/identity-context";
import { useEffect, useState } from "react";
import { ArrowRight, Check, Clock3, AlertTriangle } from "lucide-react";
import { DatePicker } from "@/components/ui/date-picker";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { addExcuse, getExcuseBalance, loadRequests, onRequestsChanged, type ExcuseRequest } from "@/lib/requests-store";

type Slot = "Morning" | "Evening";
type FormState = "idle" | "submitting" | "submitted";

const MONTHLY_LIMIT = 4;

function timeToMins(t: string) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}
function minsToHours(m: number) {
  return Math.round(m / 30) * 0.5; // round to nearest 0.5h
}

export function ExcuseRequestForm() {
  const { employeeName } = useIdentity();
  const [state, setState] = useState<FormState>("idle");
  const [mine, setMine] = useState<ExcuseRequest[]>([]);
  const [balance, setBalance] = useState(4);

  useEffect(() => {
    const month = todayISO().slice(0, 7); // local month, not UTC
    const refresh = () => {
      setMine(loadRequests().excuses.filter(r => r.employeeName === employeeName && r.date.slice(0, 7) === month));
      const bal = getExcuseBalance(employeeName);
      setBalance(bal.totalHours - bal.usedHours - bal.autoDeductedHours);
    };
    refresh();
    return onRequestsChanged(refresh);
  }, [employeeName]);

  const balanceInfo = getExcuseBalance(employeeName);
  const [form, setForm] = useState({
    date: todayISO(),
    slot: "" as Slot | "",
    fromTime: "",
    toTime: "",
    reason: "",
  });

  const remaining = balance;
  const exhausted = remaining <= 0;

  // Derived hours from time range
  const durationMins = form.fromTime && form.toTime
    ? Math.max(0, timeToMins(form.toTime) - timeToMins(form.fromTime))
    : 0;
  const hoursUsed = Math.min(minsToHours(durationMins), remaining);
  const timeValid = durationMins > 0 && hoursUsed > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (exhausted || !form.slot || !timeValid) return;
    addExcuse({
      employeeName,
      date: form.date,
      slot: form.slot,
      fromTime: form.fromTime,
      toTime: form.toTime,
      reason: form.reason.trim(),
      hoursUsed,
    });
    setState("submitted");
  };

  if (state === "submitted") {
    return (
      <div className="rounded-3xl border border-brand-100 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-brand-50 dark:bg-brand-800">
          <Check className="h-7 w-7 text-brand-700 dark:text-brand-300" />
        </div>
        <h2 className="mt-4 text-xl font-semibold text-slate-950 dark:text-white">Excuse request submitted</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
          Your request for <b>{form.fromTime} – {form.toTime}</b> ({hoursUsed}h) has been submitted. You have <b>{Math.max(remaining - hoursUsed, 0).toFixed(1)}h</b> remaining this month.
        </p>
        <Button
          className="mt-6 bg-brand-700 text-white hover:bg-brand-800"
          onClick={() => { setState("idle"); setForm({ date: todayISO(), slot: "", fromTime: "", toTime: "", reason: "" }); }}
        >
          Submit another
        </Button>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      {/* Form */}
      <div className="rounded-3xl border border-brand-100 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-brand-100 px-6 py-5 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-950 dark:text-white">New excuse request</h2>
          <p className="mt-1 text-sm text-slate-500">Request flexible hours from your 4-hour monthly balance for late arrival (morning) or early departure (evening).</p>
        </div>

        {/* Balance bar */}
        <div className="border-b border-brand-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center justify-between text-sm">
            <span className="font-medium text-slate-700 dark:text-slate-300">Monthly excuse balance</span>
            <span className={`font-semibold ${remaining <= 0.5 ? "text-rose-600" : "text-brand-700 dark:text-brand-300"}`}>
              {remaining.toFixed(1)} / {MONTHLY_LIMIT} hrs remaining
            </span>
          </div>
          <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-brand-50 dark:bg-slate-800">
            <div
              className={`h-2 rounded-full transition-all ${remaining <= 0.5 ? "bg-rose-500" : "bg-brand-700"}`}
              style={{ width: `${(remaining / MONTHLY_LIMIT) * 100}%` }}
            />
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] text-slate-400">
            <span>{(balanceInfo.usedHours + balanceInfo.autoDeductedHours).toFixed(1)} hr{(balanceInfo.usedHours + balanceInfo.autoDeductedHours) !== 1 ? "s" : ""} used{balanceInfo.autoDeductedHours > 0 ? ` (${balanceInfo.autoDeductedHours.toFixed(1)} auto-deducted for delays)` : ""}</span>
            <span>Resets Dec 1</span>
          </div>
        </div>

        {exhausted && (
          <div className="mx-6 mt-5 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 dark:border-rose-900/60 dark:bg-rose-950/30">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
            <p className="text-xs leading-5 text-rose-800 dark:text-rose-200">
              You&apos;ve used all 4 excuse hours this month. Additional absences may result in a salary deduction. Contact HR or your manager if you have an urgent situation.
            </p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          <FormField label="Date" required>
            <DatePicker required value={form.date} onChange={v => setForm({ ...form, date: v })} />
          </FormField>

          <div>
            <p className="mb-2.5 text-sm font-medium text-slate-700 dark:text-slate-300">
              Time slot <span className="text-rose-500">*</span>
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {(["Morning", "Evening"] as Slot[]).map(slot => (
                <label
                  key={slot}
                  className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition ${
                    form.slot === slot
                      ? "border-brand-700 bg-brand-50 dark:border-brand-300 dark:bg-brand-800"
                      : "border-brand-100 hover:border-brand-700/40 dark:border-slate-700"
                  }`}
                >
                  <input
                    type="radio"
                    name="slot"
                    value={slot}
                    required
                    checked={form.slot === slot}
                    onChange={() => setForm({ ...form, slot })}
                    className="mt-0.5 accent-brand-700"
                  />
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{slot}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {slot === "Morning" ? "Late arrival — shift starts later" : "Early departure — leaves before shift ends"}
                    </p>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* Time range */}
          <div>
            <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-300">
              Time <span className="text-rose-500">*</span>
            </p>
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <label className="mb-1 block text-xs text-slate-500">From</label>
                <input
                  required
                  type="time"
                  value={form.fromTime}
                  onChange={e => setForm({ ...form, fromTime: e.target.value })}
                  className="w-full rounded-xl border border-brand-100 bg-transparent px-3.5 py-2.5 text-sm outline-none transition focus:border-brand-700 dark:border-slate-700"
                />
              </div>
              <ArrowRight className="mt-5 h-4 w-4 shrink-0 text-slate-400" />
              <div className="flex-1">
                <label className="mb-1 block text-xs text-slate-500">To</label>
                <input
                  required
                  type="time"
                  value={form.toTime}
                  min={form.fromTime || undefined}
                  onChange={e => setForm({ ...form, toTime: e.target.value })}
                  className="w-full rounded-xl border border-brand-100 bg-transparent px-3.5 py-2.5 text-sm outline-none transition focus:border-brand-700 dark:border-slate-700"
                />
              </div>
            </div>
            {timeValid && (
              <p className="mt-1.5 text-xs text-brand-700 dark:text-brand-300">
                Duration: <span className="font-semibold">{hoursUsed}h</span> will be deducted from your monthly balance ({remaining.toFixed(1)}h remaining)
              </p>
            )}
            {form.fromTime && form.toTime && durationMins <= 0 && (
              <p className="mt-1.5 text-xs text-rose-500">End time must be after start time</p>
            )}
          </div>

          <FormField label="Reason" required>
            <textarea
              required
              rows={3}
              value={form.reason}
              onChange={e => setForm({ ...form, reason: e.target.value })}
              placeholder="e.g. Doctor appointment — will arrive by 12:30 PM."
              className="resize-none"
            />
          </FormField>

          <div className="flex items-start gap-3 rounded-2xl border border-brand-100 bg-brand-25 px-4 py-3 dark:border-slate-800 dark:bg-slate-800">
            <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-brand-400" />
            <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">
              Your request deducts the specified hours from your 4-hour monthly balance. Any unused balance resets on the 1st of each month. Late check-ins also auto-deduct delays.
            </p>
          </div>

          <div className="flex justify-end pt-1">
            <Button
              type="submit"
              disabled={state === "submitting" || exhausted || !timeValid}
              className="bg-brand-700 text-white hover:bg-brand-800 disabled:opacity-60"
            >
              {state === "submitting" ? "Submitting…" : "Submit request"}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </form>
      </div>

      {/* Sidebar: this month's requests */}
      <div className="space-y-4">
        <div className="rounded-3xl border border-brand-100 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-brand-100 px-5 py-4 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-950 dark:text-white">My requests this month</h3>
          </div>
          <div className="divide-y divide-brand-100 dark:divide-slate-800">
            {mine.length === 0 ? (
              <p className="px-5 py-6 text-center text-sm text-slate-400">No requests yet this month.</p>
            ) : (
              mine.map(req => (
                <div key={req.id} className="flex items-start gap-3 px-5 py-4">
                  <div className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl ${req.slot === "Morning" ? "bg-amber-50 dark:bg-amber-950/40" : "bg-brand-50 dark:bg-brand-800/40"}`}>
                    <Clock3 className={`h-4 w-4 ${req.slot === "Morning" ? "text-amber-600" : "text-brand-700"}`} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{req.slot} slot</p>
                    <p className="text-xs text-slate-500">
                      {fmtDateGB(req.date)}
                      {req.fromTime && req.toTime && <> · {req.fromTime} – {req.toTime}</>}
                      {req.hoursUsed ? <> · {req.hoursUsed}h</> : null}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400 line-clamp-1">{req.reason}</p>
                  </div>
                  <StatusBadge status={req.status} />
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-brand-100 bg-brand-25 p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-semibold text-brand-700 dark:text-brand-300">November 2026</p>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <Stat label="Hours used" value={`${(balanceInfo.usedHours + balanceInfo.autoDeductedHours).toFixed(1)} / ${MONTHLY_LIMIT}`} />
            <Stat label="Remaining" value={`${remaining} hr${remaining !== 1 ? "s" : ""}`} accent={remaining <= 1} />
          </div>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="rounded-xl border border-brand-100 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`mt-1 text-lg font-semibold ${accent ? "text-rose-600" : "text-slate-900 dark:text-white"}`}>{value}</p>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { tone: "warning" | "success" | "danger"; label: string }> = {
    pending: { tone: "warning", label: "Pending" },
    approved: { tone: "success", label: "Approved" },
    rejected: { tone: "danger", label: "Rejected" },
  };
  const entry = map[status] ?? { tone: "warning" as const, label: status };
  return <Badge tone={entry.tone}>{entry.label}</Badge>;
}

function FormField({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
        {label}{required && <span className="ml-0.5 text-rose-500">*</span>}
      </span>
      <span className="block [&>input]:w-full [&>input]:rounded-xl [&>input]:border [&>input]:border-brand-100 [&>input]:bg-transparent [&>input]:px-3.5 [&>input]:py-2.5 [&>input]:text-sm [&>input]:outline-none [&>input]:transition [&>input]:focus:border-brand-700 [&>textarea]:w-full [&>textarea]:rounded-xl [&>textarea]:border [&>textarea]:border-brand-100 [&>textarea]:bg-transparent [&>textarea]:px-3.5 [&>textarea]:py-2.5 [&>textarea]:text-sm [&>textarea]:outline-none [&>textarea]:transition [&>textarea]:focus:border-brand-700 dark:[&>input]:border-slate-700 dark:[&>textarea]:border-slate-700">
        {children}
      </span>
    </label>
  );
}
