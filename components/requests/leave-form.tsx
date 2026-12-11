"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { DatePicker } from "@/components/ui/date-picker";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { fmtDateGB, fmtDateRange, todayISO } from "@/lib/format";
import {
  EMERGENCY_BACKDATE_DAYS, describeDaysOff, earliestLeaveStart, isEmergencyLeave, latestLeaveEnd, overlapSummary, overlappingLeave, workingDaysIn,
} from "@/lib/leave-rules";
import { DEFAULT_SCHEDULE, loadWorkSchedule, type WorkSchedule } from "@/lib/work-schedule";
import { loadEmployees } from "@/lib/employees-store";
import {
  ADVANCE_NOTICE_DAYS, LEAVE_TYPE_INFO, addVacation, annualLeaveEntitlement, annualLeaveUsed, loadHRRequests,
  onHRRequestsChanged, type LeaveType, type VacationRequest,
} from "@/lib/hr-requests-store";
import { leaveErrors, missingList, type FormErrors, type LeaveForm as Form } from "@/lib/my-requests";
import { ChoiceCard, RequestFormCard, SideCard, SubmittedNotice } from "./form-bits";

const LABELS: Record<keyof Form, string> = { leaveType: "leave type", fromDate: "first day", toDate: "last day", reason: "reason" };

/**
 * Leave request: annual (2 days' notice) or emergency (today or up to 3 days back, reason
 * required, still approved by HR); the type's day limit; the yearly balance.
 */
export function LeaveForm({ onHistory }: { onHistory: () => void }) {
  const { employeeId, employeeName } = useIdentity();
  const year = new Date().getFullYear();
  const today = todayISO(); // per render, so it never goes stale after midnight
  const blank = (): Form => { const d = earliestLeaveStart("Annual", todayISO()); return { leaveType: "", fromDate: d, toDate: d, reason: "" }; };
  const [form, setForm] = useState<Form>(blank);
  const [datesTouched, setDatesTouched] = useState(false);
  const [tried, setTried] = useState(false);
  const [sent, setSent] = useState<{ type: string; days: number; range: string } | null>(null);
  const [used, setUsed] = useState(0);
  const [entitlement, setEntitlement] = useState({ days: 21, label: "21 days a year" });
  const [schedule, setSchedule] = useState<WorkSchedule>(DEFAULT_SCHEDULE);
  const [mine, setMine] = useState<VacationRequest[]>([]);

  useEffect(() => {
    setSchedule(loadWorkSchedule());
    const emp = loadEmployees().find(e => e.id === employeeId);
    const days = annualLeaveEntitlement(emp?.joined ?? "", emp?.birthDate);
    setEntitlement({ days, label: days === 15 ? "first year of service" : days === 30 ? (emp?.birthDate ? "age 50 or over" : "10+ years of service") : "1 to 9 years of service" });
    const refresh = () => {
      setUsed(annualLeaveUsed(employeeId, year));
      setMine(loadHRRequests().vacations.filter(v => v.employeeId === employeeId));
    };
    refresh();
    return onHRRequestsChanged(refresh);
  }, [employeeId, year]);

  const type = LEAVE_TYPE_INFO.find(t => t.key === form.leaveType);
  const emergency = isEmergencyLeave(form.leaveType);
  const minDate = earliestLeaveStart(form.leaveType || "Annual", today);
  const maxDays = type?.maxDays ?? 1;
  // Working days: the weekly days off and holidays from HR › Office & Schedule are left out.
  const span = useMemo(() => workingDaysIn(form.fromDate, form.toDate, schedule), [form.fromDate, form.toDate, schedule]);
  const days = span.working;
  const maxEndDate = (from: string, max: number) => latestLeaveEnd(from, max, schedule);
  // A7: the person's own approved or waiting leave on any of the same days (warned, not blocked; HR sees it flagged).
  const overlaps = useMemo(() => overlappingLeave({ employeeId, fromDate: form.fromDate, toDate: form.toDate }, mine), [employeeId, form.fromDate, form.toDate, mine]);
  const remaining = entitlement.days - used;
  const errors: FormErrors<keyof Form> = tried ? leaveErrors(form, { minDate, maxDays, days }) : {};

  function chooseType(key: LeaveType, typeMax: number) {
    const min = earliestLeaveStart(key, today);
    setForm(f => {
      // Untouched dates jump to the type's default (emergency: today; annual: the earliest day).
      // Dates the person picked stay, moved up to the earliest day allowed.
      const from = !datesTouched ? (isEmergencyLeave(key) ? today : min) : f.fromDate < min ? min : f.fromDate;
      const max = maxEndDate(from, typeMax);
      const to = !datesTouched || f.toDate < from ? from : f.toDate > max ? max : f.toDate;
      return { ...f, leaveType: key, fromDate: from, toDate: to };
    });
  }

  function setFrom(v: string) {
    setDatesTouched(true);
    const max = maxEndDate(v, maxDays);
    setForm(f => ({ ...f, fromDate: v, toDate: f.toDate < v ? v : type && f.toDate > max ? max : f.toDate }));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (Object.keys(leaveErrors(form, { minDate, maxDays, days })).length || !type) return;
    addVacation({
      employeeId, employeeName, leaveType: form.leaveType as LeaveType, fromDate: form.fromDate, toDate: form.toDate,
      days, calendarDays: span.calendar, daysBasis: "working", reason: form.reason.trim(),
    });
    setSent({ type: type.labelEn, days, range: fmtDateRange(form.fromDate, form.toDate) });
  }

  if (sent) {
    return (
      <SubmittedNotice title="Leave request sent" onHistory={onHistory} onAnother={() => { setSent(null); setForm(blank()); setTried(false); setDatesTouched(false); }}>
        {sent.type}, {sent.days} working day{sent.days === 1 ? "" : "s"} ({sent.range}). HR decides; you&apos;ll see the decision in your requests and the bell.
      </SubmittedNotice>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <form id="leave-form" onSubmit={submit} noValidate>
        <RequestFormCard id="leave-form" title="Ask for leave" submitLabel="Send leave request"
          description={<>Annual leave: send it at least {ADVANCE_NOTICE_DAYS} days ahead. Emergency leave: today or up to {EMERGENCY_BACKDATE_DAYS} days back, with a reason. HR approves both.</>}
          missing={tried ? missingList(errors, LABELS) : undefined}>
          <fieldset>
            <legend className="text-sm font-medium text-primary">Type of leave<span className="ml-0.5 text-danger-500">*</span></legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {LEAVE_TYPE_INFO.map(t => (
                <ChoiceCard key={t.key} name="leaveType" value={t.key} checked={form.leaveType === t.key}
                  onChange={() => chooseType(t.key, t.maxDays)}
                  title={<>{t.labelEn} <span className="font-normal text-secondary" lang="ar" dir="rtl">{t.labelAr}</span></>}>
                  {isEmergencyLeave(t.key)
                    ? <>Today or up to {EMERGENCY_BACKDATE_DAYS} days back, reason required. Up to {t.maxDays} days.</>
                    : <>Plan ahead: {ADVANCE_NOTICE_DAYS} days&apos; notice. Up to {t.maxDays} days per request.</>}
                </ChoiceCard>
              ))}
            </div>
            {errors.leaveType && <p className="mt-1.5 text-xs text-danger-700 dark:text-rose-300">{errors.leaveType}</p>}
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="First day" required error={errors.fromDate} help={emergency ? `From ${fmtDateGB(minDate)} (${EMERGENCY_BACKDATE_DAYS} days back).` : `Earliest ${fmtDateGB(minDate)}.`}>
              <DatePicker value={form.fromDate} min={minDate} onChange={setFrom} ariaLabel="First day of leave" />
            </FormField>
            <FormField label="Last day" required error={errors.toDate} help={type ? `At most ${maxDays} working days for ${type.labelEn}.` : "Choose the type first to see the limit."}>
              <DatePicker value={form.toDate} min={form.fromDate} max={type ? maxEndDate(form.fromDate, maxDays) : undefined} onChange={v => { setDatesTouched(true); setForm(f => ({ ...f, toDate: v })); }} ariaLabel="Last day of leave" />
            </FormField>
          </div>
          {span.calendar > 0 && (
            <p className="text-sm text-secondary" aria-live="polite">
              <span className="font-semibold tabular-nums text-primary">{days} working day{days === 1 ? "" : "s"}</span> · {fmtDateRange(form.fromDate, form.toDate)}
              {span.off.length > 0 && <> · not counted: {describeDaysOff(span.off)}</>}
            </p>
          )}
          {overlaps.length > 0 && (
            <div className="flex items-start gap-2 rounded-md bg-warning-50 px-3 py-2 text-sm text-warning-700 dark:bg-amber-950 dark:text-amber-200">
              <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
              <p>These dates overlap leave you already have: {overlapSummary(overlaps).join("; ")}. You can still send it; HR sees the overlap.</p>
            </div>
          )}
          {type?.fromBalance && days > remaining && (
            <p className="flex items-start gap-2 rounded-md bg-warning-50 px-3 py-2 text-sm text-warning-700 dark:bg-amber-950 dark:text-amber-200">
              <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
              This uses {days} days but {remaining} {remaining === 1 ? "is" : "are"} left this year. You can still send it; HR decides.
            </p>
          )}
          <FormField label="Reason" htmlFor="leave-reason" required error={errors.reason} help={emergency ? "Say what happened. HR reads it when deciding." : undefined}>
            <Textarea id="leave-reason" rows={3} value={form.reason} onChange={e => setForm(f => ({ ...f, reason: e.target.value }))} dir="auto" />
          </FormField>
        </RequestFormCard>
      </form>

      <SideCard title={`Your leave in ${year}`}>
        <p><span className="text-2xl font-semibold tabular-nums text-primary">{Math.max(remaining, 0)}</span> of {entitlement.days} days left</p>
        <p>{used} day{used === 1 ? "" : "s"} used or waiting for approval. Entitlement {entitlement.days} days ({entitlement.label}).</p>
        <details className="text-sm">
          <summary className="cursor-pointer font-medium text-primary">The rules</summary>
          <p className="mt-2">Egyptian Labour Law 12/2003: 15 days in the first year, 21 days from 1 to 9 years, 30 days from 10 years or age 50. Annual and emergency (casual) leave both come from this balance.</p>
        </details>
      </SideCard>
    </div>
  );
}
