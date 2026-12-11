"use client";

import { useState } from "react";
import { Info, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { DAY_NAMES_FULL, formatDayHours, type DaySchedule, type DeductionRule, type SaturdayOffRule } from "@/lib/work-schedule";
import { lateLabel, type ScheduleEdits } from "@/lib/office-schedule-form";
import { cn } from "@/lib/utils";

const pad = (n: number) => String(n).padStart(2, "0");
const toTime = (h: number, m: number) => `${pad(h)}:${pad(m)}`;
function fromTime(val: string): { hour: number; minute: number } {
  const [h, m] = val.split(":").map(Number);
  return { hour: isNaN(h) ? 11 : h, minute: isNaN(m) ? 0 : m };
}

const SAT_RULES: { value: SaturdayOffRule; label: string }[] = [
  { value: "2nd_4th", label: "2nd and 4th Saturdays off" },
  { value: "1st_3rd", label: "1st and 3rd Saturdays off" },
  { value: "all", label: "Every Saturday off" },
  { value: "none", label: "No Saturdays off" },
];

const FRACTIONS = [{ v: 0.25, l: "¼ day" }, { v: 0.5, l: "½ day" }, { v: 0.75, l: "¾ day" }, { v: 1, l: "1 day" }];
const fractionLabel = (f: number) => FRACTIONS.find(x => x.v === f)?.l ?? `${f} day`;

/** Same label the old form stored with each rule (it assumes an 11:00 start; kept unchanged for consumers). */
function ruleLabel(r: Omit<DeductionRule, "label">): string {
  const h = Math.floor(11 + r.minutesLate / 60);
  const m = (11 * 60 + r.minutesLate) % 60;
  const ampm = h < 12 ? "AM" : "PM"; const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad(m)} ${ampm} — ${r.deductFraction >= 1 ? "1 day" : r.deductFraction >= 0.5 ? "½ day" : "¼ day"}`;
}

function Card({ id, title, description, children }: { id: string; title: string; description: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-lg border border-border bg-surface-card shadow-sm">
      <div className="border-b border-border px-4 py-3 sm:px-5">
        <h2 id={id} className="text-base font-semibold text-primary">{title}</h2>
        <p className="mt-0.5 max-w-[72ch] text-sm text-secondary">{description}</p>
      </div>
      {children}
    </section>
  );
}

/** Working hours, Saturday rule and late-arrival deductions (controlled; the tab saves them). */
export function ScheduleSections({ edits, set }: { edits: ScheduleEdits; set: (next: ScheduleEdits) => void }) {
  const [newRule, setNewRule] = useState<Omit<DeductionRule, "label">>({ minutesLate: 45, deductFraction: 0.75 });

  const updateDay = (dow: number, patch: Partial<DaySchedule>) =>
    set({ ...edits, days: { ...edits.days, [dow]: { ...edits.days[dow], ...patch } } });
  const setRules = (rules: DeductionRule[]) => set({ ...edits, deductionRules: [...rules].sort((a, b) => a.minutesLate - b.minutesLate) });
  const duplicate = edits.deductionRules.some(r => r.minutesLate === newRule.minutesLate);
  const canAdd = newRule.minutesLate > 0 && newRule.minutesLate <= 480 && !duplicate;

  return (
    <>
      <Card id="hours-heading" title="Working hours" description="Shift start and end for each day. Lateness is measured from the day's start time.">
        <ul className="divide-y divide-border">
          {[0, 1, 2, 3, 4, 5, 6].map(dow => {
            const day = edits.days[dow];
            const name = DAY_NAMES_FULL[dow];
            return (
              <li key={dow} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[9rem_9rem_1fr_1fr_6rem] sm:px-5">
                <span className="font-medium text-primary">{name}{dow === 6 && <span className="block text-xs font-normal text-muted">Follows the Saturday rule</span>}</span>
                <label className="flex items-center gap-2 justify-self-end text-sm text-secondary sm:justify-self-start">
                  <Switch checked={!day.isOff} onCheckedChange={c => updateDay(dow, { isOff: !c })} aria-label={`${name} is a working day`} />
                  {day.isOff ? "Day off" : "Working"}
                </label>
                <Input type="time" aria-label={`${name} start`} value={toTime(day.startHour, day.startMinute)} disabled={day.isOff}
                  onChange={e => { const t = fromTime(e.target.value); updateDay(dow, { startHour: t.hour, startMinute: t.minute }); }}
                  className="tabular-nums" />
                <Input type="time" aria-label={`${name} end`} value={toTime(day.endHour, day.endMinute)} disabled={day.isOff}
                  onChange={e => { const t = fromTime(e.target.value); updateDay(dow, { endHour: t.hour, endMinute: t.minute }); }}
                  className="tabular-nums" />
                <span className={cn("text-sm tabular-nums", day.isOff ? "text-muted" : "text-secondary")}>{day.isOff ? "—" : formatDayHours(day)}</span>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card id="saturday-heading" title="Saturdays" description="Which Saturdays are days off each month (unless Saturday is switched off above).">
        <div role="radiogroup" aria-labelledby="saturday-heading" className="grid gap-2 p-4 sm:grid-cols-2 sm:p-5">
          {SAT_RULES.map(r => (
            <label key={r.value} className={cn(
              "flex cursor-pointer items-center gap-3 rounded-md border p-3 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-600",
              edits.saturdayOffRule === r.value ? "border-brand-700 bg-brand-50 dark:border-brand-300 dark:bg-brand-950" : "border-border hover:border-brand-600",
            )}>
              <input type="radio" name="satRule" value={r.value} checked={edits.saturdayOffRule === r.value}
                onChange={() => set({ ...edits, saturdayOffRule: r.value })} className="h-4 w-4 accent-brand-700" />
              <span className="font-medium text-primary">{r.label}</span>
            </label>
          ))}
        </div>
      </Card>

      <Card id="deductions-heading" title="Late-arrival deductions" description="When someone checks in late, the highest matching rule decides the salary deduction.">
        <ul className="divide-y divide-border">
          {edits.deductionRules.map((rule, idx) => (
            <li key={idx} className="grid grid-cols-[1fr_1fr_auto] items-end gap-3 px-4 py-3 sm:flex sm:px-5">
              <FormField label="Late by (minutes)" className="sm:w-36">
                <Input type="number" min={1} max={480} value={rule.minutesLate} className="tabular-nums"
                  onChange={e => { const mins = parseInt(e.target.value, 10); if (!isNaN(mins) && mins > 0) set({ ...edits, deductionRules: edits.deductionRules.map((r, i) => i === idx ? { ...r, minutesLate: mins } : r) }); }}
                  onBlur={() => setRules(edits.deductionRules)} />
              </FormField>
              <FormField label="Deduction" className="sm:w-36">
                <Select value={String(rule.deductFraction)} onValueChange={v => setRules(edits.deductionRules.map((r, i) => i === idx ? { ...r, deductFraction: Number(v) } : r))}>
                  <SelectTrigger aria-label={`Deduction when ${rule.minutesLate} minutes late`}><SelectValue /></SelectTrigger>
                  <SelectContent>{FRACTIONS.map(f => <SelectItem key={f.v} value={String(f.v)}>{f.l}</SelectItem>)}</SelectContent>
                </Select>
              </FormField>
              <Button type="button" variant="ghost" size="icon" className="h-10 w-10 text-danger-700 sm:order-4 hover:bg-danger-50 dark:text-rose-300 dark:hover:bg-rose-950"
                aria-label={`Remove the ${rule.minutesLate}-minute rule`} onClick={() => setRules(edits.deductionRules.filter((_, i) => i !== idx))}>
                <Trash2 aria-hidden className="h-4 w-4" />
              </Button>
              <p className="col-span-3 text-sm text-secondary sm:order-3 sm:min-w-0 sm:flex-1 sm:pb-2.5">{lateLabel(rule.minutesLate)}: {fractionLabel(rule.deductFraction)} deducted</p>
            </li>
          ))}
          {edits.deductionRules.length === 0 && <li className="px-4 py-4 text-sm text-secondary sm:px-5">No rules: late arrivals are recorded but nothing is deducted.</li>}
        </ul>
        <div className="flex flex-wrap items-end gap-3 border-t border-border px-4 py-4 sm:px-5">
          <FormField label="New rule: minutes late" htmlFor="new-rule-min" className="w-44">
            <Input id="new-rule-min" type="number" min={1} max={480} value={newRule.minutesLate} className="tabular-nums"
              onChange={e => setNewRule(r => ({ ...r, minutesLate: parseInt(e.target.value, 10) || 0 }))} />
          </FormField>
          <FormField label="Deduction" className="w-36">
            <Select value={String(newRule.deductFraction)} onValueChange={v => setNewRule(r => ({ ...r, deductFraction: Number(v) }))}>
              <SelectTrigger aria-label="New rule deduction"><SelectValue /></SelectTrigger>
              <SelectContent>{FRACTIONS.map(f => <SelectItem key={f.v} value={String(f.v)}>{f.l}</SelectItem>)}</SelectContent>
            </Select>
          </FormField>
          <Button type="button" variant="outline" disabled={!canAdd} onClick={() => setRules([...edits.deductionRules, { ...newRule, label: ruleLabel(newRule) }])}>
            <Plus aria-hidden className="h-4 w-4" />Add rule
          </Button>
          {duplicate && <p className="w-full text-xs text-muted">A rule for {newRule.minutesLate} minutes already exists.</p>}
        </div>
        <p className="flex items-start gap-2 border-t border-border bg-brand-25 px-4 py-3 text-sm text-secondary sm:px-5 dark:bg-slate-800">
          <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
          The 4-hour monthly excuse balance covers delays first, which reduces or removes the deduction. Unused hours reset on the 1st of each month.
        </p>
      </Card>
    </>
  );
}
