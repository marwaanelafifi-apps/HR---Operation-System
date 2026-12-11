"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useIdentity } from "@/components/identity-context";
import { EmployeeProfile } from "@/components/employee-profile";
import { PageHeader } from "@/components/ui/page-header";
import { loadEmployees } from "@/lib/employees-store";
import { HR_ROLES, MANAGEMENT } from "@/lib/access";

const CAN_VIEW_OTHERS = [...new Set([...HR_ROLES, ...MANAGEMENT])] as readonly string[];

function ProfileView() {
  const { employeeId, employeeRole } = useIdentity();
  const requestedId = useSearchParams().get("employeeId");
  const canViewOther = CAN_VIEW_OTHERS.includes(employeeRole);
  const targetId = requestedId && canViewOther ? requestedId : employeeId;
  const isViewingOther = targetId !== employeeId;
  // Salary: always for HR viewing someone else; on your own profile only when HR chose to show it.
  const canSeeSalary = isViewingOther || (typeof window !== "undefined" && loadEmployees().find(e => e.id === targetId)?.showSalaryToEmployee === true);

  return (
    <div className="pb-8">
      {/* Viewing someone else, the profile card carries the page's h1 (their name). */}
      {!isViewingOther && <PageHeader title="My Profile" description="Your employment details, documents and requests." />}
      <EmployeeProfile employeeId={targetId} viewerRole={isViewingOther ? "admin" : "employee"} canSeeSalary={canSeeSalary} />
    </div>
  );
}

export default function ProfilePage() {
  return <Suspense fallback={null}><ProfileView /></Suspense>;
}
