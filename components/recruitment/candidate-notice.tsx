"use client";

import { useIdentity } from "@/components/identity-context";
import { Button } from "@/components/ui/button";
import { WAIcon } from "@/components/ui/wa-icon";
import { fmtWeekdayDateYear, timeLabel } from "@/lib/format";
import { loadOffice } from "@/lib/office-location";
import { firstNameOf } from "@/lib/recruitment";
import { cancelText, rejectText, rescheduleLogLabel, rescheduleText, waSendUrl } from "@/lib/recruitment-messages";
import { logCandidateComm, type JobApplication } from "@/lib/job-applications-store";
import { WA_BUTTON, openWhatsApp } from "./shared";
import { Notice } from "./ui";

/** Something the candidate has not been told yet. Lives in the detail, so switching tabs keeps it. */
export type CandidateNotice =
  | { kind: "reschedule"; round: number; date: string; time: string }
  | { kind: "cancel"; round: number }
  | { kind: "failed"; round: number };

export function CandidateNoticeBanner({ app, notice, onDone }: { app: JobApplication; notice: CandidateNotice; onDone: () => void }) {
  const { employeeName } = useIdentity();
  const first = firstNameOf(app.fullName);

  function send() {
    const sentAt = new Date().toISOString();
    if (notice.kind === "reschedule") {
      openWhatsApp(waSendUrl(app.phone, rescheduleText(app, notice.round, notice.date, notice.time, loadOffice().name)));
      logCandidateComm(app.id, { type: "interview_invite", label: rescheduleLogLabel(notice.round, notice.date, notice.time), sentAt, sentByName: employeeName });
    } else if (notice.kind === "cancel") {
      openWhatsApp(waSendUrl(app.phone, cancelText(app, notice.round)));
      logCandidateComm(app.id, { type: "other", label: `Round ${notice.round} interview cancellation notice sent`, sentAt, sentByName: employeeName });
    } else {
      // The internal interview notes never go to the candidate: the standard message only.
      openWhatsApp(waSendUrl(app.phone, rejectText(first, "")));
      logCandidateComm(app.id, { type: "rejection", label: "Rejection message sent", sentAt, sentByName: employeeName });
    }
    onDone();
  }

  const title = notice.kind === "reschedule"
    ? `Round ${notice.round} moved to ${fmtWeekdayDateYear(notice.date)} at ${timeLabel(notice.time)}`
    : notice.kind === "cancel"
      ? `Round ${notice.round} cancelled`
      : `Round ${notice.round} failed: the application moved to Rejected`;
  const body = notice.kind === "failed"
    ? `${first} has not been told yet. The message is the standard one; your interview notes stay internal.`
    : `${first} has not been told yet.`;

  return (
    <Notice tone="warning" title={title} live
      action={<>
        <Button variant="ghost" size="sm" onClick={onDone}>Dismiss</Button>
        {app.phone && <Button size="sm" className={WA_BUTTON} onClick={send}><WAIcon className="h-4 w-4" /> {notice.kind === "failed" ? "Send rejection message" : "Notify candidate"}</Button>}
      </>}>
      {body}
    </Notice>
  );
}
