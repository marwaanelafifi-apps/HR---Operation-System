"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, SearchX, UserPlus, Users } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { downloadCsv, toCsv } from "@/lib/csv";
import { todayISO } from "@/lib/format";
import { employeeExport, openableEmployees } from "@/lib/profile-access";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Toolbar, ToolbarSearch } from "@/components/ui/toolbar";
import { DEPARTMENTS_LIST, ROLES_LIST, STATUS_LIST, loadEmployees, type Employee } from "@/lib/employees-store";
import { loadDepartments, onDepartmentsChanged } from "@/lib/departments-store";
import {
  DEFAULT_EMPLOYEE_SORT, EMPTY_EMPLOYEE_FILTERS, PROBATION_FILTER_LABEL, filterEmployees, hasEmployeeFilters, optionsFrom,
  sortEmployees, toggleEmployeeSort, type EmployeeFilters, type ProbationFilter,
} from "@/lib/hr-employees";
import { cn } from "@/lib/utils";
import { AddEmployeeDialog } from "./add-employee-dialog";
import { EmployeesList, profileHref } from "./employees-list";
import { NewHiresPanel } from "./new-hires-panel";

function FilterSelect({ label, value, onChange, options, className }: {
  label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; className?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className={cn("h-9 w-full gap-2 text-base sm:w-auto sm:min-w-[9.5rem] sm:text-sm", className)}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>{options.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
    </Select>
  );
}

/**
 * HR › Employees: everyone the viewer may open (lib/profile-access), filterable and sortable; a
 * row opens the full profile page. The CSV export holds the filtered rows and only the columns the
 * same rule allows.
 */
export function EmployeesTab() {
  const router = useRouter();
  const identity = useIdentity();
  const [emps, setEmps] = useState<Employee[]>([]);
  const [depts, setDepts] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [filters, setFilters] = useState<EmployeeFilters>(EMPTY_EMPLOYEE_FILTERS);
  const [sort, setSort] = useState(DEFAULT_EMPLOYEE_SORT);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    setEmps(openableEmployees(identity, loadEmployees()));
    const readDepts = () => setDepts(loadDepartments().map(d => d.name));
    readDepts();
    setLoaded(true);
    return onDepartmentsChanged(readDepts);
  }, [identity]);

  function exportCsv() {
    const { headers, rows } = employeeExport(identity, shown);
    downloadCsv(`employees-${todayISO()}.csv`, toCsv(headers, rows));
  }

  const set = (patch: Partial<EmployeeFilters>) => setFilters(f => ({ ...f, ...patch }));
  const shown = useMemo(() => sortEmployees(filterEmployees(emps, filters), sort), [emps, filters, sort]);
  const deptOptions = optionsFrom(depts.length ? depts : DEPARTMENTS_LIST, emps.map(e => e.department));
  const roleOptions = optionsFrom(ROLES_LIST, emps.map(e => e.role));
  const statusOptions = optionsFrom(STATUS_LIST, emps.map(e => e.status));
  const filtered = hasEmployeeFilters(filters);

  if (!loaded) return <div className="space-y-3" aria-busy="true" aria-label="Loading employees"><Skeleton className="h-10 w-full" /><Skeleton className="h-72 w-full" /></div>;

  return (
    <div className="space-y-4">
      <NewHiresPanel />

      <Toolbar className="items-stretch sm:items-center">
        <ToolbarSearch value={filters.search} onChange={v => set({ search: v })} placeholder="Search name, email or code" className="w-full sm:w-72" />
        <FilterSelect label="Department" value={filters.department} onChange={v => set({ department: v })}
          options={[{ value: "All", label: "All departments" }, ...deptOptions.map(d => ({ value: d, label: d }))]} />
        <FilterSelect label="Role" value={filters.role} onChange={v => set({ role: v })}
          options={[{ value: "All", label: "All roles" }, ...roleOptions.map(r => ({ value: r, label: r }))]} />
        <FilterSelect label="Status" value={filters.status} onChange={v => set({ status: v })}
          options={[{ value: "All", label: "Any status" }, ...statusOptions.map(s => ({ value: s, label: s }))]} />
        <FilterSelect label="Probation" value={filters.probation} onChange={v => set({ probation: v as ProbationFilter })}
          options={(Object.keys(PROBATION_FILTER_LABEL) as ProbationFilter[]).map(k => ({ value: k, label: PROBATION_FILTER_LABEL[k] }))} />
        {filtered && <Button variant="ghost" size="sm" className="h-9" onClick={() => setFilters(EMPTY_EMPLOYEE_FILTERS)}>Clear filters</Button>}
        <Button variant="outline" className="h-9 sm:ml-auto" onClick={exportCsv} disabled={shown.length === 0}><Download aria-hidden className="h-4 w-4" /> Export CSV</Button>
        <Button className="h-9" onClick={() => setAdding(true)}><UserPlus aria-hidden className="h-4 w-4" /> Add employee</Button>
      </Toolbar>

      <p className="text-sm text-muted" aria-live="polite">
        {shown.length === emps.length ? `${emps.length} employee${emps.length === 1 ? "" : "s"}` : `${shown.length} of ${emps.length} employees`}
      </p>

      {emps.length === 0 ? (
        <EmptyState className="rounded-lg border border-border bg-surface-card" icon={<Users className="h-8 w-8" aria-hidden />}
          title="No employees yet" description="Add the first employee, or onboard an accepted candidate from Recruitment."
          action={<Button onClick={() => setAdding(true)}><UserPlus aria-hidden className="h-4 w-4" /> Add employee</Button>} />
      ) : shown.length === 0 ? (
        <EmptyState className="rounded-lg border border-border bg-surface-card" icon={<SearchX className="h-8 w-8" aria-hidden />}
          title="No employees match these filters" description="Change or clear the filters to see more."
          action={<Button variant="outline" onClick={() => setFilters(EMPTY_EMPLOYEE_FILTERS)}>Clear filters</Button>} />
      ) : (
        <EmployeesList list={shown} sort={sort} onSort={k => setSort(s => toggleEmployeeSort(s, k))} />
      )}

      <AddEmployeeDialog open={adding} onOpenChange={setAdding} employees={emps} departments={deptOptions}
        onCreated={emp => router.push(profileHref(emp.id))} />
    </div>
  );
}
