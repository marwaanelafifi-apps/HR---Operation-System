"use client";

import { useEffect, useState } from "react";
import { useIdentity } from "@/components/identity-context";
import { DatePicker } from "@/components/ui/date-picker";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fmtDateGB, parseLocalDate, timeLabel, todayISO } from "@/lib/format";
import { getHolidayName, isDayOff, loadWorkSchedule } from "@/lib/work-schedule";
import { addExcuse, excuseMinutesLeftFor, excusesOf, onRequestsChanged, type ExcuseRequest } from "@/lib/requests-store";
import { EXCUSE_ALLOWANCE_MIN, excuseMinutes, minutesLabel } from "@/lib/excuse-payroll";
import { onPayrollChanged } from "@/lib/payroll-store";
import { earliestPlannedExcuse, excuseDuration, excuseErrors, excuseMonth, missingList, type ExcuseForm as Form, type FormErrors } from "@/lib/my-requests";
import { RequestStatusPill } from "./request-pills";
import { ChoiceCard, RequestFormCard, SideCard, SubmittedNotice } from "./form-bits";

const LABELS: Record<keyof Form, string> = { date: "day", slot: "late or early", fromTime: "start time", toTime: "time range", reason: "reason" };
const blank = (): Form => ({ date: earliestPlannedExcuse(todayISO()), slot: "", fromTime: "", toTime: "", reason: "" });

/** Planned excuse from the 4-hour monthly allowance: arrive late or leave early on a later day. */
export function ExcuseForm({ onHistory }: { onHistory: () => void }) {
  const { employeeId, employeeName } = useIdentity();
  const [form, setForm] = useState<Form>(blank);
  const [tried, setTried] = useState(false);
  const [sent, setSent] = useState<{ minutes: number; left: number; when: string; month: string; auto: boolean } | null>(null);
  const [refusal, setRefusal] = useState("");
  const [, setTick] = useState(0);
  const [mine, setMine] = useState<ExcuseRequest[]>([]);
  const today = todayISO();
  const owner = { employeeId, employeeName };
  // The balance shown is the excuse day's month (a planned excuse for the 1st uses next month's hours).
  const balanceMonth = (form.date || earliestPlannedExcuse(today)).slice(0, 7);
  const { month, resets } = excuseMonth(`${balanceMonth}-01`);

  useEffect(() => {
    const refresh = () => {
      setMine(excusesOf({ employeeId, employeeName }));
      setTick(t => t + 1);
    };
    refresh();
    const a = onRequestsChanged(refresh);
    const b = onPayrollChanged(refresh);
    return () => { a(); b(); };
  }, [employeeId, employeeName]);

  const leftMin = excuseMinutesLeftFor(owner, balanceMonth);
  const usedMin = EXCUSE_ALLOWANCE_MIN - leftMin;
  const exhausted = leftMin <= 0;
  const { minutes } = excuseDuration(form.fromTime, form.toTime);
  const dayRule = { today, dayOff: (ds: string) => { const s = loadWorkSchedule(); return getHolidayName(ds, s) ?? (isDayOff(parseLocalDate(ds), s) ? "Day off" : null); } };
  const leftIn = (m: string) => excuseMinutesLeftFor(owner, m);
  const errors: FormErrors<keyof Form> = tried ? excuseErrors(form, leftIn, dayRule) : {};
  const monthList = mine.filter(r => r.date.slice(0, 7) === balanceMonth);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    setRefusal("");
    if (exhausted || Object.keys(excuseErrors(form, leftIn, dayRule)).length) return;
    const res = addExcuse({ employeeId, employeeName, date: form.date, slot: form.slot as "Morning" | "Evening", fromTime: form.fromTime, toTime: form.toTime, reason: form.reason.trim() });
    if (!res.ok) { setRefusal(res.reason); return; }
    setSent({ minutes, left: leftMin - minutes, month, auto: res.autoApproved, when: `${fmtDateGB(form.date)}, ${timeLabel(form.fromTime)} – ${timeLabel(form.toTime)}` });
  }

  if (sent) {
    return (
      <SubmittedNotice title="Excuse sent" onHistory={onHistory} onAnother={() => { setSent(null); setForm(blank()); setTried(false); }}>
        {sent.when} ({minutesLabel(sent.minutes)}). {sent.auto ? "Approved automatically (30 minutes or less)." : "HR decides; the time is held while it waits."} {minutesLabel(sent.left)} left in {sent.month}.
      </SubmittedNotice>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <form id="excuse-form" onSubmit={submit} noValidate>
        <RequestFormCard id="excuse-form" title="Ask for an excuse" submitLabel="Send excuse" disabled={exhausted}
          description="Plan a late arrival or early departure at least one day ahead. Time is counted in minutes from your 4 monthly hours."
          missing={tried && !exhausted ? missingList(errors, LABELS) : undefined}>
          {exhausted && (
            <p className="rounded-md bg-danger-50 px-3 py-2 text-sm text-danger-700 dark:bg-rose-950 dark:text-rose-200">
              You have no excuse time left for {month}. It comes back on {resets}. For something urgent, talk to HR or your manager.
            </p>
          )}
          {refusal && <p role="alert" className="rounded-md bg-danger-50 px-3 py-2 text-sm text-danger-700 dark:bg-rose-950 dark:text-rose-200">{refusal}</p>}
          <FormField label="Day" required error={errors.date}>
            <DatePicker value={form.date} onChange={v => setForm(f => ({ ...f, date: v }))} ariaLabel="Excuse day" min={earliestPlannedExcuse(today)} />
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
          {minutes > 0 && !errors.toTime && (
            <p className="text-sm text-secondary" aria-live="polite">
              {timeLabel(form.fromTime)} – {timeLabel(form.toTime)}: <span className="font-semibold tabular-nums text-primary">{minutesLabel(minutes)}</span> from {month} ({minutesLabel(leftMin)} left, {minutesLabel(Math.max(0, leftMin - minutes))} after).
            </p>
          )}
          <FormField label="Reason" htmlFor="ex-reason" required error={errors.reason}>
            <Textarea id="ex-reason" rows={3} value={form.reason} onChange={e => setForm(f => ({ ...f, reason: e.target.value }))} placeholder="e.g. Doctor's appointment, in by 12:30 PM" dir="auto" disabled={exhausted} />
          </FormField>
        </RequestFormCard>
      </form>

      <SideCard title={`Excuse time · ${month}`}>
        <div>
          <p><span className="text-2xl font-semibold tabular-nums text-primary">{minutesLabel(leftMin)}</span> of 4 h left</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-brand-50 dark:bg-slate-800" role="progressbar" aria-label="Excuse time left, in minutes"
            aria-valuemin={0} aria-valuemax={EXCUSE_ALLOWANCE_MIN} aria-valuenow={leftMin}>
            <div className="h-full rounded-full bg-brand-700 dark:bg-brand-400" style={{ width: `${(leftMin / EXCUSE_ALLOWANCE_MIN) * 100}%` }} />
          </div>
          <p className="mt-2">{minutesLabel(usedMin)} held by approved and waiting excuses (and month-end use). Resets on {resets}; unused time does not carry over.</p>
        </div>
        <div>
          <h3 className="font-medium text-primary">{month}</h3>
          {monthList.length === 0 ? <p className="mt-1">No excuses yet.</p> : (
            <ul className="mt-2 divide-y divide-border">
              {monthList.map(r => (
                <li key={r.id} className="flex items-start justify-between gap-2 py-2">
                  <span className="min-w-0">
                    <span className="block text-primary">{fmtDateGB(r.date)}{r.fromTime && r.toTime ? `, ${timeLabel(r.fromTime)} – ${timeLabel(r.toTime)}` : ""}</span>
                    <span className="block truncate">{minutesLabel(excuseMinutes(r))} · {r.reason}</span>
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
