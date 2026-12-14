"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronDown, Pencil, Plus, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { ToolbarSearch } from "@/components/ui/toolbar";
import { useIdentity } from "@/components/identity-context";
import { logAuditEvent } from "@/lib/audit-log";
import { addDepartment, deleteDepartment, loadDepartments, onDepartmentsChanged, saveDepartment, type Department } from "@/lib/departments-store";
import { loadEmployees, type Employee } from "@/lib/employees-store";
import { cn } from "@/lib/utils";

function nameError(name: string, depts: readonly Department[], exceptId?: string): string | null {
  const n = name.trim();
  if (!n) return "Enter a name.";
  if (depts.some(d => d.id !== exceptId && d.name.toLowerCase() === n.toLowerCase())) return `There is already a group called "${n}".`;
  return null;
}

/** Departments and groups used to target announcements. Every change is saved at once. */
export function DepartmentsTab() {
  const identity = useIdentity();
  const [status, setStatus] = useState("");
  const audit = (action: string, description: string, details?: string) =>
    logAuditEvent({ category: "admin", action, actorId: identity.employeeId, actorName: identity.employeeName, description, details });
  const [depts, setDepts] = useState<Department[] | null>(null);
  const [people, setPeople] = useState<Employee[]>([]);
  const [newName, setNewName] = useState("");
  const [newError, setNewError] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [memberQ, setMemberQ] = useState("");
  const [renaming, setRenaming] = useState<{ dept: Department; name: string; error: string } | null>(null);
  const [deleting, setDeleting] = useState<Department | null>(null);

  useEffect(() => {
    const refresh = () => setDepts(loadDepartments());
    refresh();
    setPeople(loadEmployees());
    return onDepartmentsChanged(refresh);
  }, []);

  const shownPeople = useMemo(() => {
    const q = memberQ.trim().toLowerCase();
    return people.filter(p => !q || `${p.name} ${p.role} ${p.department}`.toLowerCase().includes(q));
  }, [people, memberQ]);

  if (!depts) return <Skeleton className="h-64 w-full" aria-label="Loading departments" />;

  function add(e: React.FormEvent) {
    e.preventDefault();
    const err = nameError(newName, depts!);
    if (err) { setNewError(err); return; }
    const d = addDepartment(newName);
    audit("group_added", `Group added: ${d.name}`);
    setNewName(""); setNewError(""); setOpen(d.id);
  }

  function rename() {
    if (!renaming) return;
    const err = nameError(renaming.name, depts!, renaming.dept.id);
    if (err) { setRenaming({ ...renaming, error: err }); return; }
    saveDepartment({ ...renaming.dept, name: renaming.name.trim() });
    audit("group_renamed", `Group renamed: ${renaming.dept.name} → ${renaming.name.trim()}`);
    setRenaming(null);
  }

  function toggleMember(d: Department, id: string, on: boolean) {
    saveDepartment({ ...d, memberIds: on ? [...d.memberIds, id] : d.memberIds.filter(m => m !== id) });
    const who = people.find(p => p.id === id)?.name ?? id;
    audit(on ? "group_member_added" : "group_member_removed", `${who} ${on ? "added to" : "removed from"} ${d.name}`);
    setStatus(`${who} ${on ? "added to" : "removed from"} ${d.name}. Saved.`);
  }

  return (
    <Section title="Departments and groups" description="Announcements can be sent to a group. Changes are saved as you make them.">
      <form onSubmit={add} className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start">
        <div className="w-full sm:max-w-xs">
          <Input value={newName} onChange={e => { setNewName(e.target.value); setNewError(""); }} placeholder="e.g. Sales Team" aria-label="New group name"
            aria-invalid={!!newError} aria-describedby={newError ? "dept-error" : undefined} className="text-base sm:text-sm" />
          {newError && <p id="dept-error" className="mt-1 text-xs text-danger-700 dark:text-rose-300">{newError}</p>}
        </div>
        <Button type="submit"><Plus className="h-4 w-4" aria-hidden /> Add group</Button>
      </form>

      <p role="status" aria-live="polite" className="mb-2 text-sm text-success-700 empty:hidden dark:text-emerald-300">{status}</p>
      {depts.length === 0 ? (
        <EmptyState icon={<Users className="h-8 w-8" aria-hidden />} title="No groups yet" description="Add one to target announcements at a team." />
      ) : (
        <ul className="-mx-4 divide-y divide-border border-y border-border last:-mb-4 last:border-b-0">
          {depts.map(d => {
            const isOpen = open === d.id;
            const panelId = `dept-${d.id}-members`;
            return (
              <li key={d.id}>
                <div className="flex items-center gap-2 px-4 py-2.5">
                  <button type="button" onClick={() => { setOpen(isOpen ? null : d.id); setMemberQ(""); }} aria-expanded={isOpen} aria-controls={panelId}
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2">
                    <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted transition-transform duration-fast", isOpen && "rotate-180")} aria-hidden />
                    <span className="truncate text-sm font-semibold text-primary"><bdi>{d.name}</bdi></span>
                    <span className="shrink-0 text-xs text-muted">{d.memberIds.length} {d.memberIds.length === 1 ? "member" : "members"}</span>
                  </button>
                  <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => setRenaming({ dept: d, name: d.name, error: "" })} aria-label={`Rename ${d.name}`}>
                    <Pencil className="h-4 w-4" aria-hidden />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-9 w-9 text-muted hover:text-danger-700" onClick={() => setDeleting(d)} aria-label={`Delete ${d.name}`}>
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </Button>
                </div>
                {isOpen && (
                  <div id={panelId} className="border-t border-border bg-surface-page px-4 py-3">
                    <ToolbarSearch value={memberQ} onChange={setMemberQ} placeholder="Search people…" ariaLabel={`Search people to add to ${d.name}`} className="mb-3 w-full sm:w-64" />
                    <fieldset>
                      <legend className="sr-only">Members of {d.name}</legend>
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {shownPeople.map(p => {
                          const id = `dept-${d.id}-${p.id}`;
                          return (
                            <label key={p.id} htmlFor={id} className="flex items-center gap-2.5 rounded-md border border-border bg-surface-card px-3 py-2">
                              <Checkbox id={id} checked={d.memberIds.includes(p.id)} onCheckedChange={v => toggleMember(d, p.id, v === true)} />
                              <span className="min-w-0">
                                <span className="block truncate text-sm font-medium text-primary"><bdi>{p.name}</bdi></span>
                                <span className="block truncate text-xs text-muted">{p.role}</span>
                              </span>
                            </label>
                          );
                        })}
                      </div>
                      {shownPeople.length === 0 && <p className="text-sm text-muted">Nobody matches &ldquo;{memberQ}&rdquo;.</p>}
                    </fieldset>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={renaming !== null} onOpenChange={o => { if (!o) setRenaming(null); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Rename group</DialogTitle>
            <DialogDescription>Members and announcement targeting stay the same.</DialogDescription>
          </DialogHeader>
          <form onSubmit={e => { e.preventDefault(); rename(); }}>
            <FormField label="Name" htmlFor="rename-dept" error={renaming?.error || undefined}>
              <Input id="rename-dept" autoFocus value={renaming?.name ?? ""} onChange={e => renaming && setRenaming({ ...renaming, name: e.target.value, error: "" })} className="text-base sm:text-sm" />
            </FormField>
            <DialogFooter className="mt-4 gap-2">
              <Button type="button" variant="outline" onClick={() => setRenaming(null)}>Cancel</Button>
              <Button type="submit">Rename</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={o => { if (!o) setDeleting(null); }}
        title={`Delete ${deleting?.name ?? "this group"}?`}
        description={deleting && deleting.memberIds.length > 0
          ? `Its ${deleting.memberIds.length} ${deleting.memberIds.length === 1 ? "member stays" : "members stay"} in OpsHub; only the group goes. Announcements can no longer target it.`
          : "The group is empty. Announcements can no longer target it."}
        confirmLabel="Delete group"
        variant="danger"
        onConfirm={() => { if (deleting) { deleteDepartment(deleting.id); audit("group_deleted", `Group deleted: ${deleting.name}`, `${deleting.memberIds.length} members`); } setDeleting(null); }}
      />
    </Section>
  );
}
