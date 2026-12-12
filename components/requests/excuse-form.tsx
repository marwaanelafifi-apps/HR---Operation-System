"use client";

import { useEffect, useState } from "react";
import { useIdentity } from "@/components/identity-context";
import { DatePicker } from "@/components/ui/date-picker";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { daysInMonth, fmtDateGB, isoDate, parseLocalDate, timeLabel, todayISO } from "@/lib/format";
import { getHolidayName, isDayOff, loadWorkSchedule } from "@/lib/work-schedule";
import { addExcuse, getExcuseBalance, loadRequests, onRequestsChanged, type ExcuseRequest } from "@/lib/requests-store";
import { isOwnRecord } from "@/lib/request-owner-migration";
import { excuseDuration, excuseErrors, excuseMonth, missingList, type ExcuseForm as Form, type FormErrors } from "@/lib/my-requests";
import { RequestStatusPill } from "./request-pills";
import { ChoiceCard, RequestFormCard, SideCard, SubmittedNotice } from "./form-bits";

const LABELS: Record<keyof Form, string> = { date: "day", slot: "late or early", fromTime: "start time", toTime: "time range", reason: "reason" };
const blank = (): Form => ({ date: todayISO(), slot: "", fromTime: "", toTime: "", reason: "" });

/** Excuse from the 4-hour monthly balance: arrive late or leave early. */
export function ExcuseForm({ onHistory }: { onHistory: () => void }) {
  const { employeeId, employeeName } = useIdentity();
  const [form, setForm] = useState<Form>(blank);
  const [tried, setTried] = useState(false);
  const [sent, setSent] = useState<{ hours: number; left: number; when: string } | null>(null);
  const [balance, setBalance] = useState({ total: 4, used: 0, auto: 0 });
  const [mine, setMine] = useState<ExcuseRequest[]>([]);
  const today = todayISO();
  const { month, resets } = excuseMonth(today);

  useEffect(() => {
    const refresh = () => {
      const me = { employeeId, employeeName };
      const b = getExcuseBalance(me);
      setBalance({ total: b.totalHours, used: b.usedHours, auto: b.autoDeductedHours });
      setMine(loadRequests().excuses.filter(r => isOwnRecord(r, me) && r.date.slice(0, 7) === todayISO().slice(0, 7)));
    };
    refresh();
    return onRequestsChanged(refresh);
  }, [employeeId, employeeName]);

  const remaining = Math.max(0, balance.total - balance.used - balance.auto);
  const exhausted = remaining <= 0;
  const { hours } = excuseDuration(form.fromTime, form.toTime);
  // The hours are this month's: the day must be a working day of this month.
  const dayRule = { today, dayOff: (ds: string) => { const s = loadWorkSchedule(); return getHolidayName(ds, s) ?? (isDayOff(parseLocalDate(ds), s) ? "Day off" : null); } };
  const monthStart = `${today.slice(0, 7)}-01`;
  const monthEnd = isoDate(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, daysInMonth(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1));
  const errors: FormErrors<keyof Form> = tried ? excuseErrors(form, remaining, dayRule) : {};

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (exhausted || Object.keys(excuseErrors(form, remaining, dayRule)).length) return;
    addExcuse({ employeeId, employeeName, date: form.date, slot: form.slot as "Morning" | "Evening", fromTime: form.fromTime, toTime: form.toTime, reason: form.reason.trim(), hoursUsed: hours });
    setSent({ hours, left: remaining - hours, when: `${fmtDateGB(form.date)}, ${timeLabel(form.fromTime)} – ${timeLabel(form.toTime)}` });
  }

  if (sent) {
    return (
      <SubmittedNotice title="Excuse sent" onHistory={onHistory} onAnother={() => { setSent(null); setForm(blank()); setTried(false); }}>
        {sent.when} ({sent.hours} hour{sent.hours === 1 ? "" : "s"}). {sent.left} hour{sent.left === 1 ? "" : "s"} left in {month}.
      </SubmittedNotice>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <form id="excuse-form" onSubmit={submit} noValidate>
        <RequestFormCard id="excuse-form" title="Ask for an excuse" submitLabel="Send excuse" disabled={exhausted}
          description="Arrive late or leave early using your monthly excuse hours. Time is counted in half hours."
          missing={tried && !exhausted ? missingList(errors, LABELS) : undefined}>
          {exhausted && (
            <p className="rounded-md bg-danger-50 px-3 py-2 text-sm text-danger-700 dark:bg-rose-950 dark:text-rose-200">
              You have used all your excuse hours for {month}. They come back on {resets}. For something urgent, talk to HR or your manager.
            </p>
          )}
          <FormField label="Day" required error={errors.date}>
            <DatePicker value={form.date} onChange={v => setForm(f => ({ ...f, date: v }))} ariaLabel="Excuse day" disabled={exhausted} min={monthStart} max={monthEnd} />
          </FormField>
          <fieldset disabled={exhausted}>
            <legend className="text-sm font-medium text-primary">Late arrival or early departure<span className="ml-0.5 text-danger-500">*</span></legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              <ChoiceCard name="slot" value="Morning" checked={form.slot === "Morning"} onChange={() => setForm(f => ({ ...f, slot: "Morning" }))} title="Arrive late">Morning: you start later than your shift.</ChoiceCard>
              <ChoiceCard name="slot" value="Evening" checked={form.slot === "Evening"} onChange={() => setForm(f => ({ ...f, slot: "Evening" }))} title="Leave early">Evening: you leave before your shift ends.</ChoiceCard>
            </div>
            {errors.slot && <p className="mt-1.5 text-xs text-danger-700 dark:text-rose-300">{errors.slot}</p>}
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="From" htmlFor="ex-from" required>
              <Input id="ex-from" type="time" value={form.fromTime} onChange={e => setForm(f => ({ ...f, fromTime: e.target.value }))} disabled={exhausted} className="tabular-nums" />
            </FormField>
            <FormField label="To" htmlFor="ex-to" required error={errors.toTime}>
              <Input id="ex-to" type="time" value={form.toTime} min={form.fromTime || undefined} onChange={e => setForm(f => ({ ...f, toTime: e.target.value }))} disabled={exhausted} className="tabular-nums" />
            </FormField>
          </div>
          {hours > 0 && !errors.toTime && (
            <p className="text-sm text-secondary" aria-live="polite">
              {timeLabel(form.fromTime)} – {timeLabel(form.toTime)}: <span className="font-semibold tabular-nums text-primary">{hours} hour{hours === 1 ? "" : "s"}</span> from your balance ({remaining} left).
            </p>
          )}
          <FormField label="Reason" htmlFor="ex-reason" required error={errors.reason}>
            <Textarea id="ex-reason" rows={3} value={form.reason} onChange={e => setForm(f => ({ ...f, reason: e.target.value }))} placeholder="e.g. Doctor's appointment, in by 12:30 PM" dir="auto" disabled={exhausted} />
          </FormField>
        </RequestFormCard>
      </form>

      <SideCard title={`Excuse hours · ${month}`}>
        <div>
          <p><span className="text-2xl font-semibold tabular-nums text-primary">{remaining}</span> of {balance.total} hours left</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-brand-50 dark:bg-slate-800" role="progressbar" aria-label="Excuse hours left"
            aria-valuemin={0} aria-valuemax={balance.total} aria-valuenow={remaining}>
            <div className="h-full rounded-full bg-brand-700 dark:bg-brand-400" style={{ width: `${(remaining / balance.total) * 100}%` }} />
          </div>
          <p className="mt-2">{balance.used} used{balance.auto ? `, ${balance.auto} taken for late arrivals` : ""}. Resets on {resets}.</p>
        </div>
        <div>
          <h3 className="font-medium text-primary">This month</h3>
          {mine.length === 0 ? <p className="mt-1">No excuses yet.</p> : (
            <ul className="mt-2 divide-y divide-border">
              {mine.map(r => (
                <li key={r.id} className="flex items-start justify-between gap-2 py-2">
                  <span className="min-w-0">
                    <span className="block text-primary">{fmtDateGB(r.date)}{r.fromTime && r.toTime ? `, ${timeLabel(r.fromTime)} – ${timeLabel(r.toTime)}` : ""}</span>
                    <span className="block truncate">{r.isAutoDeducted ? "Late arrival (automatic)" : r.reason}</span>
                  </span>
                  <RequestStatusPill status={r.status} />
                </li>
              ))}
            </ul>
          )}
        </div>
      </SideCard>
    </div>
  );
}
