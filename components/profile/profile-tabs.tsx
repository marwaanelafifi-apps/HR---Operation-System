"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatTile } from "@/components/ui/stat-tile";
import { Fact, FactGrid, Panel } from "@/components/recruitment/ui";
import { KindPill, RequestStatusPill } from "@/components/requests/request-pills";
import { RequestDetailsSheet } from "@/components/requests/request-details-sheet";
import { fmtDateGB, fmtEGPFull, fmtTimeShort, todayISO } from "@/lib/format";
import { fmtMonth } from "@/lib/recruitment";
import { accountStatus, monthAdjustments, profileActivity } from "@/lib/employee-profile";
import type { ProfileAccess } from "@/lib/profile-access";
import { joinedLabel, probationLabel } from "@/lib/hr-employees";
import { hasLoginCredential, isWelcomeTokenExpired, type Employee } from "@/lib/employees-store";
import { deductionsForEmployeeInMonth } from "@/lib/crm-store";
import { getExcuseBalance, loadRequests, onRequestsChanged } from "@/lib/requests-store";
import { isOwnRecord } from "@/lib/request-owner-migration";
import { annualLeaveEntitlement, annualLeaveUsed, loadHRRequests, onHRRequestsChanged } from "@/lib/hr-requests-store";
import { calcDelayMinutes, loadWorkSchedule } from "@/lib/work-schedule";
import { loadMonthRecords } from "@/lib/attendance-store";
import { loadAuditLog } from "@/lib/audit-log";
import { loadEquipment } from "@/lib/equipment-store";
import type { EmployeeDocument } from "@/lib/employee-documents-store";
import {
  DEFAULT_HISTORY_SORT, itemKey, requestSummary, requestWhen, sortRequestItems, toRequestItems, type HRRequestItem,
} from "@/lib/hr-request-items";
import { hrTabHref } from "@/lib/hr-tabs";
import { EquipmentSection } from "./equipment-section";

/**
 * Label-above-value facts, filtered by lib/profile-access: HR-only facts (sign-in account) for the
 * HR view; salary only when allowed; address and code are people data; a Sales Manager's team
 * view shows work information only.
 */
export function OverviewTab({ emp, hrView, access, viewerName }: { emp: Employee; hrView: boolean; access: ProfileAccess; viewerName: string }) {
  const self = access.level === "self";
  return (
    <div className="space-y-4">
      <Panel id="details-heading" title="Details" description={self ? "Something wrong? Ask HR to correct it." : access.level === "team" ? "Work information. Pay, ID and HR documents are visible to HR only." : undefined}>
        <FactGrid className="lg:grid-cols-3">
          <Fact label="Job title" value={emp.title} />
          <Fact label="Department" value={emp.department} />
          <Fact label="Direct manager" value={emp.manager} />
          {access.personal && <Fact label="Employee code" value={emp.employeeCode} />}
          <Fact label="Hiring date" value={emp.joined ? joinedLabel(emp.joined) : undefined} />
          <Fact label="Probation" value={probationLabel(emp) ?? (emp.probationOutcome ? `Done: ${emp.probationOutcome}` : undefined)} />
          <Fact label="Email" value={emp.email} href={emp.email ? `mailto:${emp.email}` : undefined} />
          <Fact label="Phone" value={emp.phone} href={emp.phone ? `tel:${emp.phone.replace(/[^\d+]/g, "")}` : undefined} />
          {access.personal && <Fact label="Address" value={emp.address || emp.location} />}
          {access.salary && <Fact label="Monthly salary" value={emp.salary ? <span className="tabular-nums">{fmtEGPFull(emp.salary)}</span> : undefined} />}
          {hrView && <Fact label="Sign-in account" value={accountStatus(emp, hasLoginCredential(emp), isWelcomeTokenExpired(emp))} />}
          {hrView && <Fact label="Salary shown to the employee" value={emp.showSalaryToEmployee ? "Yes" : "No"} />}
        </FactGrid>
      </Panel>
      {access.records && <EquipmentSection employeeId={emp.id} employeeName={emp.name} hrView={hrView} viewerName={viewerName} />}
    </div>
  );
}

const days = (n: number) => `${n % 1 === 0 ? n : n.toFixed(2).replace(/0$/, "")} day${n === 1 ? "" : "s"}`;

/**
 * What is recorded per employee this month: deductions and bonuses, excuse hours and leave.
 * Check-in times are kept on each person's own device in this prototype, so they are shown only
 * on the signed-in person's own profile.
 */
export function AttendanceTab({ emp, isSelf, hrView }: { emp: Employee; isSelf: boolean; hrView: boolean }) {
  const [summary, setSummary] = useState<{ deduction: number; bonus: number; excuseLeft: number; excuseTotal: number; leaveUsed: number; leaveTotal: number; daysIn: number; late: number } | null>(null);
  useEffect(() => {
    const now = new Date();
    const adj = monthAdjustments(deductionsForEmployeeInMonth(emp.id, now.getFullYear(), now.getMonth()));
    const ex = getExcuseBalance({ employeeId: emp.id, employeeName: emp.name });
    let daysIn = 0, late = 0;
    if (isSelf) {
      const schedule = loadWorkSchedule();
      for (const rec of Object.values(loadMonthRecords(now.getFullYear(), now.getMonth()))) {
        if (!rec.checkIn) continue;
        daysIn += 1;
        if (!rec.checkIn.waived && calcDelayMinutes(rec.checkIn.at, schedule) > 0) late += 1;
      }
    }
    setSummary({
      ...adj, excuseLeft: Math.max(0, ex.totalHours - ex.usedHours - ex.autoDeductedHours), excuseTotal: ex.totalHours,
      leaveUsed: annualLeaveUsed(emp.id, now.getFullYear()), leaveTotal: annualLeaveEntitlement(emp.joined ?? "", emp.birthDate), daysIn, late,
    });
  }, [emp, isSelf]);

  if (!summary) return null;
  const month = fmtMonth(todayISO().slice(0, 7));
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label={`Deductions · ${month}`} value={days(summary.deduction)} />
        <StatTile label={`Bonuses · ${month}`} value={days(summary.bonus)} />
        <StatTile label="Excuse hours left this month" value={`${summary.excuseLeft} of ${summary.excuseTotal}`} />
        <StatTile label={`Annual leave used · ${new Date().getFullYear()}`} value={`${summary.leaveUsed} of ${summary.leaveTotal} days`} />
      </div>
      {isSelf ? (
        <Panel id="checkins-heading" title={`Check-ins · ${month}`} actions={<Button asChild variant="outline" size="sm"><Link href="/attendance">Open Attendance <ArrowRight aria-hidden className="h-4 w-4" /></Link></Button>}>
          <p className="text-sm text-secondary"><span className="font-semibold tabular-nums text-primary">{summary.daysIn}</span> day{summary.daysIn === 1 ? "" : "s"} checked in, <span className="font-semibold tabular-nums text-primary">{summary.late}</span> late.</p>
        </Panel>
      ) : (
        <p className="max-w-[72ch] text-sm text-secondary">
          Check-in times are kept on each person&apos;s own device in this prototype, so they are not shown here.
          {hrView && <> Finance › Employees Attendance shows the demo records.</>}
        </p>
      )}
    </div>
  );
}

/** Every leave, excuse and letter request this person made, newest first, with HR's notes. */
export function RequestsTab({ emp, isSelf, hrView }: { emp: Employee; isSelf: boolean; hrView: boolean }) {
  const [items, setItems] = useState<HRRequestItem[]>([]);
  const [open, setOpen] = useState<HRRequestItem | null>(null);
  useEffect(() => {
    const refresh = () => {
      const { excuses } = loadRequests();
      const { vacations, letters } = loadHRRequests();
      setItems(toRequestItems({
        vacations: vacations.filter(v => v.employeeId === emp.id),
        excuses: excuses.filter(x => isOwnRecord(x, { employeeId: emp.id, employeeName: emp.name })),
        letters: letters.filter(l => isOwnRecord(l, { employeeId: emp.id, employeeName: emp.name })),
      }, { includeAutoDeducted: true }));
    };
    refresh();
    const a = onRequestsChanged(refresh);
    const b = onHRRequestsChanged(refresh);
    return () => { a(); b(); };
  }, [emp.id, emp.name]);
  const sorted = useMemo(() => sortRequestItems(items, DEFAULT_HISTORY_SORT), [items]);

  return (
    <Panel id="requests-heading" title="Requests" description={`${items.length} in total`}
      actions={isSelf ? <Button asChild size="sm"><Link href="/requests">New request</Link></Button>
        : hrView ? <Button asChild variant="outline" size="sm"><Link href={hrTabHref("approvals")}>Open HR approvals</Link></Button> : undefined}>
      {sorted.length === 0 ? <p className="text-sm text-secondary">No leave, excuse or letter requests yet.</p> : (
        <ul className="divide-y divide-border border-t border-border">
          {sorted.map(i => (
            <li key={itemKey(i)}>
              <button type="button" onClick={() => setOpen(i)} className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 py-3 text-left hover:bg-brand-25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-600 dark:hover:bg-slate-800">
                <KindPill kind={i.kind} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-primary">{requestSummary(i)}</span>
                  <span className="block text-sm tabular-nums text-secondary">{requestWhen(i)}{i.data.decisionNote ? ` · HR: ${i.data.decisionNote}` : ""}</span>
                </span>
                <RequestStatusPill status={i.data.status} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <RequestDetailsSheet item={open} onOpenChange={o => { if (!o) setOpen(null); }} showEmployee={false} />
    </Panel>
  );
}

/** HR only: documents, equipment, probation and the audit trail about this person. */
export function ActivityTab({ emp, docs }: { emp: Employee; docs: EmployeeDocument[] }) {
  const [items, setItems] = useState<{ at: string; text: string }[]>([]);
  useEffect(() => { setItems(profileActivity(emp, docs, loadEquipment(emp.id), loadAuditLog())); }, [emp, docs]);
  return (
    <Panel id="activity-heading" title="Activity" description="Newest first. Saved in this browser only.">
      {items.length === 0 ? <p className="text-sm text-secondary">Nothing recorded yet.</p> : (
        <ol className="space-y-3 border-l border-border pl-4">
          {items.slice(0, 60).map((it, n) => (
            <li key={`${it.at}-${n}`} className="relative">
              <span aria-hidden className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-surface-card bg-brand-700 dark:bg-brand-400" />
              <p className="text-sm text-primary" dir="auto">{it.text}</p>
              <p className="text-xs tabular-nums text-muted">{fmtDateGB(it.at)} at {fmtTimeShort(it.at)}</p>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
