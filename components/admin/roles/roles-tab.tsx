"use client";

import { useEffect, useState } from "react";
import { Check, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PERMISSION_DEFS, DEFAULT_PERMISSIONS, loadPermissions, savePermissions, loadRoles, saveRoles } from "@/lib/permissions-store";

/* ── Role permissions ── */
export function PermissionsTab() {
  const [roles, setRoles] = useState<string[]>([]);
  const [perms, setPerms] = useState<Record<string, Record<string, boolean>>>(DEFAULT_PERMISSIONS);
  const [saved, setSaved] = useState(false);
  const [newRole, setNewRole] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState("");
  const [confirmDel, setConfirmDel] = useState<string | null>(null);

  function refresh() { setRoles(loadRoles()); setPerms(loadPermissions()); }
  useEffect(() => { refresh(); }, []);

  const toggle = (role: string, perm: string) => {
    setPerms(p => ({ ...p, [role]: { ...p[role], [perm]: !p[role]?.[perm] } }));
    setSaved(false);
  };

  function addRole() {
    const name = newRole.trim();
    if (!name || roles.includes(name)) return;
    const nextRoles = [...roles, name];
    const nextPerms = { ...perms, [name]: Object.fromEntries(PERMISSION_DEFS.map(p => [p.key, false])) };
    saveRoles(nextRoles); savePermissions(nextPerms);
    setRoles(nextRoles); setPerms(nextPerms); setNewRole(""); setSaved(false);
  }

  function renameRole(old: string) {
    const name = renameVal.trim();
    if (!name || name === old) { setRenaming(null); return; }
    const nextRoles = roles.map(r => r === old ? name : r);
    const nextPerms: Record<string, Record<string, boolean>> = {};
    for (const r of nextRoles) nextPerms[r] = r === name ? (perms[old] ?? {}) : (perms[r] ?? {});
    saveRoles(nextRoles); savePermissions(nextPerms);
    setRoles(nextRoles); setPerms(nextPerms); setRenaming(null); setSaved(false);
  }

  function deleteRole(role: string) {
    const nextRoles = roles.filter(r => r !== role);
    const nextPerms = { ...perms };
    delete nextPerms[role];
    saveRoles(nextRoles); savePermissions(nextPerms);
    setRoles(nextRoles); setPerms(nextPerms); setConfirmDel(null); setSaved(false);
  }

  return (
    <div className="space-y-6 p-6">
      {/* Add new role */}
      <div className="flex items-center gap-3">
        <input value={newRole} onChange={e => setNewRole(e.target.value)}
          onKeyDown={e => e.key === "Enter" && addRole()}
          placeholder="New role name…"
          className="w-56 rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
        <Button onClick={addRole} disabled={!newRole.trim()} className="bg-brand-700 text-white hover:bg-brand-800">
          <Plus className="h-4 w-4 mr-1" /> Add role
        </Button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-brand-100 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full min-w-[700px] text-sm">
          <thead>
            <tr className="border-b border-brand-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
              <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-widest text-slate-500 w-64">Permission</th>
              {roles.map(role => (
                <th key={role} className="px-3 py-3 text-center text-xs font-semibold uppercase tracking-widest text-slate-500 whitespace-nowrap">
                  <div className="flex flex-col items-center gap-1.5">
                    <span>{role}</span>
                    <div className="flex items-center gap-0.5">
                      <button onClick={() => { setRenaming(role); setRenameVal(role); }}
                        className="rounded p-0.5 text-slate-300 hover:text-brand-700" title="Rename">
                        <svg xmlns="http://www.w3.org/2000/svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>
                      </button>
                      {confirmDel === role ? (
                        <>
                          <button onClick={() => deleteRole(role)} className="rounded px-1 py-0.5 text-[10px] bg-rose-500 text-white hover:bg-rose-600">Del</button>
                          <button onClick={() => setConfirmDel(null)} className="rounded px-1 py-0.5 text-[10px] text-slate-400 hover:text-slate-600">×</button>
                        </>
                      ) : (
                        <button onClick={() => setConfirmDel(role)} className="rounded p-0.5 text-slate-300 hover:text-rose-500" title="Delete">
                          <Trash2 className="h-2.5 w-2.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-brand-100 dark:divide-slate-800">
            {PERMISSION_DEFS.map(perm => (
              <tr key={perm.key} className="transition hover:bg-brand-25 dark:hover:bg-slate-800/50">
                <td className="px-6 py-3.5"><p className="font-medium text-slate-900 dark:text-white">{perm.label}</p><p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{perm.appliesTo}</p></td>
                {roles.map(role => (
                  <td key={role} className="px-3 py-3.5 text-center">
                    <button onClick={() => toggle(role, perm.key)}
                      className={`mx-auto grid h-6 w-6 place-items-center rounded-lg transition ${
                        perms[role]?.[perm.key]
                          ? "bg-brand-700 text-white hover:bg-brand-800"
                          : "border border-brand-100 text-transparent hover:border-brand-700 dark:border-slate-700"
                      }`}>
                      <Check className="h-3.5 w-3.5" />
                    </button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center gap-3">
        <Button onClick={() => { savePermissions(perms); setSaved(true); }} className="bg-brand-700 text-white hover:bg-brand-800">
          {saved ? <><Check className="h-4 w-4" /> Saved</> : "Save permissions"}
        </Button>
        <span className="text-xs text-slate-400">Changes are saved to this browser and take effect immediately.</span>
      </div>

      {/* Rename modal */}
      {renaming !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setRenaming(null)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
            <h3 className="mb-4 text-base font-bold text-slate-900 dark:text-white">Rename role</h3>
            <input autoFocus value={renameVal} onChange={e => setRenameVal(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") renameRole(renaming); if (e.key === "Escape") setRenaming(null); }}
              className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRenaming(null)}>Cancel</Button>
              <Button onClick={() => renameRole(renaming)} disabled={!renameVal.trim()} className="bg-brand-700 text-white hover:bg-brand-800">Save</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
