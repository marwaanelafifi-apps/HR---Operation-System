"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { DatePicker } from "@/components/ui/date-picker";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { fmtDateGB, fmtDateRange } from "@/lib/format";
import { loadEmployees } from "@/lib/employees-store";
import {
  ADVANCE_NOTICE_DAYS, LEAVE_TYPE_INFO, addVacation, annualLeaveEntitlement, annualLeaveUsed, countDays, maxEndDate, minStartDate,
  onHRRequestsChanged, type LeaveType,
} from "@/lib/hr-requests-store";
import { leaveErrors, missingList, type FormErrors, type LeaveForm as Form } from "@/lib/my-requests";
import { ChoiceCard, RequestFormCard, SideCard, SubmittedNotice } from "./form-bits";

const LABELS: Record<keyof Form, string> = { leaveType: "leave type", fromDate: "first day", toDate: "last day", reason: "reason" };

/** Leave request (annual or casual). Rules unchanged: 2 days' notice, the type's day limit, the yearly balance. */
export function LeaveForm({ onHistory }: { onHistory: () => void }) {
  const { employeeId, employeeName } = useIdentity();
  const year = new Date().getFullYear();
  const minDate = minStartDate(); // per render, so it never goes stale after midnight
  const blank = (): Form => ({ leaveType: "", fromDate: minDate, toDate: minDate, reason: "" });
  const [form, setForm] = useState<Form>(blank);
  const [tried, setTried] = useState(false);
  const [sent, setSent] = useState<{ type: string; days: number; range: string } | null>(null);
  const [used, setUsed] = useState(0);
  const [entitlement, setEntitlement] = useState({ days: 21, label: "21 days a year" });

  useEffect(() => {
    const emp = loadEmployees().find(e => e.id === employeeId);
    const days = annualLeaveEntitlement(emp?.joined ?? "", emp?.birthDate);
    setEntitlement({ days, label: days === 15 ? "first year of service" : days === 30 ? (emp?.birthDate ? "age 50 or over" : "10+ years of service") : "1 to 9 years of service" });
    const refresh = () => setUsed(annualLeaveUsed(employeeId, year));
    refresh();
    return onHRRequestsChanged(refresh);
  }, [employeeId, year]);

  const type = LEAVE_TYPE_INFO.find(t => t.key === form.leaveType);
  const maxDays = type?.maxDays ?? 1;
  const days = useMemo(() => countDays(form.fromDate, form.toDate), [form.fromDate, form.toDate]);
  const remaining = entitlement.days - used;
  const errors: FormErrors<keyof Form> = tried ? leaveErrors(form, { minDate, maxDays, days }) : {};

  function setFrom(v: string) {
    const max = maxEndDate(v, maxDays);
    setForm(f => ({ ...f, fromDate: v, toDate: f.toDate < v ? v : type && f.toDate > max ? max : f.toDate }));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (Object.keys(leaveErrors(form, { minDate, maxDays, days })).length || !type) return;
    addVacation({ employeeId, employeeName, leaveType: form.leaveType as LeaveType, fromDate: form.fromDate, toDate: form.toDate, days, reason: form.reason.trim() });
    setSent({ type: type.labelEn, days, range: fmtDateRange(form.fromDate, form.toDate) });
  }

  if (sent) {
    return (
      <SubmittedNotice title="Leave request sent" onHistory={onHistory} onAnother={() => { setSent(null); setForm(blank()); setTried(false); }}>
        {sent.type}, {sent.days} day{sent.days === 1 ? "" : "s"} ({sent.range}). HR decides; you&apos;ll see the decision in your requests and the bell.
      </SubmittedNotice>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <form id="leave-form" onSubmit={submit} noValidate>
        <RequestFormCard id="leave-form" title="Ask for leave" submitLabel="Send leave request"
          description={<>Send it at least {ADVANCE_NOTICE_DAYS} days ahead; days are counted on the calendar, first and last day included. For an emergency today, tell your manager: HR records it for you.</>}
          missing={tried ? missingList(errors, LABELS) : undefined}>
          <fieldset>
            <legend className="text-sm font-medium text-primary">Type of leave<span className="ml-0.5 text-danger-500">*</span></legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {LEAVE_TYPE_INFO.map(t => (
                <ChoiceCard key={t.key} name="leaveType" value={t.key} checked={form.leaveType === t.key}
                  onChange={() => { const max = maxEndDate(form.fromDate, t.maxDays); setForm(f => ({ ...f, leaveType: t.key, toDate: f.toDate > max ? max : f.toDate })); }}
                  title={<>{t.labelEn} <span className="font-normal text-secondary" lang="ar" dir="rtl">{t.labelAr}</span></>}>
                  Up to {t.maxDays} days per request, from your yearly balance.
                </ChoiceCard>
              ))}
            </div>
            {errors.leaveType && <p className="mt-1.5 text-xs text-danger-700 dark:text-rose-300">{errors.leaveType}</p>}
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="First day" required error={errors.fromDate} help={`Earliest ${fmtDateGB(minDate)}.`}>
              <DatePicker value={form.fromDate} min={minDate} onChange={setFrom} ariaLabel="First day of leave" />
            </FormField>
            <FormField label="Last day" required error={errors.toDate} help={type ? `At most ${maxDays} days for ${type.labelEn}.` : "Choose the type first to see the limit."}>
              <DatePicker value={form.toDate} min={form.fromDate} max={type ? maxEndDate(form.fromDate, maxDays) : undefined} onChange={v => setForm(f => ({ ...f, toDate: v }))} ariaLabel="Last day of leave" />
            </FormField>
          </div>
          {days > 0 && <p className="text-sm text-secondary" aria-live="polite"><span className="font-semibold tabular-nums text-primary">{days} day{days === 1 ? "" : "s"}</span> · {fmtDateRange(form.fromDate, form.toDate)}</p>}
          {type?.fromBalance && days > remaining && (
            <p className="flex items-start gap-2 rounded-md bg-warning-50 px-3 py-2 text-sm text-warning-700 dark:bg-amber-950 dark:text-amber-200">
              <AlertTriangle aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
              This uses {days} days but {remaining} {remaining === 1 ? "is" : "are"} left this year. You can still send it; HR decides.
            </p>
          )}
          <FormField label="Reason" htmlFor="leave-reason" required error={errors.reason}>
            <Textarea id="leave-reason" rows={3} value={form.reason} onChange={e => setForm(f => ({ ...f, reason: e.target.value }))} dir="auto" />
          </FormField>
        </RequestFormCard>
      </form>

      <SideCard title={`Your leave in ${year}`}>
        <p><span className="text-2xl font-semibold tabular-nums text-primary">{Math.max(remaining, 0)}</span> of {entitlement.days} days left</p>
        <p>{used} day{used === 1 ? "" : "s"} used or waiting for approval. Entitlement {entitlement.days} days ({entitlement.label}).</p>
        <details className="text-sm">
          <summary className="cursor-pointer font-medium text-primary">The rules</summary>
          <p className="mt-2">Egyptian Labour Law 12/2003: 15 days in the first year, 21 days from 1 to 9 years, 30 days from 10 years or age 50. Annual and casual leave both come from this balance.</p>
        </details>
      </SideCard>
    </div>
  );
}
