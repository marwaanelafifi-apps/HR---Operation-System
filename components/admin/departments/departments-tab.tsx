"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ChevronUp, Plus, Trash2, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { loadEmployees, type Employee } from "@/lib/employees-store";
import { addDepartment, deleteDepartment, loadDepartments, onDepartmentsChanged, saveDepartment, type Department } from "@/lib/departments-store";

// ── Departments Tab ───────────────────────────────────────────────────────────

export function DepartmentsTab() {
  const [depts, setDepts] = useState<Department[]>([]);
  const [empList, setEmpList] = useState<Employee[]>([]);
  const [newName, setNewName] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [editingName, setEditingName] = useState<Record<string, string>>({});
  const [confirmDel, setConfirmDel] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => setDepts(loadDepartments());
    refresh();
    setEmpList(loadEmployees());
    return onDepartmentsChanged(refresh);
  }, []);

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    addDepartment(newName.trim());
    setNewName("");
  }

  function toggleMember(dept: Department, empId: string) {
    const updated = dept.memberIds.includes(empId)
      ? { ...dept, memberIds: dept.memberIds.filter(id => id !== empId) }
      : { ...dept, memberIds: [...dept.memberIds, empId] };
    saveDepartment(updated);
  }

  function renameDept(dept: Department) {
    const name = editingName[dept.id]?.trim();
    if (!name || name === dept.name) { setEditingName(e => ({ ...e, [dept.id]: "" })); return; }
    saveDepartment({ ...dept, name });
    setEditingName(e => ({ ...e, [dept.id]: "" }));
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h2 className="text-base font-semibold text-slate-950 dark:text-white">Departments &amp; Groups</h2>
        <p className="mt-1 text-sm text-slate-500">Create groups and assign employees. These groups are used in announcement targeting.</p>
      </div>

      <form onSubmit={handleAdd} className="flex gap-2">
        <input
          value={newName}
          onChange={e => setNewName(e.target.value)}
          placeholder="New department or group name…"
          className="flex-1 rounded-xl border border-brand-100 bg-transparent px-3.5 py-2.5 text-sm outline-none transition focus:border-brand-700 dark:border-slate-700"
        />
        <Button type="submit" disabled={!newName.trim()} className="bg-brand-700 text-white hover:bg-brand-800 disabled:opacity-60">
          <Plus className="h-4 w-4" /> Add
        </Button>
      </form>

      <div className="space-y-3">
        {depts.length === 0 && (
          <p className="rounded-2xl border border-dashed border-brand-100 p-8 text-center text-sm text-slate-400 dark:border-slate-700">No departments yet.</p>
        )}
        {depts.map(dept => (
          <div key={dept.id} className="rounded-2xl border border-brand-100 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-3 px-5 py-4">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-brand-50 dark:bg-brand-800">
                <Users className="h-4 w-4 text-brand-700 dark:text-brand-300" />
              </span>

              {editingName[dept.id] ? (
                <input
                  autoFocus
                  value={editingName[dept.id]}
                  onChange={e => setEditingName(n => ({ ...n, [dept.id]: e.target.value }))}
                  onBlur={() => renameDept(dept)}
                  onKeyDown={e => { if (e.key === "Enter") renameDept(dept); if (e.key === "Escape") setEditingName(n => ({ ...n, [dept.id]: "" })); }}
                  className="flex-1 rounded-xl border border-brand-700 bg-transparent px-3 py-1.5 text-sm font-semibold outline-none dark:border-brand-300"
                />
              ) : (
                <button
                  onClick={() => setEditingName(n => ({ ...n, [dept.id]: dept.name }))}
                  className="flex-1 text-left text-sm font-semibold text-slate-900 hover:text-brand-700 dark:text-white dark:hover:text-brand-300"
                  title="Click to rename"
                >
                  {dept.name}
                </button>
              )}

              <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-700 dark:bg-brand-800 dark:text-brand-300">
                {dept.memberIds.length} member{dept.memberIds.length !== 1 ? "s" : ""}
              </span>

              <button onClick={() => setExpanded(e => e === dept.id ? null : dept.id)}
                className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:text-brand-700 dark:hover:text-brand-300">
                {expanded === dept.id ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>

              {confirmDel === dept.id ? (
                <div className="flex gap-1">
                  <Button size="sm" className="bg-rose-600 text-white hover:bg-rose-700" onClick={() => { deleteDepartment(dept.id); setConfirmDel(null); }}>Delete</Button>
                  <Button size="sm" variant="outline" onClick={() => setConfirmDel(null)}>Cancel</Button>
                </div>
              ) : (
                <button onClick={() => setConfirmDel(dept.id)}
                  className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40">
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>

            {expanded === dept.id && (
              <div className="border-t border-brand-100 px-5 py-4 dark:border-slate-800">
                <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Select members</p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {empList.map(emp => (
                    <label key={emp.id} className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-2.5 transition ${dept.memberIds.includes(emp.id) ? "border-brand-700 bg-brand-50 dark:border-brand-300/50 dark:bg-brand-800" : "border-brand-100 hover:border-brand-700/40 dark:border-slate-700"}`}>
                      <input type="checkbox" checked={dept.memberIds.includes(emp.id)} onChange={() => toggleMember(dept, emp.id)} className="h-4 w-4 accent-brand-700" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{emp.name}</p>
                        <p className="truncate text-xs text-slate-400">{emp.role}</p>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
