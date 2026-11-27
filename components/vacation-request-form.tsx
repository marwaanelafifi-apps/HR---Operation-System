"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, Check, Info, Palmtree } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DatePicker } from "@/components/ui/date-picker";
import { useIdentity } from "@/components/identity-context";
import {
  addVacation, annualLeaveEntitlement, annualLeaveUsed, countDays, loadHRRequests,
  maxEndDate, minStartDate, onHRRequestsChanged,
  ADVANCE_NOTICE_DAYS, LEAVE_TYPE_INFO, MAX_DAYS_PER_REQUEST,
  type LeaveType, type VacationRequest,
} from "@/lib/hr-requests-store";
import { loadEmployees } from "@/lib/employees-store";

type FormState = "idle" | "submitted";

const MIN_DATE = minStartDate();

export function VacationRequestForm() {
  const { employeeId, employeeName } = useIdentity();
  const year = new Date().getFullYear();

  const entitlement = useMemo(() => {
    const emp = loadEmployees().find(e => e.id === employeeId);
    return annualLeaveEntitlement(emp?.joined ?? "");
  }, [employeeId]);

  const [state, setState] = useState<FormState>("idle");
  const [records, setRecords] = useState<VacationRequest[]>([]);
  const [usedDays, setUsedDays] = useState(0);
  const [form, setForm] = useState<{ leaveType: LeaveType | ""; fromDate: string; toDate: string; reason: string }>({
    leaveType: "",
    fromDate: MIN_DATE,
    toDate: MIN_DATE,
    reason: "",
  });

  useEffect(() => {
    const refresh = () => {
      setRecords(loadHRRequests().vacations.filter(r => r.employeeId === employeeId));
      setUsedDays(annualLeaveUsed(employeeId, year));
    };
    refresh();
    return onHRRequestsChanged(refresh);
  }, [employeeId, year]);

  const days = useMemo(() => countDays(form.fromDate, form.toDate), [form.fromDate, form.toDate]);
  const remaining = entitlement - usedDays;

  const selectedType = LEAVE_TYPE_INFO.find(t => t.key === form.leaveType);
  const balanceWarning = selectedType?.fromBalance && days > remaining;

  const handleFromDateChange = (v: string) => {
    // If toDate would exceed the max window or fall before the new fromDate, reset it
    const max = maxEndDate(v);
    const clampedTo = form.toDate < v ? v : form.toDate > max ? max : form.toDate;
    setForm(f => ({ ...f, fromDate: v, toDate: clampedTo }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.leaveType || days < 1 || days > MAX_DAYS_PER_REQUEST) return;
    addVacation({
      employeeId,
      employeeName,
      leaveType: form.leaveType,
      fromDate: form.fromDate,
      toDate: form.toDate,
      days,
      reason: form.reason.trim(),
    });
    setState("submitted");
  };

  if (state === "submitted") {
    return (
      <div className="rounded-3xl border border-[#DCE9E6] bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[#E8F3F1] dark:bg-[#133E3C]">
          <Check className="h-7 w-7 text-[#0B4F4B] dark:text-[#8FD4C6]" />
        </div>
        <h2 className="mt-4 text-xl font-semibold text-slate-950 dark:text-white">Leave request submitted</h2>
        <p className="mt-2 text-sm leading-6 text-slate-500 dark:text-slate-400">
          Your <b>{selectedType?.labelEn}</b> request for <b>{days} day{days !== 1 ? "s" : ""}</b>{" "}
          ({form.fromDate} → {form.toDate}) is pending approval.
        </p>
        <Button
          className="mt-6 bg-[#0B4F4B] text-white hover:bg-[#063C39]"
          onClick={() => { setState("idle"); setForm({ leaveType: "", fromDate: MIN_DATE, toDate: MIN_DATE, reason: "" }); }}
        >
          Submit another
        </Button>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      {/* Form */}
      <div className="rounded-3xl border border-[#DCE9E6] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-[#DCE9E6] px-6 py-5 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-950 dark:text-white">New leave request</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Requests must be submitted at least <b>{ADVANCE_NOTICE_DAYS} days</b> in advance. Maximum <b>{MAX_DAYS_PER_REQUEST} days</b> per request.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 p-6">

          {/* Leave type */}
          <div>
            <p className="mb-3 text-sm font-medium text-slate-700 dark:text-slate-300">
              Leave type <span className="text-rose-500">*</span>
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {LEAVE_TYPE_INFO.map(t => {
                const active = form.leaveType === t.key;
                return (
                  <label
                    key={t.key}
                    className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition ${
                      active
                        ? "border-[#0B4F4B] bg-[#E8F3F1] dark:border-[#8FD4C6]/60 dark:bg-[#133E3C]"
                        : "border-[#DCE9E6] hover:border-[#0B4F4B]/40 dark:border-slate-700"
                    }`}
                  >
                    <input
                      type="radio"
                      name="leaveType"
                      value={t.key}
                      required
                      checked={active}
                      onChange={() => setForm(f => ({ ...f, leaveType: t.key }))}
                      className="mt-1 accent-[#0B4F4B]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className={`text-sm font-semibold ${active ? "text-[#0B4F4B] dark:text-[#8FD4C6]" : "text-slate-900 dark:text-white"}`}>
                          {t.labelEn}
                        </p>
                        <span className="text-xs text-slate-400">{t.labelAr}</span>
                        {t.requiresDoc && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                            Cert. required
                          </span>
                        )}
                        {t.fromBalance && (
                          <span className="rounded-full bg-[#E8F3F1] px-2 py-0.5 text-[10px] font-semibold text-[#0B4F4B] dark:bg-[#133E3C] dark:text-[#8FD4C6]">
                            From balance
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-xs leading-4 text-slate-500 dark:text-slate-400">{t.description}</p>
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          {/* Dates */}
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="From date" required>
              <DatePicker
                required
                value={form.fromDate}
                min={MIN_DATE}
                onChange={handleFromDateChange}
              />
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                Earliest: {MIN_DATE} ({ADVANCE_NOTICE_DAYS} days from today)
              </p>
            </FormField>
            <FormField label="To date" required>
              <DatePicker
                required
                value={form.toDate}
                min={form.fromDate}
                max={maxEndDate(form.fromDate)}
                onChange={v => setForm(f => ({ ...f, toDate: v }))}
              />
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                Max {MAX_DAYS_PER_REQUEST} days per request
              </p>
            </FormField>
          </div>

          {/* Days summary */}
          {days > 0 && (
            <div className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium ${
              days > MAX_DAYS_PER_REQUEST
                ? "bg-rose-50 text-rose-700 dark:bg-rose-950/30 dark:text-rose-300"
                : "bg-[#E8F3F1] text-[#0B4F4B] dark:bg-[#133E3C] dark:text-[#8FD4C6]"
            }`}>
              {days > MAX_DAYS_PER_REQUEST ? (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              ) : (
                <Palmtree className="h-4 w-4 shrink-0" />
              )}
              {days > MAX_DAYS_PER_REQUEST
                ? `${days} days selected — maximum is ${MAX_DAYS_PER_REQUEST} days per request.`
                : `${days} day${days !== 1 ? "s" : ""} selected`}
            </div>
          )}

          {/* Balance warning */}
          {balanceWarning && (
            <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-900/60 dark:bg-amber-950/30">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <p className="text-xs leading-5 text-amber-800 dark:text-amber-200">
                This request uses <b>{days} day{days !== 1 ? "s" : ""}</b> but you only have <b>{remaining} day{remaining !== 1 ? "s" : ""}</b> remaining in your annual balance. Contact HR if you need an exception.
              </p>
            </div>
          )}

          {/* Reason */}
          <FormField label="Reason" required>
            <textarea
              required
              rows={3}
              value={form.reason}
              onChange={e => setForm(f => ({ ...f, reason: e.target.value }))}
              placeholder="Briefly describe the reason for your leave request."
              className="resize-none"
            />
          </FormField>

          {/* Info note */}
          <div className="flex items-start gap-3 rounded-2xl border border-[#DCE9E6] bg-[#F5F8F7] px-4 py-3 dark:border-slate-800 dark:bg-slate-800">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#6C807C]" />
            <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">
              Per <b>Egyptian Labor Law No. 12/2003</b>: employees are entitled to 21 paid annual-leave days per year (30 after 10 years of service). Leave must be requested at least {ADVANCE_NOTICE_DAYS} days in advance. Sick leave requires a medical certificate.
            </p>
          </div>

          <div className="flex justify-end pt-1">
            <Button
              type="submit"
              disabled={days < 1 || days > MAX_DAYS_PER_REQUEST || !form.leaveType}
              className="bg-[#0B4F4B] text-white hover:bg-[#063C39] disabled:opacity-50"
            >
              Submit request <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </form>
      </div>

      {/* Sidebar */}
      <div className="space-y-4">
        {/* Annual balance card */}
        <div className="rounded-3xl border border-[#DCE9E6] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-[#DCE9E6] px-5 py-4 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-950 dark:text-white">Annual leave balance {year}</h3>
          </div>
          <div className="px-5 py-5">
            <div className="flex items-end justify-between">
              <span className="text-3xl font-bold text-[#0B4F4B] dark:text-[#8FD4C6]">{remaining}</span>
              <span className="mb-1 text-sm text-slate-400">/ {entitlement} days</span>
            </div>
            <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[#E8F3F1] dark:bg-slate-800">
              <div
                className={`h-2 rounded-full transition-all ${remaining <= 5 ? "bg-rose-500" : "bg-[#0B4F4B]"}`}
                style={{ width: `${Math.max(0, Math.min(100, (remaining / entitlement) * 100))}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              {usedDays} day{usedDays !== 1 ? "s" : ""} used (approved + pending) · Resets Jan 1
            </p>
            <p className="mt-1 text-[11px] text-slate-400 dark:text-slate-500">
              {entitlement === 15 ? "First year — 15 days" : entitlement === 30 ? "10+ years service — 30 days" : "21 days / year"}
            </p>
          </div>
        </div>

        {/* Request history */}
        <div className="rounded-3xl border border-[#DCE9E6] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-[#DCE9E6] px-5 py-4 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-950 dark:text-white">My leave history</h3>
          </div>
          <div className="divide-y divide-[#DCE9E6] dark:divide-slate-800">
            {records.length === 0 ? (
              <p className="px-5 py-6 text-center text-sm text-slate-400">No requests yet.</p>
            ) : (
              [...records].reverse().map(r => {
                const typeInfo = LEAVE_TYPE_INFO.find(t => t.key === r.leaveType);
                const d = r.days ?? countDays(r.fromDate, r.toDate);
                return (
                  <div key={r.id} className="flex items-start gap-3 px-5 py-4">
                    <div className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#E8F3F1] dark:bg-[#133E3C]">
                      <Palmtree className="h-4 w-4 text-[#0B4F4B] dark:text-[#8FD4C6]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {typeInfo?.labelEn ?? r.leaveType ?? "Leave"}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {r.fromDate}{r.toDate !== r.fromDate ? ` → ${r.toDate}` : ""} · {d} day{d !== 1 ? "s" : ""}
                      </p>
                      {r.reason && <p className="mt-0.5 text-xs text-slate-400 line-clamp-1">{r.reason}</p>}
                    </div>
                    <StatusBadge status={r.status} />
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function FormField({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
        {label}{required && <span className="ml-0.5 text-rose-500">*</span>}
      </p>
      <div className="[&>input]:w-full [&>input]:rounded-xl [&>input]:border [&>input]:border-[#DCE9E6] [&>input]:bg-transparent [&>input]:px-3.5 [&>input]:py-2.5 [&>input]:text-sm [&>input]:outline-none [&>input]:transition [&>input]:focus:border-[#0B4F4B] [&>textarea]:w-full [&>textarea]:rounded-xl [&>textarea]:border [&>textarea]:border-[#DCE9E6] [&>textarea]:bg-transparent [&>textarea]:px-3.5 [&>textarea]:py-2.5 [&>textarea]:text-sm [&>textarea]:outline-none [&>textarea]:transition [&>textarea]:focus:border-[#0B4F4B] dark:[&>input]:border-slate-700 dark:[&>textarea]:border-slate-700">
        {children}
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: "pending" | "approved" | "rejected" }) {
  const map = {
    pending:  { tone: "warning" as const, label: "Pending"  },
    approved: { tone: "success" as const, label: "Approved" },
    rejected: { tone: "danger"  as const, label: "Rejected" },
  };
  return <Badge tone={map[status].tone}>{map[status].label}</Badge>;
}
