"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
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
import { deductionsForEmployeeInMonth, onCRMChanged } from "@/lib/crm-store";
import { excuseMinutesLeftFor, loadRequests, onRequestsChanged } from "@/lib/requests-store";
import { isOwnRecord } from "@/lib/request-owner-migration";
import { annualLeaveEntitlement, annualLeaveUsed, loadHRRequests, onHRRequestsChanged } from "@/lib/hr-requests-store";
import { loadWorkSchedule } from "@/lib/work-schedule";
import { workingDaysSoFar } from "@/lib/attendance-view";
import { EXCUSE_ALLOWANCE_MIN, minutesLabel } from "@/lib/excuse-payroll";
import { canAccessRoute } from "@/lib/access";
import { hasPermission } from "@/lib/permissions-store";
import { useIdentity } from "@/components/identity-context";
import { MonthSummary } from "@/components/attendance/month-summary";
import { useOwnMonthPay } from "@/components/attendance/use-own-month-pay";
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
export function OverviewTab({ emp, hrView, access, viewerName, onEdit }: { emp: Employee; hrView: boolean; access: ProfileAccess; viewerName: string; onEdit?: () => void }) {
  const self = access.level === "self";
  // HR sees an empty field it can fill as "Not set · Add", which opens Edit (critique PF4-3); everyone else sees "—".
  const fill = (v: ReactNode) => (v === undefined || v === null || v === "") && hrView && onEdit
    ? <button type="button" onClick={onEdit} className="rounded-sm text-link underline-offset-2 hover:text-link-hover hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2">Not set · Add</button>
    : v;
  const group = (title: string, children: ReactNode) => (
    <div className="space-y-3">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</h4>
      <FactGrid className="lg:grid-cols-3">{children}</FactGrid>
    </div>
  );
  const payAccess = access.salary || hrView;
  return (
    <div className="space-y-4">
      <Panel id="details-heading" title="Details" description={self ? "Something wrong? Ask HR to correct it." : access.level === "team" ? "Work information. Pay, ID and HR documents are visible to HR only." : undefined}>
        <div className="space-y-6">
          {group("Work", <>
            <Fact label="Job title" value={fill(emp.title)} />
            <Fact label="Department" value={emp.department} />
            <Fact label="Direct manager" value={fill(emp.manager)} />
            {access.personal && <Fact label="Employee code" value={fill(emp.employeeCode)} />}
            <Fact label="Hiring date" value={emp.joined ? joinedLabel(emp.joined) : fill(undefined)} />
            <Fact label="Probation" value={probationLabel(emp) ?? (emp.probationOutcome ? `Done: ${emp.probationOutcome}` : undefined)} />
            <Fact label="Work location" value={emp.location} />
          </>)}
          {group("Contact", <>
            <Fact label="Email" value={emp.email} href={emp.email ? `mailto:${emp.email}` : undefined} />
            <Fact label="Phone" value={emp.phone || fill(undefined)} href={emp.phone ? `tel:${emp.phone.replace(/[^\d+]/g, "")}` : undefined} />
            {access.personal && <Fact label="Home address" value={fill(emp.address)} />}
          </>)}
          {payAccess && group(hrView ? "Pay and access" : "Pay", <>
            {access.salary && <Fact label="Monthly salary" value={emp.salary ? <span className="tabular-nums">{fmtEGPFull(emp.salary)}</span> : fill(undefined)} />}
            {hrView && <Fact label="Salary shown to the employee" value={emp.showSalaryToEmployee ? "Yes" : "No"} />}
            {hrView && <Fact label="Sign-in account" value={accountStatus(emp, hasLoginCredential(emp), isWelcomeTokenExpired(emp))} />}
          </>)}
        </div>
      </Panel>
      {access.records && <EquipmentSection employeeId={emp.id} employeeName={emp.name} hrView={hrView} viewerName={viewerName} />}
    </div>
  );
}


/** Excuse time left this month and annual leave used: the same figures as My requests. */
function BalanceTiles({ emp }: { emp: Employee }) {
  const [b, setB] = useState<{ excuseLeft: number; leaveUsed: number; leaveTotal: number } | null>(null);
  useEffect(() => {
    const load = () => setB({
      excuseLeft: excuseMinutesLeftFor({ employeeId: emp.id, employeeName: emp.name }, todayISO().slice(0, 7)),
      leaveUsed: annualLeaveUsed(emp.id, new Date().getFullYear()),
      leaveTotal: annualLeaveEntitlement(emp.joined ?? "", emp.birthDate),
    });
    load();
    const offs = [onRequestsChanged(load), onHRRequestsChanged(load)];
    return () => offs.forEach(f => f());
  }, [emp]);
  if (!b) return null;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <StatTile label="Excuse time left this month" value={`${minutesLabel(b.excuseLeft)} of ${minutesLabel(EXCUSE_ALLOWANCE_MIN)}`} />
      <StatTile label={`Annual leave used · ${new Date().getFullYear()}`} value={`${b.leaveUsed} of ${b.leaveTotal} days`} />
    </div>
  );
}

/**
 * Attendance on a profile. Your own profile shows the month exactly as Attendance computes it
 * (shared `useOwnMonthPay` → `monthStats` / `payrollTotals`), so the two never disagree. Another
 * person's check-ins live on their device in this prototype, so HR sees only what managers entered,
 * labelled as such, with Finance's per-person view linked for those who can open it.
 */
export function AttendanceTab({ emp, isSelf }: { emp: Employee; isSelf: boolean; hrView: boolean }) {
  return isSelf ? <OwnAttendance emp={emp} /> : <OthersAttendance emp={emp} />;
}

function OwnAttendance({ emp }: { emp: Employee }) {
  const now = new Date();
  const [schedule] = useState(() => loadWorkSchedule());
  const { stats, pay, offDays, noRecords } = useOwnMonthPay(emp.id, emp.name, now.getFullYear(), now.getMonth(), schedule);
  const month = fmtMonth(todayISO().slice(0, 7));
  return (
    <div className="space-y-4">
      <Panel id="month-heading" title={`This month · ${month}`} description="The same figures as your Attendance page."
        actions={<Button asChild variant="outline" size="sm"><Link href="/attendance?tab=month">Open Attendance <ArrowRight aria-hidden className="h-4 w-4" /></Link></Button>}>
        {stats && pay && <MonthSummary stats={stats} pay={pay} workingDaysSoFar={workingDaysSoFar(now.getFullYear(), now.getMonth(), offDays)} absenceKnown={!noRecords} />}
      </Panel>
      <BalanceTiles emp={emp} />
    </div>
  );
}

function OthersAttendance({ emp }: { emp: Employee }) {
  const identity = useIdentity();
  const [adj, setAdj] = useState<{ deduction: number; bonus: number } | null>(null);
  useEffect(() => {
    const load = () => { const n = new Date(); setAdj(monthAdjustments(deductionsForEmployeeInMonth(emp.id, n.getFullYear(), n.getMonth()))); };
    load();
    return onCRMChanged(load);
  }, [emp]);
  const month = fmtMonth(todayISO().slice(0, 7));
  const financeHref = `/finance?tab=attendance&employee=${encodeURIComponent(emp.id)}`;
  const canOpenFinance = canAccessRoute("/finance", identity.employeeRole) && hasPermission(identity.employeeRole, "view_team_attendance");
  return (
    <div className="space-y-4">
      {/* Say first what this tab cannot show, and where to find it (critique PF3-F1). */}
      <div className="flex flex-col gap-3 rounded-md border border-border bg-surface-raised p-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="max-w-[72ch] text-sm text-secondary">
          Check-ins, late arrivals and their deductions are kept on each person&apos;s own device in this prototype, so they are not shown here.
        </p>
        {canOpenFinance && (
          <Button asChild variant="outline" size="sm" className="shrink-0 self-start sm:self-auto">
            <Link href={financeHref}>See {emp.name.split(" ")[0]}&apos;s month in Finance</Link>
          </Button>
        )}
      </div>
      {adj && (
        <div className="grid gap-3 sm:grid-cols-2">
          <StatTile label={`Manager deductions · ${month}`} tone={adj.deduction > 0 ? "danger" : "default"} value={adj.deduction > 0 ? `−${adj.deduction}d` : "0"}
            sub="Entered by managers. Late-arrival deductions are not included." />
          <StatTile label={`Manager bonuses · ${month}`} tone={adj.bonus > 0 ? "success" : "default"} value={adj.bonus > 0 ? `+${adj.bonus}d` : "0"} sub="Entered by managers" />
        </div>
      )}
      <BalanceTiles emp={emp} />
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
