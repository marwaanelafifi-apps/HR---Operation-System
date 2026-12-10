import { logAuthEvent } from "@/lib/auth-audit";
import { addEmployee, generateWelcomeToken, loadEmployees, setEmployeePassword, updateEmployee, type Employee } from "@/lib/employees-store";

/** Department given to a new or department-less account, from its role. */
export const ROLE_DEPT: Record<string, string> = {
  "CEO / Owner": "Executive", "Finance": "Finance", "Sales Manager": "Sales",
  "Broker": "Sales", "Operations Admin": "Operations", "Marketeer": "Marketing",
};

export type UserForm = { name: string; email: string; password: string; role: string; status: string };

/**
 * Creates or updates a user account (moved unchanged from the Users tab).
 * - Add + linked profile: updates that employee. Add without a link: creates the employee.
 * - Edit: updates the employee.
 * A password, when given, is stored only as a hash and must be changed on first login.
 * A welcome link is minted in every case, and both credential events are audit-logged.
 */
export async function saveUserAccount({ form, editing, linkedEmpId, emps, actor }: {
  form: UserForm;
  editing: Employee | null;
  linkedEmpId: string | null;
  emps: Employee[];
  actor: { id: string; name: string };
}): Promise<string | null> {
  let targetEmpId: string | null = null;
  let credentialsWereSet = false;

  if (!editing) {
    if (linkedEmpId) {
      const existing = emps.find(e => e.id === linkedEmpId);
      const changes: Partial<Employee> = { email: form.email, role: form.role, status: form.status };
      if (!existing?.department) changes.department = ROLE_DEPT[form.role] || "Sales";
      updateEmployee(linkedEmpId, changes);
      if (form.password) {
        await setEmployeePassword(linkedEmpId, form.password);
        updateEmployee(linkedEmpId, { mustChangePassword: true });
        credentialsWereSet = true;
      }
      targetEmpId = linkedEmpId;
    } else {
      const created = addEmployee({
        name: form.name.trim(), email: form.email,
        role: form.role, status: form.status, department: ROLE_DEPT[form.role] || "Sales",
        location: "", joined: "",
      });
      if (form.password) {
        await setEmployeePassword(created.id, form.password);
        updateEmployee(created.id, { mustChangePassword: true });
        credentialsWereSet = true;
      }
      targetEmpId = created.id;
    }
  } else {
    const emp = editing;
    const changes: Partial<Employee> = { email: form.email, role: form.role, status: form.status };
    if (!emp.department) changes.department = ROLE_DEPT[form.role] || "Sales";
    updateEmployee(emp.id, changes);
    if (form.password) {
      await setEmployeePassword(emp.id, form.password);
      updateEmployee(emp.id, { mustChangePassword: true });
      credentialsWereSet = true;
    }
    targetEmpId = emp.id;
  }

  // Audit: record admin-initiated credential events against the target employee.
  if (targetEmpId) {
    const target = loadEmployees().find(e => e.id === targetEmpId);
    if (credentialsWereSet) {
      logAuthEvent({
        employeeId: targetEmpId, employeeName: target?.name,
        actorId: actor.id, actorName: actor.name,
        action: "password_set_by_admin",
      });
    }
    // Mint welcome link in both cases: admin set a password (candidate still gets forced change)
    // OR admin left it blank (candidate sets their own on the welcome page).
    generateWelcomeToken(targetEmpId);
    logAuthEvent({
      employeeId: targetEmpId, employeeName: target?.name,
      actorId: actor.id, actorName: actor.name,
      action: "welcome_token_issued",
      details: credentialsWereSet ? "admin-set password (forced change on first login)" : "candidate will set own password",
    });
  }
  return targetEmpId;
}
