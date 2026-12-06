"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useIdentity } from "@/components/identity-context";
import { EmployeeProfile } from "@/components/employee-profile";
import { loadEmployees, type Employee } from "@/lib/employees-store";
import { HR_ROLES, MANAGEMENT } from "@/lib/access";

const CAN_VIEW_OTHERS = [...new Set([...HR_ROLES, ...MANAGEMENT])] as readonly string[];

export default function ProfilePage() {
  const { employeeId, employeeRole, employeeName } = useIdentity();
  const searchParams = useSearchParams();
  const requestedId = searchParams.get("employeeId");

  const canViewOther = CAN_VIEW_OTHERS.includes(employeeRole);
  const targetId = requestedId && canViewOther ? requestedId : employeeId;
  const isViewingOther = targetId !== employeeId;

  const [emp, setEmp] = useState<Employee | null>(null);

  useEffect(() => {
    setEmp(loadEmployees().find(e => e.id === targetId) ?? null);
  }, [targetId]);

  const canSeeSalary = isViewingOther || emp?.showSalaryToEmployee === true;

  return (
    <div className="pb-8">
      <header className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0B4F4B] dark:text-[#8FD4C6]">HR</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-[-0.03em] text-slate-950 dark:text-white">
          {isViewingOther ? (emp?.name ?? "Employee Profile") : "My Profile"}
        </h1>
        <p className="mt-1.5 text-sm text-slate-500">
          {isViewingOther ? "Employee details and document checklist." : "Your employment details and document checklist."}
        </p>
      </header>

      <EmployeeProfile
        employeeId={targetId}
        viewerRole={isViewingOther ? "admin" : "employee"}
        viewerName={employeeName}
        canSeeSalary={canSeeSalary}
      />
    </div>
  );
}
