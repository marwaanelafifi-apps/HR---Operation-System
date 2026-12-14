"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { SortableHead } from "@/components/ui/sortable-head";
import { StatusPill } from "@/components/ui/status-pill";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { rolePillClass } from "@/lib/category-palette";
import { avatarBg, nameInitials } from "@/lib/format";
import { joinedLabel, probationLabel, probationState, type EmployeeSort, type EmployeeSortKey } from "@/lib/hr-employees";
import type { Employee } from "@/lib/employees-store";
import { cn } from "@/lib/utils";

export const profileHref = (id: string) => `/profile?employeeId=${encodeURIComponent(id)}`;

export function EmployeeAvatar({ emp, className }: { emp: Pick<Employee, "name" | "photoData">; className?: string }) {
  if (emp.photoData) {
    // eslint-disable-next-line @next/next/no-img-element -- data URL from the employee record
    return <img src={emp.photoData} alt="" className={cn("h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-border", className)} />;
  }
  return (
    <span aria-hidden className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-semibold", avatarBg(emp.name), className)}>
      {nameInitials(emp.name)}
    </span>
  );
}

export function RolePill({ role }: { role: string }) {
  return <span className={cn("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold", rolePillClass(role))}>{role}</span>;
}

export function EmployeeStatusPill({ status }: { status: string }) {
  return <StatusPill status={status} tone={status === "Active" || status === "In field" ? "success" : "neutral"} />;
}

/** Nothing when there is no running probation; amber once a decision is due. */
export function ProbationBadge({ emp }: { emp: Employee }) {
  const label = probationLabel(emp);
  if (!label) return null;
  const st = probationState(emp);
  return <Badge tone={st === "on" ? "info" : "warning"} className="py-0.5">{label}</Badge>;
}

/** Table from 1024 px (sortable), cards below. Each row opens the employee's profile. */
export function EmployeesList({ list, sort, onSort }: { list: Employee[]; sort: EmployeeSort; onSort: (k: EmployeeSortKey) => void }) {
  return (
    <>
      <div className="hidden overflow-hidden rounded-lg border border-border bg-surface-card shadow-sm lg:block">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <SortableHead label="Employee" col="name" sort={sort} onSort={onSort} />
              <SortableHead label="Role" col="role" sort={sort} onSort={onSort} />
              <SortableHead label="Department" col="department" sort={sort} onSort={onSort} />
              <SortableHead label="Status" col="status" sort={sort} onSort={onSort} />
              <SortableHead label="Joined" col="joined" sort={sort} onSort={onSort} />
              <SortableHead label="Probation" col="probation" sort={sort} onSort={onSort} />
              <th className="w-10"><span className="sr-only">Open</span></th>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.map(emp => (
              <TableRow key={emp.id} className="relative cursor-pointer">
                <TableCell>
                  <div className="flex items-center gap-3">
                    <EmployeeAvatar emp={emp} />
                    <div className="min-w-0">
                      {/* The name link covers the row, so the whole row opens the profile. */}
                      <Link href={profileHref(emp.id)}
                        className="block max-w-[18rem] truncate font-semibold text-primary after:absolute after:inset-0 hover:text-link focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">
                        {emp.name}
                      </Link>
                      <p className="max-w-[18rem] truncate text-xs text-muted">{emp.title || emp.email}{emp.employeeCode ? ` · ${emp.employeeCode}` : ""}</p>
                    </div>
                  </div>
                </TableCell>
                <TableCell><RolePill role={emp.role} /></TableCell>
                <TableCell className="text-secondary">{emp.department || "—"}</TableCell>
                <TableCell><EmployeeStatusPill status={emp.status} /></TableCell>
                <TableCell className="whitespace-nowrap tabular-nums text-secondary">{joinedLabel(emp.joined)}</TableCell>
                <TableCell><ProbationBadge emp={emp} /></TableCell>
                <TableCell><ChevronRight aria-hidden className="h-4 w-4 text-muted" /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ul className="space-y-2 lg:hidden">
        {list.map(emp => (
          <li key={emp.id}>
            <Link href={profileHref(emp.id)}
              className="flex min-w-0 items-start gap-3 rounded-lg border border-border bg-surface-card p-3 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600">
              <EmployeeAvatar emp={emp} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-primary"><bdi>{emp.name}</bdi></span>
                <span className="mt-0.5 block truncate text-sm text-secondary">{emp.title || emp.department || emp.email}</span>
                <span className="mt-2 flex flex-wrap items-center gap-1.5">
                  <RolePill role={emp.role} />
                  <EmployeeStatusPill status={emp.status} />
                  <ProbationBadge emp={emp} />
                </span>
                <span className="mt-1.5 block text-xs text-muted">{emp.department || "No department"} · Joined {joinedLabel(emp.joined)}</span>
              </span>
              <ChevronRight aria-hidden className="mt-1 h-4 w-4 shrink-0 text-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
