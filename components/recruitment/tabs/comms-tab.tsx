"use client";

import { useState } from "react";
import { BookOpen, Calendar, Check, CircleDot, FileSignature, KeyRound, MessageSquare, PartyPopper, Send, XCircle, type LucideIcon } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { PrototypeLinkNote } from "@/components/prototype-link-note";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { WAIcon } from "@/components/ui/wa-icon";
import { getAppBaseUrl } from "@/lib/app-base-url";
import { CATEGORY_ICON, CATEGORY_PILL, type CategoryHue } from "@/lib/category-palette";
import { generateWelcomeToken } from "@/lib/employees-store";
import { fmtDateGB } from "@/lib/format";
import { firstNameOf } from "@/lib/recruitment";
import { waSendUrl } from "@/lib/recruitment-messages";
import { buildWelcomeMessage } from "@/lib/welcome-message";
import { cn } from "@/lib/utils";
import { logCandidateComm, markContractSigned, type CommLogEntry, type JobApplication } from "@/lib/job-applications-store";
import { WA_BUTTON, fmtStamp, openWhatsApp } from "../shared";
import { Panel } from "../ui";

export const COMM_LABELS: Record<CommLogEntry["type"], string> = {
  interview_invite: "Interview",
  exam_link: "Exam",
  acceptance: "Accepted",
  rejection: "Rejected",
  welcome: "Welcome",
  milestone: "Milestone",
  other: "Other",
};

// Same hue as the matching pipeline stage (invite = interview, exam link = exam).
const COMM_HUE: Record<CommLogEntry["type"], CategoryHue> = {
  interview_invite: "teal",
  exam_link: "cyan",
  acceptance: "green",
  rejection: "rose",
  welcome: "blue",
  other: "amber",
  milestone: "slate",
};

const COMM_ICON: Record<CommLogEntry["type"], LucideIcon> = {
  interview_invite: Calendar,
  exam_link: BookOpen,
  acceptance: PartyPopper,
  rejection: XCircle,
  welcome: KeyRound,
  milestone: CircleDot,
  other: MessageSquare,
};

/** Contract, welcome link and the chronological log of messages and milestones (newest first). */
export function CommsTab({ app }: { app: JobApplication }) {
  const { employeeName: hrName } = useIdentity();
  const [welcomeSent, setWelcomeSent] = useState(false);
  const log = [...(app.commLog ?? [])].reverse();

  function resendWelcome() {
    if (!app.linkedEmployeeId) return;
    const token = generateWelcomeToken(app.linkedEmployeeId);
    if (!token) return;
    const link = `${getAppBaseUrl()}/welcome/${token}`;
    const msg = buildWelcomeMessage({ firstName: firstNameOf(app.fullName), jobTitle: app.jobTitle, welcomeLink: link });
    openWhatsApp(waSendUrl(app.phone, msg));
    logCandidateComm(app.id, { type: "welcome", label: "Welcome link resent — account setup", sentAt: new Date().toISOString(), sentByName: hrName });
    setWelcomeSent(true);
  }

  const showContract = app.status === "Accepted" || !!app.linkedEmployeeId;

  return (
    <div className="space-y-4">
      {(showContract || app.linkedEmployeeId) && (
        <div className="grid gap-4 lg:grid-cols-2">
          {showContract && (
            <Panel title="Employment contract" id="comms-contract"
              description={app.contractSigned ? `Signed on ${fmtDateGB(app.contractSignedAt)} by ${app.contractSignedBy ?? "—"}` : "Not yet marked as signed."}
              actions={!app.contractSigned && <Button size="sm" onClick={() => markContractSigned(app.id, hrName)}><FileSignature aria-hidden className="h-4 w-4" /> Mark signed</Button>}>
              <p className={cn("inline-flex items-center gap-1.5 text-sm font-medium", app.contractSigned ? "text-success-700 dark:text-emerald-300" : "text-warning-700 dark:text-amber-300")}>
                {app.contractSigned ? <Check aria-hidden className="h-4 w-4" /> : <CircleDot aria-hidden className="h-4 w-4" />}
                {app.contractSigned ? "Signed" : "Waiting for signature"}
              </p>
            </Panel>
          )}
          {app.linkedEmployeeId && (
            <Panel title="Welcome link" id="comms-welcome" description="Send or resend the account setup link to the employee. A new link replaces the old one."
              actions={app.phone && <Button size="sm" className={WA_BUTTON} onClick={resendWelcome}><WAIcon className="h-4 w-4" /> Send welcome link</Button>}>
              {welcomeSent && <p role="status" className="mb-2 text-sm text-success-700 dark:text-emerald-300">Opened WhatsApp and logged the send.</p>}
              <PrototypeLinkNote />
            </Panel>
          )}
        </div>
      )}

      <Panel title="Activity" id="comms-log" description="Messages sent to the candidate and pipeline milestones, newest first.">
        {log.length === 0 ? (
          <EmptyState icon={<Send className="h-8 w-8" aria-hidden />} title="No activity yet" description="Milestones and WhatsApp messages will appear here." className="py-8" />
        ) : (
          <ol className="divide-y divide-border">
            {log.map(entry => {
              const Icon = COMM_ICON[entry.type];
              const hue = COMM_HUE[entry.type];
              return (
                <li key={entry.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                  <span aria-hidden className={cn("mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full", CATEGORY_PILL[hue])}>
                    <Icon className={cn("h-4 w-4", CATEGORY_ICON[hue])} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-primary">{entry.label}</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {entry.type === "milestone" ? "Recorded by" : "Sent by"} {entry.sentByName} · <time dateTime={entry.sentAt}>{fmtStamp(entry.sentAt)}</time>
                    </p>
                  </div>
                  <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-xs font-medium", CATEGORY_PILL[hue])}>{COMM_LABELS[entry.type]}</span>
                </li>
              );
            })}
          </ol>
        )}
      </Panel>
    </div>
  );
}
