"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useIdentity } from "@/components/identity-context";
import { EmployeeProfile } from "@/components/employee-profile";
import { PageHeader } from "@/components/ui/page-header";

/**
 * /profile (own) and /profile?employeeId= (someone else). What the viewer may see is decided
 * inside EmployeeProfile by lib/profile-access (one rule for profile, Employees, palette, export).
 */
function ProfileView() {
  const { employeeId } = useIdentity();
  const requestedId = useSearchParams().get("employeeId");
  const targetId = requestedId || employeeId;
  const isViewingOther = targetId !== employeeId;

  return (
    <div className="pb-8">
      {/* Viewing someone else, the profile card carries the page's h1 (their name). */}
      {!isViewingOther && <PageHeader title="My Profile" description="Your employment details, documents and requests." />}
      <EmployeeProfile employeeId={targetId} />
    </div>
  );
}

export default function ProfilePage() {
  return <Suspense fallback={null}><ProfileView /></Suspense>;
}
