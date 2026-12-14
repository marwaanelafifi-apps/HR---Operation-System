"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { SaveBar } from "@/components/admin/shared/save-bar";
import { useUnsavedGuard } from "@/components/admin/shared/unsaved-guard";
import { useIdentity } from "@/components/identity-context";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Section } from "@/components/ui/section";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { logAuditEvent } from "@/lib/audit-log";
import { loadEmployees, updateEmployee } from "@/lib/employees-store";
import { loadPermissions, loadRoles, savePermissions, saveRoles } from "@/lib/permissions-store";
import { addRoleTo, changedSwitches, isBuiltInRole, removeRoleFrom, renameRoleIn, roleNameError, ROLE_NAME_MAX, type PermissionMatrix } from "@/lib/role-matrix";
import { PermissionList, PermissionMatrixTable } from "./permission-matrix";

/**
 * Settings › Roles. Switch changes wait for Save. Adding, renaming or deleting a custom role
 * is saved at once and never saves pending switch changes along with it.
 */
export function PermissionsTab() {
  const identity = useIdentity();
  const [roles, setRoles] = useState<string[] | null>(null);
  const [saved, setSaved] = useState<PermissionMatrix>({});
  const [perms, setPerms] = useState<PermissionMatrix>({});
  const [holders, setHolders] = useState<Record<string, number>>({});
  const [mobileRole, setMobileRole] = useState("");
  const [newRole, setNewRole] = useState("");
  const [newRoleError, setNewRoleError] = useState("");
  const [renaming, setRenaming] = useState<{ from: string; to: string; error: string } | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  function countHolders() {
    const counts: Record<string, number> = {};
    for (const e of loadEmployees()) counts[e.role] = (counts[e.role] ?? 0) + 1;
    setHolders(counts);
  }
  useEffect(() => {
    const r = loadRoles();
    const p = loadPermissions();
    setRoles(r); setSaved(p); setPerms(p); setMobileRole(r[0] ?? "");
    countHolders();
  }, []);

  const changes = changedSwitches(saved, perms);
  useUnsavedGuard(changes > 0);
  useEffect(() => {
    if (changes === 0) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [changes]);

  if (!roles) return <Skeleton className="h-96 w-full" aria-label="Loading roles" />;

  const audit = (action: string, description: string, details?: string) => logAuditEvent({
    category: "admin", action, actorId: identity.employeeId, actorName: identity.employeeName, description, details,
  });

  /** Structural change: apply to the saved matrix (and persist it) and to the edited one. */
  function structural(nextRoles: string[], fn: (m: PermissionMatrix) => PermissionMatrix) {
    const nextSaved = fn(saved);
    saveRoles(nextRoles);
    savePermissions(nextSaved);
    setRoles(nextRoles); setSaved(nextSaved); setPerms(fn(perms));
  }

  function addRole() {
    const name = newRole.trim();
    const err = roleNameError(name, roles!);
    if (err) { setNewRoleError(err); return; }
    structural([...roles!, name], m => addRoleTo(m, name));
    audit("role_added", `Role added: ${name}`);
    setNewRole(""); setNewRoleError(""); setMobileRole(name);
  }

  function renameRole() {
    if (!renaming) return;
    const to = renaming.to.trim();
    if (to === renaming.from) { setRenaming(null); return; }
    const err = roleNameError(to, roles!, renaming.from);
    if (err) { setRenaming({ ...renaming, error: err }); return; }
    structural(roles!.map(r => r === renaming.from ? to : r), m => renameRoleIn(m, renaming.from, to));
    for (const e of loadEmployees()) if (e.role === renaming.from) updateEmployee(e.id, { role: to });
    audit("role_renamed", `Role renamed: ${renaming.from} → ${to}`);
    if (mobileRole === renaming.from) setMobileRole(to);
    countHolders();
    setRenaming(null);
  }

  function deleteRole(role: string) {
    const next = roles!.filter(r => r !== role);
    structural(next, m => removeRoleFrom(m, role));
    audit("role_deleted", `Role deleted: ${role}`, `${holders[role] ?? 0} people held it`);
    if (mobileRole === role) setMobileRole(next[0] ?? "");
  }

  function save() {
    savePermissions(perms);
    audit("permissions_saved", "Role permissions changed", `${changes} switch${changes === 1 ? "" : "es"}`);
    setSaved(perms); setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 2500);
  }

  const toggle = (role: string, key: string, on: boolean) => {
    setPerms(p => ({ ...p, [role]: { ...p[role], [key]: on } }));
    setJustSaved(false);
  };
  const deletingHolders = deleting ? holders[deleting] ?? 0 : 0;

  return (
    <div className="space-y-6">
      <Section title="Permissions" description="Tick what each role may do. Built-in roles can't be renamed or deleted, and the pages each one opens are fixed in this version.">
        <div className="hidden md:block">
          <PermissionMatrixTable roles={roles} perms={perms} saved={saved} holders={holders} onToggle={toggle}
            onRename={r => setRenaming({ from: r, to: r, error: "" })} onDelete={setDeleting} />
        </div>
        <div className="space-y-4 md:hidden">
          <FormField label="Role">
            <Select value={mobileRole} onValueChange={setMobileRole}>
              <SelectTrigger aria-label="Role" className="h-11 text-base"><SelectValue /></SelectTrigger>
              <SelectContent>{roles.map(r => <SelectItem key={r} value={r}>{r} ({holders[r] ?? 0})</SelectItem>)}</SelectContent>
            </Select>
          </FormField>
          {mobileRole && <PermissionList role={mobileRole} perms={perms} saved={saved} onToggle={toggle} />}
          {mobileRole && (
            <MobileRoleActions role={mobileRole} onRename={r => setRenaming({ from: r, to: r, error: "" })} onDelete={setDeleting} />
          )}
        </div>
      </Section>

      <Section title="Add a role" description="A new role starts with every switch off. Roles added here can't open any page yet in this version.">
        <form className="flex flex-col gap-2 sm:flex-row sm:items-start" onSubmit={e => { e.preventDefault(); addRole(); }}>
          <div className="w-full sm:max-w-xs">
            <Input value={newRole} maxLength={ROLE_NAME_MAX + 10} onChange={e => { setNewRole(e.target.value); setNewRoleError(""); }}
              placeholder="e.g. Team Leader" aria-label="New role name" aria-invalid={!!newRoleError} aria-describedby={newRoleError ? "new-role-error" : undefined} className="text-base sm:text-sm" />
            {newRoleError && <p id="new-role-error" className="mt-1 text-xs text-danger-700 dark:text-rose-300">{newRoleError}</p>}
          </div>
          <Button type="submit"><Plus className="h-4 w-4" aria-hidden /> Add role</Button>
        </form>
      </Section>

      <SaveBar dirty={changes > 0} saved={justSaved} onSave={save} onDiscard={() => setPerms(saved)} saveLabel="Save permissions"
        note={`${changes} switch${changes === 1 ? "" : "es"} changed`} />

      <Dialog open={renaming !== null} onOpenChange={o => { if (!o) setRenaming(null); }}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Rename role</DialogTitle>
            <DialogDescription>{renaming && (holders[renaming.from] ?? 0) > 0 ? `The ${holders[renaming.from]} people who hold it move to the new name.` : "Nobody holds this role yet."}</DialogDescription>
          </DialogHeader>
          <form onSubmit={e => { e.preventDefault(); renameRole(); }}>
            <FormField label="Role name" htmlFor="rename-role" error={renaming?.error || undefined}>
              <Input id="rename-role" autoFocus value={renaming?.to ?? ""} onChange={e => renaming && setRenaming({ ...renaming, to: e.target.value, error: "" })} className="text-base sm:text-sm" />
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
        title={`Delete the role "${deleting ?? ""}"?`}
        description={deletingHolders > 0
          ? `${deletingHolders} ${deletingHolders === 1 ? "person still holds" : "people still hold"} it and will keep the name with no permissions. Move them to another role in Users first if they need access.`
          : "Nobody holds this role. Its permissions are removed."}
        confirmLabel="Delete role"
        variant="danger"
        onConfirm={() => { if (deleting) deleteRole(deleting); setDeleting(null); }}
      />
    </div>
  );
}

function MobileRoleActions({ role, onRename, onDelete }: { role: string; onRename: (r: string) => void; onDelete: (r: string) => void }) {
  if (isBuiltInRole(role)) return <p className="text-xs text-muted">{role} is a built-in role: it can&rsquo;t be renamed or deleted.</p>;
  return (
    <div className="flex gap-2">
      <Button variant="outline" size="sm" onClick={() => onRename(role)}>Rename role</Button>
      <Button variant="outline" size="sm" className="text-danger-700 dark:text-rose-300" onClick={() => onDelete(role)}>Delete role</Button>
    </div>
  );
}
