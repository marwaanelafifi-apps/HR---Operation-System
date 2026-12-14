"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Users } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { ResetLinkDialog } from "@/components/reset-link-dialog";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/status-pill";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Toolbar, ToolbarFilter, ToolbarSearch } from "@/components/ui/toolbar";
import { logAuditEvent } from "@/lib/audit-log";
import { rolePillClass } from "@/lib/category-palette";
import { loadDepartments, onDepartmentsChanged, type Department } from "@/lib/departments-store";
import { deleteEmployee, hasLoginCredential, loadEmployees, STATUS_LIST, updateEmployee, type Employee } from "@/lib/employees-store";
import { fmtDateGB, lastSeenAgo, nameInitials } from "@/lib/format";
import { loadRoles, hasPermission } from "@/lib/permissions-store";
import { ANY, filterUsers, userChangeBlocked, type UserFilter } from "@/lib/user-admin";
import { cn } from "@/lib/utils";
import { UserFormDialog, type UserFormTarget } from "./user-form-dialog";
import { UserRowActions, type UserAction } from "./user-row-menu";

type Pending = { kind: "delete" | "deactivate"; emp: Employee };

export function UsersTab() {
  const identity = useIdentity();
  const canManageSignIns = hasPermission(identity.employeeRole, "users_manage");
  const [emps, setEmps] = useState<Employee[] | null>(null);
  const [depts, setDepts] = useState<Department[]>([]);
  const [filter, setFilter] = useState<UserFilter>({ q: "", role: ANY, status: ANY });
  const [form, setForm] = useState<UserFormTarget | null>(null);
  const [resetEmp, setResetEmp] = useState<Employee | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  function refresh() { setEmps(loadEmployees()); setDepts(loadDepartments()); }
  useEffect(() => {
    refresh();
    return onDepartmentsChanged(() => setDepts(loadDepartments()));
  }, []);

  // ?linkEmployee=<id> opens Add user with that employee picked, so a login can be set right after onboarding.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("linkEmployee");
    if (!id) return;
    const emp = loadEmployees().find(e => e.id === id);
    if (emp && !hasLoginCredential(emp)) setForm({ mode: "add", link: emp });
  }, []);

  const list = useMemo(() => filterUsers(emps ?? [], filter), [emps, filter]);
  const roleFilter = useMemo(() => [{ value: ANY, label: "All roles" }, ...loadRoles().map(r => ({ value: r, label: r }))], []);
  const statusFilter = [{ value: ANY, label: "All statuses" }, ...STATUS_LIST.map(s => ({ value: s, label: s }))];
  const filtered = filter.q.trim() !== "" || filter.role !== ANY || filter.status !== ANY;
  const showCreated = (emps ?? []).some(e => e.createdAt);
  const blockedFor = (emp: Employee) => ({
    delete: userChangeBlocked(emp, { kind: "delete" }, identity.employeeId, emps ?? []),
    deactivate: emp.status === "Inactive" ? null : userChangeBlocked(emp, { kind: "update", role: emp.role, status: "Inactive" }, identity.employeeId, emps ?? []),
  });

  if (!emps) return <UsersSkeleton />;

  function act(action: UserAction, emp: Employee) {
    setNotice(null);
    if (action === "edit") return setForm({ mode: "edit", emp });
    if (action === "reset") return canManageSignIns ? setResetEmp(emp) : undefined;
    if (action === "toggle-status" && emp.status === "Inactive") return setStatus(emp, "Active");
    const kind = action === "delete" ? "delete" : "deactivate";
    const blocked = userChangeBlocked(emp, kind === "delete" ? { kind } : { kind: "update", role: emp.role, status: "Inactive" }, identity.employeeId, emps ?? []);
    if (blocked) return setNotice({ tone: "error", text: blocked });
    setPending({ kind, emp });
  }

  function setStatus(emp: Employee, status: "Active" | "Inactive") {
    updateEmployee(emp.id, { status });
    logAuditEvent({
      category: "admin", action: status === "Active" ? "employee_activated" : "employee_deactivated",
      actorId: identity.employeeId, actorName: identity.employeeName,
      subjectId: emp.id, subjectName: emp.name,
      description: `${emp.name} ${status === "Active" ? "activated" : "deactivated"}`,
      details: emp.role,
    });
    refresh();
    setNotice({ tone: "ok", text: `${emp.name} is now ${status.toLowerCase()}.` });
  }

  function remove(emp: Employee) {
    deleteEmployee(emp.id);
    logAuditEvent({
      category: "admin", action: "employee_deleted",
      actorId: identity.employeeId, actorName: identity.employeeName,
      subjectId: emp.id, subjectName: emp.name,
      description: `Employee profile deleted: ${emp.name}`,
      details: `${emp.role}${emp.department ? ` · ${emp.department}` : ""}`,
    });
    refresh();
    setNotice({ tone: "ok", text: `${emp.name} was deleted.` });
  }

  return (
    <Section
      title="Users"
      description={`${emps.length} ${emps.length === 1 ? "person" : "people"} in this workspace`}
      actions={<Button size="sm" onClick={() => { setNotice(null); setForm({ mode: "add" }); }}><Plus className="h-4 w-4" aria-hidden /> Add user</Button>}
    >
      <Toolbar className="mb-4">
        <ToolbarSearch value={filter.q} onChange={q => setFilter(f => ({ ...f, q }))} placeholder="Search name, email, department…" ariaLabel="Search users" className="w-full sm:w-72" />
        <ToolbarFilter value={filter.role} options={roleFilter} onChange={role => setFilter(f => ({ ...f, role }))} ariaLabel="Role" />
        <ToolbarFilter value={filter.status} options={statusFilter} onChange={status => setFilter(f => ({ ...f, status }))} ariaLabel="Status" />
        {filtered && <Button variant="ghost" size="sm" onClick={() => setFilter({ q: "", role: ANY, status: ANY })}>Clear filters</Button>}
        <p className="ml-auto text-sm text-muted" aria-live="polite">{list.length} shown</p>
      </Toolbar>

      {notice && (
        <p role={notice.tone === "error" ? "alert" : "status"} className={cn("mb-4 rounded-md border px-3 py-2 text-sm",
          notice.tone === "error" ? "border-rose-500/30 bg-danger-50 text-danger-700 dark:bg-rose-950 dark:text-rose-200" : "border-green-500/30 bg-success-50 text-success-700 dark:bg-emerald-950 dark:text-emerald-200")}>
          {notice.text}
        </p>
      )}

      {list.length === 0 ? (
        filtered
          ? <EmptyState icon={<Users className="h-8 w-8" aria-hidden />} title="No users match" description="Try another search or clear the filters." action={<Button variant="outline" size="sm" onClick={() => setFilter({ q: "", role: ANY, status: ANY })}>Clear filters</Button>} />
          : <EmptyState icon={<Users className="h-8 w-8" aria-hidden />} title="No users yet" description="Add the first person who should sign in." />
      ) : (
        <>
          <div className="hidden overflow-x-auto lg:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Person</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Sign-in</TableHead>
                  <TableHead>Last seen</TableHead>
                  {showCreated && <TableHead>Created</TableHead>}
                  <TableHead className="w-40"><span className="sr-only">Actions</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map(emp => (
                  <TableRow key={emp.id}>
                    <TableCell><Person emp={emp} self={emp.id === identity.employeeId} /></TableCell>
                    <TableCell><RolePill role={emp.role} /></TableCell>
                    <TableCell className="text-secondary">{emp.department || "—"}</TableCell>
                    <TableCell><UserStatus status={emp.status} /></TableCell>
                    <TableCell className="text-secondary">{hasLoginCredential(emp) ? "Has a login" : "No login yet"}</TableCell>
                    <TableCell className="whitespace-nowrap text-secondary">{emp.lastSeen ? lastSeenAgo(emp.lastSeen) : "Not seen on this device"}</TableCell>
                    {showCreated && <TableCell className="whitespace-nowrap text-secondary">{fmtDateGB(emp.createdAt)}</TableCell>}
                    <TableCell><UserRowActions emp={emp} onAction={act} blocked={blockedFor(emp)} canManageSignIns={canManageSignIns} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <ul className="-mx-4 divide-y divide-border border-y border-border last:-mb-4 last:border-b-0 lg:hidden">
            {list.map(emp => (
              <li key={emp.id} className="px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <Person emp={emp} self={emp.id === identity.employeeId} />
                  <UserRowActions emp={emp} onAction={act} blocked={blockedFor(emp)} canManageSignIns={canManageSignIns} />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <RolePill role={emp.role} />
                  <UserStatus status={emp.status} />
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                  <dt className="text-muted">Department</dt><dd className="text-secondary">{emp.department || "—"}</dd>
                  <dt className="text-muted">Sign-in</dt><dd className="text-secondary">{hasLoginCredential(emp) ? "Has a login" : "No login yet"}</dd>
                  <dt className="text-muted">Last seen</dt><dd className="text-secondary">{emp.lastSeen ? lastSeenAgo(emp.lastSeen) : "Not seen on this device"}</dd>
                </dl>
              </li>
            ))}
          </ul>
        </>
      )}

      {form && <UserFormDialog target={form} emps={emps} depts={depts} canManageSignIns={canManageSignIns} onSaved={refresh} onDone={text => setNotice({ tone: "ok", text })} onClose={() => setForm(null)} />}
      {resetEmp && <ResetLinkDialog employee={resetEmp} onClose={() => setResetEmp(null)} />}
      <ConfirmDialog
        open={pending?.kind === "delete"}
        onOpenChange={o => { if (!o) setPending(null); }}
        title={`Delete ${pending?.emp.name ?? "this employee"}?`}
        description="This deletes the whole employee record, not only the login: profile, role, salary and contact details. It cannot be undone. To keep their record, deactivate them instead."
        confirmLabel="Delete employee"
        variant="danger"
        onConfirm={() => { if (pending) remove(pending.emp); setPending(null); }}
      />
      <ConfirmDialog
        open={pending?.kind === "deactivate"}
        onOpenChange={o => { if (!o) setPending(null); }}
        title={`Deactivate ${pending?.emp.name ?? "this user"}?`}
        description="They are marked Inactive across OpsHub; their record and history stay and you can activate them again. They can no longer sign in, and a session they have open ends within a minute."
        confirmLabel="Deactivate"
        onConfirm={() => { if (pending) setStatus(pending.emp, "Inactive"); setPending(null); }}
      />
    </Section>
  );
}

function Person({ emp, self }: { emp: Employee; self: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-700 text-xs font-bold text-white" aria-hidden>{nameInitials(emp.name)}</span>
      <div className="min-w-0">
        <p className="truncate font-semibold text-primary">{emp.name}{self && <span className="ml-1.5 text-xs font-normal text-muted">(you)</span>}</p>
        <p className="truncate text-xs text-muted">{emp.email || "No email"}</p>
      </div>
    </div>
  );
}

function RolePill({ role }: { role: string }) {
  return <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold", rolePillClass(role))}>{role || "No role"}</span>;
}

function UserStatus({ status }: { status: string }) {
  return <StatusPill status={status} tone={status === "Active" ? "success" : "neutral"} />;
}

function UsersSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading users">
      <Skeleton className="h-10 w-full max-w-md" />
      {[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-14 w-full" />)}
    </div>
  );
}
