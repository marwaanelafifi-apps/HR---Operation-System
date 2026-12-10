"use client";

import { useState } from "react";
import { UserPlus, X, CheckCircle2, XCircle } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { WAIcon } from "@/components/ui/wa-icon";
import { todayISO } from "@/lib/format";
import { logAuditEvent } from "@/lib/audit-log";
import { acceptApplication, rejectApplication, logCandidateComm } from "@/lib/job-applications-store";

// ── Accept / Reject modal ────────────────────────────────────────────────────

export function DecisionModal({ type, appId, applicantName, appPhone, appStartDate, onClose, onAccepted }: {
  type: "accept" | "reject";
  appId: string;
  applicantName: string;
  appPhone?: string;
  appStartDate?: string;
  onClose: () => void;
  onAccepted?: () => void;
}) {
  const identity = useIdentity();
  const [feedback, setFeedback] = useState("");
  const [agreedSalary, setAgreedSalary] = useState("");
  const [startDate, setStartDate] = useState(appStartDate ?? "");
  const [done, setDone] = useState(false);
  const isAccept = type === "accept";

  function handleSubmit() {
    if (isAccept) {
      const sal = agreedSalary ? Number(agreedSalary) : undefined;
      acceptApplication(appId, feedback, sal, startDate || undefined, identity.employeeName);
      logAuditEvent({ category: "recruitment", action: "application_accepted", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: applicantName, description: `Application accepted`, details: applicantName + (sal ? ` — salary ${sal.toLocaleString()} EGP` : "") + (startDate ? ` · start ${startDate}` : "") + (feedback ? ` — "${feedback}"` : "") });
    } else {
      rejectApplication(appId, feedback, identity.employeeName);
      logAuditEvent({ category: "recruitment", action: "application_rejected", actorId: identity.employeeId, actorName: identity.employeeName, subjectName: applicantName, description: `Application rejected`, details: applicantName + (feedback ? ` — "${feedback}"` : "") });
    }
    setDone(true);
  }

  function waUrl(msg: string) {
    const digits = (appPhone || "").replace(/\D/g, "");
    const intl = digits.startsWith("0") ? `20${digits.slice(1)}` : digits;
    return `https://api.whatsapp.com/send?${intl ? `phone=${intl}&` : ""}text=${encodeURIComponent(msg)}`;
  }

  const firstName = applicantName.split(" ")[0];
  const COMPANY = "B Investment";

  const startDateFormatted = startDate
    ? new Date(startDate + "T12:00:00").toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric", year: "numeric" })
    : null;

  const acceptMsg = [
    `🎉 Congratulations, *${firstName}*!`,
    "",
    `We are pleased to inform you that your application to join *${COMPANY}* has been accepted.`,
    feedback.trim() ? feedback.trim() : `We look forward to welcoming you to the team.`,
    "",
    startDateFormatted
      ? `📅 Your first day is *${startDateFormatted}*. Please arrive at the office by 9:00 AM.`
      : "Our HR team will be in touch shortly with your start date and onboarding details.",
    "",
    `*${COMPANY} HR Team*`,
  ].join("\n");

  const rejectMsg = [
    `Dear *${firstName}*,`,
    "",
    `Thank you for your interest in joining *${COMPANY}* and for taking the time to go through our application process.`,
    "",
    "After careful consideration, we regret to inform you that we will not be moving forward with your application at this time.",
    feedback.trim() ? `\n${feedback.trim()}\n` : "",
    "We appreciate your effort and wish you all the best in your future endeavours.",
    "",
    `*${COMPANY} HR Team*`,
  ].filter(l => l !== undefined).join("\n");

  // ── Success screen ──
  if (done) {
    const msg = isAccept ? acceptMsg : rejectMsg;
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-brand-950">
          <div className="mb-4 flex flex-col items-center text-center">
            <div className={`mb-3 flex h-14 w-14 items-center justify-center rounded-full ${isAccept ? "bg-emerald-100 dark:bg-emerald-900/30" : "bg-slate-100 dark:bg-slate-800"}`}>
              {isAccept
                ? <CheckCircle2 className="h-7 w-7 text-emerald-600 dark:text-emerald-400" />
                : <XCircle className="h-7 w-7 text-slate-500 dark:text-slate-400" />}
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              {isAccept ? "Application accepted" : "Application rejected"}
            </h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {isAccept
                ? `Notify ${firstName} now so they can prepare for their start date.`
                : `Let ${firstName} know so they can continue their search.`}
            </p>
          </div>

          {appPhone && (
            <button
              onClick={() => {
                window.open(waUrl(msg), "_blank", "noopener,noreferrer");
                logCandidateComm(appId, { type: isAccept ? "acceptance" : "rejection", label: isAccept ? "Acceptance message sent" : "Rejection message sent", sentAt: new Date().toISOString(), sentByName: identity.employeeName });
              }}
              className="flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-white bg-[#25D366] hover:bg-[#1ebe5d]"
            >
              <WAIcon className="h-4 w-4" />
              {isAccept ? "Send acceptance message on WhatsApp" : "Send rejection message on WhatsApp"}
            </button>
          )}

          <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60">
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Message preview</p>
            <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-600 dark:text-slate-300">{msg}</p>
          </div>

          {isAccept && (
            <button
              onClick={() => { onAccepted?.(); onClose(); }}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 py-2.5 text-sm font-bold text-white hover:bg-brand-800"
            >
              <UserPlus className="h-4 w-4" /> Create employee profile →
            </button>
          )}
          <button onClick={onClose} className="mt-2 w-full rounded-xl border border-slate-200 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
            {isAccept ? "Do this later" : appPhone ? "Done — message sent" : "Close"}
          </button>
        </div>
      </div>
    );
  }

  // ── Input screen ──
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl dark:bg-brand-950">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900 dark:text-white">
            {isAccept ? "Accept" : "Reject"} Application
          </h3>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-5 w-5 text-slate-400" /></button>
        </div>
        <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
          {isAccept
            ? `Confirm acceptance of ${applicantName}'s application.`
            : `Provide a reason for rejecting ${applicantName}'s application.`}
        </p>
        {isAccept && (
          <div className="mb-3 space-y-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">Start date (first day)</label>
              <input
                type="date"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-transparent dark:text-slate-100"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                min={todayISO()}
              />
              <p className="mt-1 text-[11px] text-slate-400">Included in the WA acceptance message and pre-fills the join date when creating the employee profile.</p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">Agreed monthly salary (EGP)</label>
              <input
                type="number"
                min={0}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-transparent dark:text-slate-100"
                value={agreedSalary}
                onChange={e => setAgreedSalary(e.target.value)}
                placeholder="e.g. 12000"
              />
            </div>
          </div>
        )}
        <textarea
          className="w-full min-h-[80px] resize-y rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-transparent dark:text-slate-100"
          value={feedback}
          onChange={e => setFeedback(e.target.value)}
          placeholder={isAccept ? "Optional welcome note / onboarding details..." : "Reason for rejection..."}
        />
        <div className="mt-4 flex items-center justify-end gap-2">
          <button onClick={onClose} className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">Cancel</button>
          <button onClick={handleSubmit} disabled={!isAccept && !feedback.trim()}
            className={`rounded-xl px-5 py-2 text-xs font-bold text-white ${isAccept ? "bg-emerald-500 hover:bg-emerald-600" : "bg-rose-500 hover:bg-rose-600"} disabled:opacity-50`}>
            {isAccept ? "Accept" : "Reject"}
          </button>
        </div>
      </div>
    </div>
  );
}
