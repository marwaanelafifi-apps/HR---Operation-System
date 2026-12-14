"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, UserPlus, XCircle } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { WAIcon } from "@/components/ui/wa-icon";
import { logAuditEvent } from "@/lib/audit-log";
import { fmtEGPFull, fmtWeekdayDateYear, todayISO } from "@/lib/format";
import { firstNameOf, openItemsBeforeAccept } from "@/lib/recruitment";
import { acceptText, rejectText, waSendUrl } from "@/lib/recruitment-messages";
import { acceptApplication, logCandidateComm, rejectApplication, type JobApplication } from "@/lib/job-applications-store";
import { WA_BUTTON, openWhatsApp } from "../shared";

function MessagePreview({ text }: { text: string }) {
  return (
    <div className="rounded-md border border-border bg-brand-25 p-3 dark:bg-slate-900">
      <p className="mb-1.5 text-xs font-medium text-muted">WhatsApp message preview</p>
      <p dir="auto" className="max-h-48 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-secondary text-start">{text}</p>
    </div>
  );
}

/** Accept (start date, salary, note) or reject (reason). After saving, offers the WhatsApp message. */
export function DecisionDialog({ app, type, open, onOpenChange, onAccepted }: {
  app: JobApplication; type: "accept" | "reject"; open: boolean; onOpenChange: (o: boolean) => void; onAccepted?: () => void;
}) {
  const identity = useIdentity();
  const isAccept = type === "accept";
  const [feedback, setFeedback] = useState("");
  const [salary, setSalary] = useState("");
  const [startDate, setStartDate] = useState("");
  const [tried, setTried] = useState(false);
  const [done, setDone] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFeedback(""); setSalary(""); setStartDate(app.startDate ?? ""); setTried(false); setDone(false); setSent(false);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps -- reset only when the dialog opens

  const firstName = firstNameOf(app.fullName);
  const openItems = openItemsBeforeAccept(app);
  const msg = isAccept ? acceptText(firstName, feedback, startDate) : rejectText(firstName, feedback);
  const salaryNum = salary ? Number(salary) : undefined;
  const salaryInvalid = salary !== "" && (!Number.isFinite(salaryNum) || (salaryNum ?? 0) < 0);

  function submit() {
    setTried(true);
    if (!isAccept && !feedback.trim()) return;
    if (salaryInvalid) return;
    if (isAccept) {
      acceptApplication(app.id, feedback, salaryNum, startDate || undefined, identity.employeeName);
      logAuditEvent({ category: "recruitment", action: "application_accepted", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: "Application accepted", details: app.fullName + (salaryNum ? ` — salary ${salaryNum.toLocaleString()} EGP` : "") + (startDate ? ` · start ${startDate}` : "") + (feedback ? ` — "${feedback}"` : "") });
    } else {
      rejectApplication(app.id, feedback, identity.employeeName);
      logAuditEvent({ category: "recruitment", action: "application_rejected", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: app.fullName, description: "Application rejected", details: app.fullName + (feedback ? ` — "${feedback}"` : "") });
    }
    setDone(true);
  }

  function send() {
    openWhatsApp(waSendUrl(app.phone, msg));
    logCandidateComm(app.id, { type: isAccept ? "acceptance" : "rejection", label: isAccept ? "Acceptance message sent" : "Rejection message sent", sentAt: new Date().toISOString(), sentByName: identity.employeeName });
    setSent(true);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        {done ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                {isAccept ? <CheckCircle2 aria-hidden className="h-5 w-5 text-success-700 dark:text-emerald-300" /> : <XCircle aria-hidden className="h-5 w-5 text-muted" />}
                {isAccept ? "Application accepted" : "Application rejected"}
              </DialogTitle>
              <DialogDescription>
                {isAccept ? `Notify ${firstName} now so they can prepare for their start date.` : `Let ${firstName} know so they can continue their search.`}
              </DialogDescription>
            </DialogHeader>
            {isAccept && (
              <dl className="grid grid-cols-2 gap-4 rounded-md border border-border p-3">
                <div><dt className="text-xs font-medium text-muted">Start date</dt><dd className="mt-1 text-sm text-primary">{startDate ? fmtWeekdayDateYear(startDate) : "—"}</dd></div>
                <div><dt className="text-xs font-medium text-muted">Agreed salary</dt><dd className="mt-1 text-sm tabular-nums text-primary">{salaryNum ? fmtEGPFull(salaryNum) : "—"}</dd></div>
              </dl>
            )}
            <MessagePreview text={msg} />
            {sent && <p role="status" className="text-sm text-muted">Opened in WhatsApp and logged in Comms.</p>}
            <DialogFooter>
              <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
              {app.phone && (
                <Button variant={isAccept ? "outline" : "default"} className={isAccept ? undefined : WA_BUTTON} onClick={send}>
                  <WAIcon className="h-4 w-4" /> {sent ? "Send again" : isAccept ? "Send acceptance" : "Send rejection message"}
                </Button>
              )}
              {isAccept && !app.linkedEmployeeId && (
                <Button onClick={() => onAccepted?.()}><UserPlus aria-hidden className="h-4 w-4" /> Create employee profile</Button>
              )}
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{isAccept ? "Accept application" : "Reject application"}</DialogTitle>
              <DialogDescription>{app.fullName} · {app.jobTitle}</DialogDescription>
            </DialogHeader>
            <form className="space-y-4" onSubmit={e => { e.preventDefault(); submit(); }}>
              {isAccept && openItems.length > 0 && (
                <div className="rounded-md border border-amber-200 bg-warning-50 p-3 text-sm text-warning-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
                  <p className="font-semibold">Still open on this application</p>
                  <ul className="mt-1 list-disc pl-5">{openItems.map(i => <li key={i}>{i}</li>)}</ul>
                  <p className="mt-1">You can still accept; these stay as they are.</p>
                </div>
              )}
              {isAccept && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField label="Start date (first day)" help="Goes into the message and pre-fills the join date.">
                    <DatePicker value={startDate} onChange={setStartDate} min={todayISO()} ariaLabel="Start date" placeholder="Not set yet" />
                  </FormField>
                  <FormField label="Agreed monthly salary (EGP)" htmlFor="dec-salary" error={tried && salaryInvalid ? "Enter a positive number." : undefined}>
                    <Input id="dec-salary" type="number" inputMode="numeric" min={0} value={salary} onChange={e => setSalary(e.target.value)} placeholder="e.g. 12000" />
                  </FormField>
                </div>
              )}
              <FormField
                label={isAccept ? "Note to the candidate" : "Reason"}
                htmlFor="dec-feedback"
                required={!isAccept}
                help={isAccept ? "Optional. Replaces the default line in the message." : "Sent to the candidate in the message below and kept on the application."}
                error={tried && !isAccept && !feedback.trim() ? "Write the reason; the candidate will read it." : undefined}
              >
                <Textarea id="dec-feedback" rows={3} value={feedback} onChange={e => setFeedback(e.target.value)}
                  placeholder={isAccept ? "Welcome note or onboarding details" : "e.g. We went ahead with a candidate with more field experience."} />
              </FormField>
              <MessagePreview text={msg} />
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                <Button type="submit" variant={isAccept ? "default" : "destructive"}>{isAccept ? "Accept" : "Reject"}</Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
