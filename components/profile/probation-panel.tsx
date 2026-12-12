"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Clock4, UserX } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Textarea } from "@/components/ui/textarea";
import { Fact, FactGrid, Panel } from "@/components/recruitment/ui";
import { logAuditEvent } from "@/lib/audit-log";
import { addDaysISO, addMonthsISO, fmtDateGB, todayISO } from "@/lib/format";
import { probationDecisionError, type ProbationDecision } from "@/lib/employee-profile";
import { probationLabel, probationState } from "@/lib/hr-employees";
import { updateEmployee, type Employee } from "@/lib/employees-store";

const OUTCOMES: { key: ProbationDecision; label: string; help: string; icon: typeof CheckCircle2 }[] = [
  { key: "Confirmed", label: "Confirm", help: "They pass probation and stay on.", icon: CheckCircle2 },
  { key: "Extended", label: "Extend", help: "Probation continues to a new end date.", icon: Clock4 },
  { key: "Let go", label: "Let go", help: "Employment ends after probation.", icon: UserX },
];

/**
 * Probation: where it stands and the decision. Decisions open once probation ends within 7 days
 * (or has ended); extending moves the end date and keeps tracking; every decision is audit-logged.
 */
export function ProbationPanel({ emp, refresh }: { emp: Employee; refresh: () => void }) {
  const identity = useIdentity();
  const [decision, setDecision] = useState<ProbationDecision | null>(null);
  const [newEnd, setNewEnd] = useState("");
  const [notes, setNotes] = useState("");
  const [tried, setTried] = useState(false);
  useEffect(() => { if (decision) { setNewEnd(addMonthsISO(1, emp.probationEndDate && emp.probationEndDate > todayISO() ? emp.probationEndDate : todayISO())); setNotes(""); setTried(false); } }, [decision, emp.probationEndDate]);

  const st = probationState(emp);
  const due = st === "ending" || st === "ended";
  const error = tried ? probationDecisionError(decision, newEnd) : undefined;

  function record() {
    setTried(true);
    if (!decision || probationDecisionError(decision, newEnd)) return;
    const at = new Date().toISOString();
    if (decision === "Extended") {
      updateEmployee(emp.id, {
        probationEndDate: newEnd, probationOutcome: undefined, probationDecidedAt: at, probationDecidedBy: identity.employeeName,
        probationNotes: `Extended from ${fmtDateGB(emp.probationEndDate)} to ${fmtDateGB(newEnd)}${notes.trim() ? `: ${notes.trim()}` : ""}`,
      });
    } else {
      updateEmployee(emp.id, { probationOutcome: decision, probationDecidedAt: at, probationDecidedBy: identity.employeeName, probationNotes: notes.trim() || undefined });
    }
    logAuditEvent({
      category: "hr", action: "probation_decided", actorId: identity.employeeId, actorName: identity.employeeName,
      subjectId: emp.id, subjectName: emp.name,
      description: decision === "Extended" ? `Probation extended to ${fmtDateGB(newEnd)}` : `Probation outcome: ${decision}`,
      details: notes.trim() || undefined,
    });
    setDecision(null);
    refresh();
  }

  if (st === "none") {
    return <Panel id="probation-heading" title="Probation"><p className="text-sm text-secondary">No probation period is set. Add an end date with Edit if {emp.name.split(" ")[0]} is on probation.</p></Panel>;
  }

  return (
    <Panel id="probation-heading" title="Probation" description={probationLabel(emp) ?? undefined}>
      <FactGrid className="lg:grid-cols-3">
        <Fact label="Ends" value={emp.probationEndDate ? fmtDateGB(emp.probationEndDate) : undefined} />
        <Fact label="Outcome" value={emp.probationOutcome ?? (due ? "Decision due" : "Not decided yet")} />
        <Fact label="Last decision" value={emp.probationDecidedAt ? `${fmtDateGB(emp.probationDecidedAt)}${emp.probationDecidedBy ? ` by ${emp.probationDecidedBy}` : ""}` : undefined} />
        {emp.probationNotes && <Fact label="Notes" value={<span dir="auto">{emp.probationNotes}</span>} full />}
      </FactGrid>

      {(due || st === "decided") && (
        <div className="mt-5 border-t border-border pt-4">
          <p className="text-sm font-medium text-primary">{st === "decided" ? "Change the outcome" : "Record the decision"}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {OUTCOMES.map(o => (
              <Button key={o.key} variant={o.key === "Let go" ? "outline" : o.key === "Confirmed" ? "default" : "outline"} onClick={() => setDecision(o.key)}
                className={o.key === "Let go" ? "border-rose-300 text-danger-700 hover:bg-danger-50 dark:border-rose-800 dark:text-rose-300 dark:hover:bg-rose-950" : undefined}>
                <o.icon aria-hidden className="h-4 w-4" /> {o.label}
              </Button>
            ))}
          </div>
        </div>
      )}
      {!due && st === "on" && <p className="mt-4 text-sm text-secondary">The decision opens 7 days before probation ends.</p>}

      <Dialog open={decision !== null} onOpenChange={o => { if (!o) setDecision(null); }}>
        <DialogContent className="sm:max-w-md">
          {decision && (
            <>
              <DialogHeader>
                <DialogTitle>{decision === "Confirmed" ? `Confirm ${emp.name}?` : decision === "Extended" ? `Extend ${emp.name}'s probation?` : `Let ${emp.name} go?`}</DialogTitle>
                <DialogDescription>
                  {OUTCOMES.find(o => o.key === decision)?.help} Recorded with your name and today&apos;s date.
                  {decision === "Let go" && <> This does not end their sign-in: deactivate them in <Link className="font-medium text-link underline-offset-2 hover:underline" href={`/admin?tab=users&linkEmployee=${encodeURIComponent(emp.id)}`}>Settings › Users</Link> on their last day.</>}
                </DialogDescription>
              </DialogHeader>
              {decision === "Extended" && (
                <FormField label="New end date" required error={error}>
                  <DatePicker value={newEnd} onChange={setNewEnd} min={addDaysISO(1)} ariaLabel="New probation end date" />
                </FormField>
              )}
              <FormField label="Notes (optional)" htmlFor="prob-notes" help="HR only; the employee does not see them.">
                <Textarea id="prob-notes" rows={3} value={notes} onChange={e => setNotes(e.target.value)} dir="auto" />
              </FormField>
              <DialogFooter className="gap-2">
                <Button type="button" variant="outline" onClick={() => setDecision(null)}>Cancel</Button>
                <Button type="button" variant={decision === "Let go" ? "destructive" : "default"} onClick={record}>
                  {decision === "Confirmed" ? "Confirm employee" : decision === "Extended" ? "Extend probation" : "Record let go"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Panel>
  );
}
