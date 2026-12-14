"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/status-pill";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { loadAuditLog } from "@/lib/audit-log";
import { downloadCsv, toCsv } from "@/lib/csv";
import { loadEmployees } from "@/lib/employees-store";
import { salaryRows, type SalaryRow } from "@/lib/finance-view";
import { fmtDateGB, fmtEGPFull, todayISO } from "@/lib/format";

/** Finance › Salaries: read-only (HR enters and changes salaries in the employee profile). */
export function SalariesSection() {
  const [rows, setRows] = useState<SalaryRow[] | null>(null);
  const [done, setDone] = useState("");
  useEffect(() => { setRows(salaryRows(loadEmployees(), loadAuditLog())); }, []);
  if (!rows) return <Skeleton className="h-64 w-full" />;
  const missing = rows.filter(r => r.salary === null && r.status !== "Inactive").length;

  function exportCsv() {
    const data = rows!.map(r => [r.name, r.role, r.department, r.status, r.salary ?? "Not set by HR", r.changedAt ? fmtDateGB(r.changedAt) : "", r.changedBy ?? ""]);
    downloadCsv(`salaries-${todayISO()}.csv`, toCsv(["Name", "Role", "Department", "Status", "Monthly salary (EGP)", "Last changed", "Changed by"], data));
    setDone(`Downloaded ${data.length} rows.`);
  }

  const changed = (r: SalaryRow) => r.changedAt ? `${fmtDateGB(r.changedAt)}${r.changedBy ? ` · ${r.changedBy}` : ""}` : "—";
  const amount = (r: SalaryRow) => r.salary !== null ? <span className="tabular-nums">{fmtEGPFull(r.salary)}</span> : <StatusPill status="Not set by HR" tone="warning" />;

  return (
    <Section title="Salaries" description="Read-only. HR enters and changes salaries in each employee's profile; every change is in the audit trail."
      actions={<Button variant="outline" className="h-11 shrink-0 whitespace-nowrap" onClick={exportCsv}><Download className="h-4 w-4" aria-hidden />Export CSV</Button>}>
      <p role="status" className="mb-3 text-sm text-success-700 dark:text-emerald-300">{done}</p>
      {missing > 0 && <p className="mb-3 text-sm text-warning-700 dark:text-amber-200">{missing} active {missing === 1 ? "person has" : "people have"} no salary yet. Ask HR to set it before closing payroll.</p>}
      {rows.length === 0 ? <EmptyState title="No employees" description="Employees appear here once HR adds them." /> : (
        <>
          <div className="hidden lg:block">
            <Table>
              <TableHeader><TableRow>
                <TableHead>Name</TableHead><TableHead>Role</TableHead><TableHead>Department</TableHead>
                <TableHead className="text-right">Monthly salary</TableHead><TableHead>Last changed</TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {rows.map(r => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium text-primary">{r.name}{r.status === "Inactive" && <span className="ml-2 text-xs text-muted">(inactive)</span>}</TableCell>
                    <TableCell>{r.role}</TableCell><TableCell>{r.department}</TableCell>
                    <TableCell className="text-right">{amount(r)}</TableCell><TableCell className="text-secondary">{changed(r)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <ul className="space-y-3 lg:hidden">
            {rows.map(r => (
              <li key={r.id} className="rounded-lg border bg-surface-card p-4">
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0"><span className="block font-medium text-primary"><bdi>{r.name}</bdi></span><span className="block text-xs text-muted">{r.role} · {r.department}</span></p>
                  <div className="shrink-0">{amount(r)}</div>
                </div>
                <p className="mt-2 text-xs text-muted">Last changed: {changed(r)}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </Section>
  );
}
