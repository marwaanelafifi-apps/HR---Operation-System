"use client";

import { useEffect, useState } from "react";
import { Lock, Unlock } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Section } from "@/components/ui/section";
import { logAuditEvent } from "@/lib/audit-log";
import { loadAssessmentLocks, unlockAssessment, type AssessmentLock } from "@/lib/crm-store";
import { fmtTimeShort, fmtWeekdayDateYear } from "@/lib/format";

/** Integrity-locked custom tasks (the person left the app mid-task). Unlocking lets them try again. */
export function AssessmentLocksTab() {
  const identity = useIdentity();
  const [locks, setLocks] = useState<AssessmentLock[]>([]);
  const [status, setStatus] = useState("");

  useEffect(() => { setLocks(loadAssessmentLocks()); }, []);

  function unlock(l: AssessmentLock) {
    unlockAssessment(l.employeeId, l.taskId, l.date);
    logAuditEvent({
      category: "admin", action: "assessment_unlocked",
      actorId: identity.employeeId, actorName: identity.employeeName,
      subjectId: l.employeeId, subjectName: l.employeeName || l.employeeId,
      description: `Assessment unlocked: ${l.taskLabel || l.taskId}`, details: l.date,
    });
    setLocks(loadAssessmentLocks());
    setStatus(`${l.employeeName || l.employeeId} can retry "${l.taskLabel || l.taskId}".`);
  }

  const sorted = [...locks].sort((a, b) => (b.lockedAt ?? "").localeCompare(a.lockedAt ?? ""));

  return (
    <Section title="Locked assessments" description="People who left the app during a task with the integrity lock on. Unlock to let them try again.">
      <p role="status" aria-live="polite" className="text-sm text-success-700 empty:hidden dark:text-emerald-300">{status}</p>
      {sorted.length === 0 ? (
        <EmptyState icon={<Lock className="h-8 w-8" aria-hidden />} title="No locked assessments" description="Everyone can submit their tasks." />
      ) : (
        <ul className={status ? "-mx-4 mt-2 divide-y divide-border border-y border-border last:-mb-4 last:border-b-0" : "-mx-4 -mt-4 divide-y divide-border border-b border-border last:-mb-4 last:border-b-0"}>
          {sorted.map(l => (
            <li key={`${l.employeeId}-${l.taskId}-${l.date}`} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-primary">{l.employeeName || l.employeeId}</p>
                <p className="text-xs text-muted">
                  {l.taskLabel || l.taskId} · {fmtWeekdayDateYear(l.date)}{l.lockedAt ? ` · left at ${fmtTimeShort(l.lockedAt)}` : ""}
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => unlock(l)}><Unlock className="h-3.5 w-3.5" aria-hidden /> Unlock</Button>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
