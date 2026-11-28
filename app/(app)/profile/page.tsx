"use client";

import { useEffect, useState } from "react";
import { useIdentity } from "@/components/identity-context";
import { EmployeeProfile } from "@/components/employee-profile";
import { loadEmployees, type Employee } from "@/lib/employees-store";

export default function ProfilePage() {
  const { employeeId } = useIdentity();
  const [emp, setEmp] = useState<Employee | null>(null);

  useEffect(() => {
    setEmp(loadEmployees().find(e => e.id === employeeId) ?? null);
  }, [employeeId]);

  // Salary only visible to employee if admin explicitly enabled it for them
  const canSeeSalary = emp?.showSalaryToEmployee === true;

  return (
    <div className="pb-8">
      <header className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0B4F4B] dark:text-[#8FD4C6]">HR</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-[-0.03em] text-slate-950 dark:text-white">My Profile</h1>
        <p className="mt-1.5 text-sm text-slate-500">Your employment details and document checklist.</p>
      </header>

      <EmployeeProfile
        employeeId={employeeId}
        viewerRole="employee"
        canSeeSalary={canSeeSalary}
      />
    </div>
  );
}
