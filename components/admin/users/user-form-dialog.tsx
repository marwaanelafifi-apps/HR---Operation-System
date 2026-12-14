"use client";

import { useState } from "react";
import { useIdentity } from "@/components/identity-context";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { logAuditEvent } from "@/lib/audit-log";
import { saveDepartment, type Department } from "@/lib/departments-store";
import { hasLoginCredential, STATUS_LIST, type Employee } from "@/lib/employees-store";
import { nameInitials } from "@/lib/format";
import { scorePassword } from "@/lib/password-policy";
import { loadRoles } from "@/lib/permissions-store";
import { isCustomRole, roleOptions, userChangeBlocked } from "@/lib/user-admin";
import { EmployeeNamePicker } from "./employee-name-picker";
import { PasswordField } from "./password-field";
import { saveUserAccount, type UserForm } from "./save-user";

export type UserFormTarget = { mode: "add"; link?: Employee } | { mode: "edit"; emp: Employee };

/** Add or edit a user's sign-in: email, optional first password (hash only), role, status, groups. */
export function UserFormDialog({ target, emps, depts, canManageSignIns, onSaved, onDone, onClose }: {
  target: UserFormTarget;
  /** `users_manage` (Phase 7 A3): without it there is no first-password field. */
  canManageSignIns: boolean;
  emps: Employee[];
  depts: Department[];
  onSaved: () => void;
  /** Called once after a successful save with a short confirmation. */
  onDone: (message: string) => void;
  onClose: () => void;
}) {
  const identity = useIdentity();
  const editing = target.mode === "edit" ? target.emp : null;
  const start = editing ?? (target.mode === "add" ? target.link : undefined);
  const [form, setForm] = useState<UserForm>({
    name: start?.name ?? "", email: start?.email ?? "", password: "",
    role: start?.role || "Broker", status: start?.status || "Active",
  });
  const [linkedId, setLinkedId] = useState<string | null>(target.mode === "add" ? target.link?.id ?? null : null);
  const [nameSearch, setNameSearch] = useState(start?.name ?? "");
  const [showDrop, setShowDrop] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  /** Group ticks wait for Save, like every other field (department id → member). */
  const [groupEdits, setGroupEdits] = useState<Record<string, boolean>>({});

  const roles = roleOptions(loadRoles(), form.role);
  const pickable = emps.filter(e => !hasLoginCredential(e));
  const options = pickable.filter(e => !nameSearch || e.name.toLowerCase().includes(nameSearch.toLowerCase())).slice(0, 8);
  const exactMatch = pickable.some(e => e.name.toLowerCase() === nameSearch.toLowerCase());
  const groupEmp = editing ?? (linkedId ? emps.find(e => e.id === linkedId) ?? null : null);

  async function save() {
    if (!editing && !form.name.trim() && !linkedId) { setError("Pick an employee or type a name."); return; }
    if (editing) {
      const blocked = userChangeBlocked(editing, { kind: "update", role: form.role, status: form.status }, identity.employeeId, emps);
      if (blocked) { setError(blocked); return; }
    }
    if (editing && editing.status !== "Inactive" && form.status === "Inactive" && !confirmDeactivate) {
      setConfirmDeactivate(true);
      setError(`${editing.name} will be marked Inactive. Press "Deactivate and save" to confirm.`);
      return;
    }
    if (form.password && !scorePassword(form.password).meetsMinimum) {
      setError("The password doesn't meet the minimum requirements."); return;
    }
    setError(""); setSaving(true);
    try {
      await saveUserAccount({ form, editing, linkedEmpId: linkedId, emps, actor: { id: identity.employeeId, name: identity.employeeName } });
      if (groupEmp) {
        for (const d of depts) {
          const want = groupEdits[d.id];
          if (want === undefined || want === d.memberIds.includes(groupEmp.id)) continue;
          saveDepartment({ ...d, memberIds: want ? [...d.memberIds, groupEmp.id] : d.memberIds.filter(id => id !== groupEmp.id) });
        }
      }
      const changes = editing ? userChanges(editing, form) : `${form.role} · ${form.status}`;
      logAuditEvent({
        category: "admin", action: editing ? "user_updated" : "user_added",
        actorId: identity.employeeId, actorName: identity.employeeName,
        subjectId: editing?.id ?? linkedId ?? undefined, subjectName: form.name.trim() || editing?.name,
        description: editing ? `User updated: ${editing.name}` : `User added: ${form.name.trim()}`,
        details: changes || undefined,
      });
      onDone(editing ? `${editing.name} saved.` : `${form.name.trim()} added. ${form.password ? "They must change the password at first sign-in." : "Send them a welcome link from the row menu (More actions › Send welcome link)."}`);
      onSaved();
      onClose();
    } catch {
      setError("Could not save. This browser's storage may be full or unavailable; your entries are kept, try again.");
    } finally {
      setSaving(false);
    }
  }

  function toggleGroup(dept: Department, member: boolean) {
    setGroupEdits(p => ({ ...p, [dept.id]: member }));
  }

  return (
    <Dialog open onOpenChange={o => { if (!o && !saving) onClose(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg" onEscapeKeyDown={e => { if (showDrop) { e.preventDefault(); setShowDrop(false); } }}>
        <DialogHeader>
          <DialogTitle>{editing ? "Edit user" : "Add user"}</DialogTitle>
          <DialogDescription>
            {editing ? "Change how this person signs in and what role they hold." : "Give an employee a sign-in, or create a new employee with one."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {editing ? (
            <div className="flex items-center gap-3 rounded-md border border-border bg-surface-page px-3 py-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-700 text-xs font-bold text-white" aria-hidden>{nameInitials(editing.name)}</span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-primary"><bdi>{editing.name}</bdi></p>
                <p className="truncate text-xs text-muted">{editing.employeeCode || editing.id}</p>
              </div>
            </div>
          ) : (
            <EmployeeNamePicker
              nameSearch={nameSearch} linked={!!linkedId} showDrop={showDrop} options={options} exactMatch={exactMatch}
              onType={v => { setNameSearch(v); setForm(p => ({ ...p, name: v })); setLinkedId(null); setShowDrop(true); }}
              onShowDrop={setShowDrop}
              onPick={e => { setNameSearch(e.name); setLinkedId(e.id); setForm(p => ({ ...p, name: e.name, email: e.email || p.email, role: e.role })); setShowDrop(false); }}
            />
          )}

          <FormField label="Email" htmlFor="user-email" help="Used to sign in.">
            <Input id="user-email" type="email" autoComplete="off" value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} placeholder="name@company.com" className="text-base sm:text-sm" />
          </FormField>

          {canManageSignIns && <PasswordField value={form.password} onChange={password => setForm(p => ({ ...p, password }))} showPw={showPw} onToggleShow={() => setShowPw(v => !v)} />}

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Role" help={isCustomRole(form.role) ? "Roles added in Settings › Roles can't open any page yet in this version." : undefined}>
              <Select value={form.role} onValueChange={role => setForm(p => ({ ...p, role }))}>
                <SelectTrigger aria-label="Role" className="text-base sm:text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>{roles.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
              </Select>
            </FormField>
            <FormField label="Status">
              <Select value={form.status} onValueChange={status => { setForm(p => ({ ...p, status })); setConfirmDeactivate(false); setError(""); }}>
                <SelectTrigger aria-label="Status" className="text-base sm:text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>{STATUS_LIST.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
              </Select>
            </FormField>
          </div>

          {depts.length > 0 && groupEmp && (
            <fieldset>
              <legend className="text-sm font-medium text-primary">Groups</legend>
              <p className="text-xs text-muted">Saved with the rest of the form. The group named after their department is automatic.</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {depts.map(d => {
                  const auto = !!groupEmp && d.name.toLowerCase() === (groupEmp.department || "").toLowerCase();
                  const member = !!groupEmp && (groupEdits[d.id] ?? d.memberIds.includes(groupEmp.id));
                  const id = `grp-${d.id}`;
                  return (
                    <label key={d.id} htmlFor={id} className="flex items-center gap-2.5 rounded-md border border-border px-3 py-2 text-sm text-primary has-[:disabled]:text-muted">
                      <Checkbox id={id} checked={member} disabled={auto || !groupEmp} onCheckedChange={v => toggleGroup(d, v === true)} />
                      <span className="min-w-0 flex-1 truncate"><bdi>{d.name}</bdi></span>
                      {auto && <span className="text-xs text-muted">Automatic</span>}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}

          {error && <p role="alert" className="rounded-md border border-rose-500/30 bg-danger-50 px-3 py-2 text-sm text-danger-700 dark:bg-rose-950 dark:text-rose-200">{error}</p>}
        </div>

        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={save} disabled={saving} variant={confirmDeactivate ? "destructive" : "default"}>{saving ? "Saving…" : confirmDeactivate ? "Deactivate and save" : editing ? "Save changes" : "Add user"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** "Role Broker → Sales Manager · Status Active → Inactive · email changed · password set" */
function userChanges(before: Employee, after: UserForm): string {
  const out: string[] = [];
  if (before.role !== after.role) out.push(`Role ${before.role} → ${after.role}`);
  if (before.status !== after.status) out.push(`Status ${before.status} → ${after.status}`);
  if ((before.email ?? "") !== after.email) out.push("email changed");
  if (after.password) out.push("password set");
  return out.join(" · ");
}
