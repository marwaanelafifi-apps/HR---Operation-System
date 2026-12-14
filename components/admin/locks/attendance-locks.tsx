"use client";

import { useEffect, useMemo, useState } from "react";
import { Users } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { EmptyState } from "@/components/ui/empty-state";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { ToolbarSearch } from "@/components/ui/toolbar";
import { bypassRows, matchesPerson, withBypass, type BypassRow } from "@/lib/attendance-bypass";
import { logAuditEvent } from "@/lib/audit-log";
import { loadEmployees } from "@/lib/employees-store";
import { attendanceUnlocks } from "@/lib/mock-data";
import { loadUnlocks, saveUnlocks } from "@/lib/office-location";

const DEMO_DEFAULTS = Object.fromEntries(attendanceUnlocks.map(u => [u.employeeId, u.unlocked]));

/** Who may check in outside the office radius. Each change is saved at once and audit-logged. */
export function AttendanceTab() {
  const identity = useIdentity();
  const [rows, setRows] = useState<BypassRow[] | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => { setRows(bypassRows(loadEmployees(), loadUnlocks(), DEMO_DEFAULTS)); }, []);
  const shown = useMemo(() => (rows ?? []).filter(r => matchesPerson(r, q)), [rows, q]);

  if (!rows) return <Skeleton className="h-64 w-full" aria-label="Loading attendance locks" />;
  const onCount = rows.filter(r => r.bypass).length;

  function toggle(row: BypassRow, on: boolean) {
    const map = withBypass(rows!, row.id, on);
    saveUnlocks(map);
    setRows(rows!.map(r => r.id === row.id ? { ...r, bypass: on } : r));
    logAuditEvent({
      category: "admin", action: on ? "attendance_bypass_on" : "attendance_bypass_off",
      actorId: identity.employeeId, actorName: identity.employeeName,
      subjectId: row.id, subjectName: row.name,
      description: on ? `${row.name} may check in from any location` : `${row.name} must check in within the office radius`,
    });
    setStatus(`${row.name}: ${on ? "may check in from anywhere" : "office radius enforced"}. Saved.`);
  }

  return (
    <Section title="Attendance location" description={`${onCount} ${onCount === 1 ? "person may" : "people may"} check in from anywhere. Everyone else must be within the office radius.`}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <ToolbarSearch value={q} onChange={setQ} placeholder="Search people…" ariaLabel="Search people" className="w-full sm:w-64" />
        <p role="status" aria-live="polite" className="text-sm text-success-700 dark:text-emerald-300">{status}</p>
      </div>
      {shown.length === 0 ? (
        <EmptyState icon={<Users className="h-8 w-8" aria-hidden />} title="Nobody matches" description="Try another name, role or department." />
      ) : (
        <ul className="-mx-4 divide-y divide-border border-y border-border last:-mb-4 last:border-b-0">
          {shown.map(r => (
            <li key={r.id} className="flex items-center gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-primary"><bdi>{r.name}</bdi></p>
                <p className="truncate text-xs text-muted">{r.role}{r.department ? ` · ${r.department}` : ""}</p>
              </div>
              <span className={r.bypass ? "text-xs font-semibold text-warning-700 dark:text-amber-300" : "text-xs text-muted"}>{r.bypass ? "Anywhere" : "Office only"}</span>
              <Switch checked={r.bypass} onCheckedChange={v => toggle(r, v)} aria-label={`${r.name} may check in from any location`} />
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-muted">A check-in made with this on is marked in the person&rsquo;s attendance record. Every change appears in the Audit Trail.</p>
    </Section>
  );
}
