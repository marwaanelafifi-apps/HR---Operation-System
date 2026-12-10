"use client";

import { lastSeenAgo } from "@/lib/format";
import { rolePillClass } from "@/lib/category-palette";
import { EmployeeNamePicker } from "./employee-name-picker";
import { ManageGroupsModal } from "./manage-groups-modal";
import { PasswordField } from "./password-field";
import { ResetLinkDialog } from "@/components/reset-link-dialog";
import { useEffect, useState } from "react";
import { useIdentity } from "@/components/identity-context";
import { KeyRound, Plus, Trash2, UserCheck, UserX, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { loadEmployees, updateEmployee, deleteEmployee, hasLoginCredential, ROLES_LIST, STATUS_LIST, type Employee } from "@/lib/employees-store";
import { scorePassword } from "@/lib/password-policy";
import { saveUserAccount } from "./save-user";
import { logAuditEvent } from "@/lib/audit-log";
import { loadDepartments, onDepartmentsChanged, saveDepartment, type Department } from "@/lib/departments-store";

// ── Users Tab ─────────────────────────────────────────────────────────────────

function formatCreatedAt(iso?: string): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function UsersTab() {
  const identity = useIdentity();
  const [emps, setEmps] = useState<Employee[]>([]);
  const [depts, setDepts] = useState<Department[]>([]);
  const [modal, setModal] = useState<null | "add" | Employee>(null);
  const [groupsEmp, setGroupsEmp] = useState<Employee | null>(null);
  const [resetEmp, setResetEmp] = useState<Employee | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  // Simplified account form — only account-level fields
  const [uf, setUf] = useState({ name: "", email: "", password: "", role: "Broker" as string, status: "Active" });
  const [showPw, setShowPw] = useState(false);
  const [saveError, setSaveError] = useState<string>("");
  const [saving, setSaving] = useState(false);

  // Name combobox (add mode)
  const [nameSearch, setNameSearch] = useState("");
  const [showNameDrop, setShowNameDrop] = useState(false);
  const [linkedEmpId, setLinkedEmpId] = useState<string | null>(null);


  function refresh() { setEmps(loadEmployees()); setDepts(loadDepartments()); }
  useEffect(() => {
    refresh();
    return onDepartmentsChanged(() => setDepts(loadDepartments()));
  }, []);

  // Honor ?linkEmployee=<id> — open the Add modal with that employee pre-selected so the full-access user
  // can set a username/password in one click after onboarding.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const id = new URLSearchParams(window.location.search).get("linkEmployee");
    if (!id) return;
    const emp = loadEmployees().find(e => e.id === id);
    if (!emp || hasLoginCredential(emp)) return; // Already has a login — no reason to force-open the add modal.
    setUf({ name: emp.name, email: emp.email || "", password: "", role: emp.role || "Broker", status: emp.status || "Active" });
    setNameSearch(emp.name);
    setLinkedEmpId(emp.id);
    setShowNameDrop(false);
    setShowPw(false);
    setModal("add");
  }, []);

  function openAdd() {
    setUf({ name: "", email: "", password: "", role: "Broker", status: "Active" });
    setNameSearch(""); setLinkedEmpId(null); setShowNameDrop(false); setShowPw(false);
    setSaveError("");
    setModal("add");
  }
  function openEdit(emp: Employee) {
    setUf({ name: emp.name, email: emp.email || "", password: "", role: emp.role, status: emp.status });
    setShowPw(false);
    setSaveError("");
    setModal(emp);
  }

  async function handleSave() {
    if (!uf.name.trim() && !linkedEmpId) return;
    setSaveError("");

    // Complexity gate — only when an admin is actively setting a password.
    if (uf.password) {
      const s = scorePassword(uf.password);
      if (!s.meetsMinimum) {
        setSaveError("Password doesn't meet the minimum requirements.");
        return;
      }
    }

    setSaving(true);
    try {
      await saveUserAccount({
        form: uf, editing: modal === "add" ? null : (modal as Employee), linkedEmpId, emps,
        actor: { id: identity.employeeId, name: identity.employeeName },
      });
      refresh();
      setModal(null);
    } catch {
      setSaveError("Something went wrong saving the user. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  function handleDelete(id: string) {
    const target = emps.find(e => e.id === id);
    deleteEmployee(id);
    if (target) {
      logAuditEvent({
        category: "admin", action: "employee_deleted",
        actorId: identity.employeeId, actorName: identity.employeeName,
        subjectId: target.id, subjectName: target.name,
        description: `Employee profile deleted: ${target.name}`,
        details: `${target.role}${target.department ? ` · ${target.department}` : ""}`,
      });
    }
    refresh(); setConfirmDel(null);
  }

  const visible = emps.filter(e => {
    if (!search) return true;
    const q = search.toLowerCase();
    return [e.name, e.role, e.department, e.status, e.email].join(" ").toLowerCase().includes(q);
  });


  type StatusCfg = { dot: string; labelClass: string; sessionLabel: string | null; sessionClass: string };
  const statusConfig: Record<string, StatusCfg> = {
    "Active":   { dot: "bg-emerald-500", labelClass: "text-emerald-600", sessionLabel: "Active session", sessionClass: "text-emerald-600" },
    "Inactive": { dot: "bg-slate-300",   labelClass: "text-slate-400",   sessionLabel: null,             sessionClass: "" },
  };
  const INACTIVE_CFG: StatusCfg = { dot: "bg-slate-300", labelClass: "text-slate-400", sessionLabel: null, sessionClass: "" };

  // Name dropdown: only employees without a user account
  const nameOptions = emps
    .filter(e => !hasLoginCredential(e))
    .filter(e => !nameSearch || e.name.toLowerCase().includes(nameSearch.toLowerCase()))
    .slice(0, 8);
  const exactMatch = emps.find(e => !hasLoginCredential(e) && e.name.toLowerCase() === nameSearch.toLowerCase());

  // Password field (reused in both add/edit). Optional — leaving blank mints a welcome link
  // that lets the candidate set their own password on the welcome page.

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold text-slate-950 dark:text-white">Users</h2>
          <p className="mt-1 text-sm text-slate-500">{emps.length} user{emps.length !== 1 ? "s" : ""} in this workspace.</p>
        </div>
        <Button onClick={openAdd} className="bg-brand-700 text-white hover:bg-brand-800">
          <Plus className="h-4 w-4 mr-1.5" /> Add user
        </Button>
      </div>

      <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search users…"
        className="w-full max-w-sm rounded-xl border border-brand-100 px-3.5 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />

      <div className="overflow-hidden rounded-2xl border border-brand-100 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-brand-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50">
              {["User", "Role", "Department", "Status", "Session", "Created", ""].map(h => (
                <th key={h} className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-400 whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((emp, i) => {
              const sCfg = statusConfig[emp.status] ?? INACTIVE_CFG;
              return (
                <tr key={emp.id} className={`group border-b border-slate-50 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40 ${i === visible.length - 1 ? "border-0" : ""}`}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="relative shrink-0">
                        <div className="grid h-9 w-9 place-items-center rounded-full bg-brand-700 text-xs font-bold text-white">
                          {emp.name.split(" ").slice(0, 2).map(w => w[0]).join("")}
                        </div>
                        <span className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white dark:border-slate-900 ${sCfg.dot}`} />
                      </div>
                      <div>
                        <p className="font-semibold text-slate-800 dark:text-slate-100">{emp.name}</p>
                        <p className="text-xs text-slate-400">{emp.email || <span className="italic">no email set</span>}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${rolePillClass(emp.role)}`}>{emp.role}</span>
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400">{emp.department || "—"}</td>
                  <td className="px-4 py-3">
                    <span className={`flex items-center gap-1.5 text-sm font-medium ${sCfg.labelClass}`}>
                      <span className={`h-2 w-2 rounded-full ${sCfg.dot}`} />{emp.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {sCfg.sessionLabel
                      ? <span className={`flex items-center gap-1.5 text-sm font-medium ${sCfg.sessionClass}`}><span className={`h-2 w-2 rounded-full ${sCfg.dot}`} />{sCfg.sessionLabel}</span>
                      : <span className="text-sm text-slate-400">Last seen {lastSeenAgo(emp.lastSeen)}</span>}
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-400 whitespace-nowrap">{formatCreatedAt(emp.createdAt)}</td>
                  <td className="px-4 py-3">
                    {confirmDel === emp.id ? (
                      <div className="flex items-center gap-1">
                        <button onClick={() => handleDelete(emp.id)} className="rounded px-2 py-0.5 text-xs bg-rose-500 text-white hover:bg-rose-600">Delete</button>
                        <button onClick={() => setConfirmDel(null)} className="rounded px-2 py-0.5 text-xs text-slate-400 hover:text-slate-600">Cancel</button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-0.5">
                        <button onClick={() => openEdit(emp)}
                          className="rounded p-1.5 text-blue-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition" title="Edit">
                          <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>
                        </button>
                        <button onClick={() => setGroupsEmp(emp)}
                          className="rounded p-1.5 text-slate-400 hover:text-brand-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition" title="Manage Groups">
                          <Users className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => setResetEmp(emp)}
                          className="rounded p-1.5 text-slate-400 hover:text-brand-700 hover:bg-brand-50 dark:hover:bg-slate-800 transition" title="Generate reset link" aria-label={`Generate password reset link for ${emp.name}`}>
                          <KeyRound className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => { updateEmployee(emp.id, { status: emp.status === "Inactive" ? "Active" : "Inactive" }); refresh(); }}
                          className={`rounded p-1.5 transition ${emp.status === "Inactive" ? "text-emerald-500 hover:text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40" : "text-amber-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40"}`}
                          title={emp.status === "Inactive" ? "Activate" : "Deactivate"}>
                          {emp.status === "Inactive" ? <UserCheck className="h-3.5 w-3.5" /> : <UserX className="h-3.5 w-3.5" />}
                        </button>
                        <button onClick={() => setConfirmDel(emp.id)}
                          className="rounded p-1.5 text-rose-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition" title="Delete">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
            {visible.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center">
                  <Users className="mx-auto mb-2 h-8 w-8 text-slate-200 dark:text-slate-700" />
                  <p className="text-sm text-slate-400">{search ? "No users match your search." : "No users yet."}</p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {resetEmp && <ResetLinkDialog employee={resetEmp} onClose={() => setResetEmp(null)} />}

      {/* Add / Edit user modal */}
      {modal !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setModal(null)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">{modal === "add" ? "Add user" : "Edit user"}</h3>
              <button onClick={() => setModal(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-4 w-4" /></button>
            </div>

            <div className="space-y-4">
              {/* Employee Name — combobox in add mode, read-only chip in edit */}
              {modal === "add" ? (
                <EmployeeNamePicker
                  nameSearch={nameSearch} linked={!!linkedEmpId} showDrop={showNameDrop} options={nameOptions} exactMatch={!!exactMatch}
                  onType={v => { setNameSearch(v); setUf(p => ({ ...p, name: v })); setLinkedEmpId(null); setShowNameDrop(true); }}
                  onShowDrop={setShowNameDrop}
                  onPick={e => {
                    setNameSearch(e.name); setLinkedEmpId(e.id);
                    setUf(p => ({ ...p, name: e.name, email: e.email || p.email, role: e.role }));
                    setShowNameDrop(false);
                  }}
                />
              ) : (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-500">Employee</label>
                  <div className="flex items-center gap-3 rounded-xl border border-brand-100 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2.5">
                    <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-700 text-xs font-bold text-white">
                      {(modal as Employee).name.split(" ").slice(0, 2).map(w => w[0]).join("")}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{(modal as Employee).name}</p>
                      <p className="text-xs text-slate-400">{(modal as Employee).employeeCode || (modal as Employee).id}</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Email / Username */}
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500">Email / Username *</label>
                <input value={uf.email} onChange={e => setUf(p => ({ ...p, email: e.target.value }))}
                  type="email" placeholder="name@company.com"
                  className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>

              {/* Password */}
              <PasswordField value={uf.password} onChange={password => setUf(p => ({ ...p, password }))} showPw={showPw} onToggleShow={() => setShowPw(v => !v)} />

              {/* Role + Status — 2 col */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-500">Role *</label>
                  <select value={uf.role} onChange={e => setUf(p => ({ ...p, role: e.target.value }))}
                    className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white">
                    {ROLES_LIST.map(r => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-500">Status *</label>
                  <select value={uf.status} onChange={e => setUf(p => ({ ...p, status: e.target.value }))}
                    className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white">
                    {STATUS_LIST.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>

              {/* Groups */}
              {depts.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-semibold text-slate-500 uppercase tracking-wide">Groups</p>
                  <div className="grid grid-cols-2 gap-2">
                    {depts.map(dept => {
                      const empForGroup = modal !== "add" ? (modal as Employee) : (linkedEmpId ? emps.find(e => e.id === linkedEmpId) : null);
                      const empId = empForGroup?.id ?? null;
                      const isAuto = empForGroup ? dept.name.toLowerCase() === empForGroup.department.toLowerCase() : false;
                      const isMember = empId ? dept.memberIds.includes(empId) : false;
                      return (
                        <label key={dept.id} className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-2.5 transition ${isMember ? "border-brand-700 bg-brand-50 dark:border-brand-300/50 dark:bg-brand-800" : "border-brand-100 hover:border-brand-700/40 dark:border-slate-700"} ${!empId ? "opacity-40 cursor-not-allowed" : ""}`}>
                          <input type="checkbox" checked={isMember} disabled={isAuto || !empId}
                            onChange={() => {
                              if (!empId) return;
                              const updated = isMember
                                ? { ...dept, memberIds: dept.memberIds.filter(id => id !== empId) }
                                : { ...dept, memberIds: [...dept.memberIds, empId] };
                              saveDepartment(updated); refresh();
                            }}
                            className="h-3.5 w-3.5 accent-brand-700" />
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-200">{dept.name}</span>
                          {isAuto && <span className="ml-auto text-[10px] text-brand-700 dark:text-brand-300">auto</span>}
                        </label>
                      );
                    })}
                  </div>
                  {modal === "add" && !linkedEmpId && (
                    <p className="mt-1.5 text-xs text-slate-400">Groups can be assigned after the user is created.</p>
                  )}
                </div>
              )}
            </div>

            {saveError && (
              <p className="mt-3 rounded-lg bg-rose-50 border border-rose-100 px-3 py-2 text-xs font-medium text-rose-600 dark:bg-rose-950/40 dark:border-rose-900">{saveError}</p>
            )}

            <div className="mt-6 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setModal(null)} disabled={saving}>Cancel</Button>
              <Button onClick={handleSave}
                disabled={saving || (modal === "add" ? !nameSearch.trim() : false)}
                className="bg-brand-700 text-white hover:bg-brand-800 disabled:opacity-50">
                {saving ? "Saving…" : modal === "add" ? "Add user" : "Save changes"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Manage Groups modal */}
      {groupsEmp !== null && <ManageGroupsModal emp={groupsEmp} depts={depts} onChanged={refresh} onClose={() => setGroupsEmp(null)} />}
    </div>
  );
}
