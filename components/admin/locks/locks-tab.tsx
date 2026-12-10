"use client";

import { useIdentity } from "@/components/identity-context";
import { hasPermission } from "@/lib/permissions-store";
import { AssessmentLocksTab } from "@/components/admin/locks/assessment-locks";
import { AttendanceTab } from "@/components/admin/locks/attendance-locks";

/** Locks: attendance location bypasses (behind "Unlock employee attendance") and locked assessments. */
export function LocksTab() {
  const { employeeRole } = useIdentity();
  const canUnlockAttendance = hasPermission(employeeRole, "unlock_attendance");
  return (
    <div className="space-y-6">
      {canUnlockAttendance && <AttendanceTab />}
      <AssessmentLocksTab />
    </div>
  );
}
