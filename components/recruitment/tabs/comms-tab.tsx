"use client";

import { Check, Send } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { WAIcon } from "@/components/ui/wa-icon";
import { PrototypeLinkNote } from "@/components/prototype-link-note";
import { generateWelcomeToken } from "@/lib/employees-store";
import { getAppBaseUrl } from "@/lib/app-base-url";
import { buildWelcomeMessage } from "@/lib/welcome-message";
import { markContractSigned, logCandidateComm } from "@/lib/job-applications-store";
import type { JobApplication, CommLogEntry } from "@/lib/job-applications-store";
import { CATEGORY_PILL } from "@/lib/category-palette";

// ── Comms tab ────────────────────────────────────────────────────────────────

export const COMM_ICONS: Record<CommLogEntry["type"], string> = {
  interview_invite: "📅",
  exam_link: "📝",
  acceptance: "🎉",
  rejection: "📋",
  welcome: "🔑",
  milestone: "🏁",
  other: "💬",
};

export const COMM_LABELS: Record<CommLogEntry["type"], string> = {
  interview_invite: "Interview",
  exam_link: "Exam",
  acceptance: "Accepted",
  rejection: "Rejected",
  welcome: "Welcome",
  milestone: "Milestone",
  other: "Other",
};

// Comm-log type chips: same hue as the matching pipeline stage (invite = interview, exam link = exam).
export const COMM_PILL: Record<CommLogEntry["type"], string> = {
  interview_invite: CATEGORY_PILL.teal,
  exam_link:        CATEGORY_PILL.cyan,
  acceptance:       CATEGORY_PILL.green,
  rejection:        CATEGORY_PILL.rose,
  welcome:          CATEGORY_PILL.blue,
  other:            CATEGORY_PILL.amber,
  milestone:        CATEGORY_PILL.slate,
};

export function CommsTab({ app }: { app: JobApplication }) {
  const { employeeName: hrName } = useIdentity();
  const log = [...(app.commLog ?? [])].reverse();

  function handleResendWelcome() {
    if (!app.linkedEmployeeId) return;
    const token = generateWelcomeToken(app.linkedEmployeeId);
    if (!token) return;
    const link = `${getAppBaseUrl()}/welcome/${token}`;
    const firstName = app.fullName.split(" ")[0];
    const msg = buildWelcomeMessage({ firstName, jobTitle: app.jobTitle, welcomeLink: link });
    const waNum = (app.phone || "").replace(/\D/g, "");
    const intl = waNum.startsWith("0") ? `20${waNum.slice(1)}` : waNum;
    const url = `https://api.whatsapp.com/send?${intl ? `phone=${intl}&` : ""}text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    logCandidateComm(app.id, { type: "welcome", label: "Welcome link resent — account setup", sentAt: new Date().toISOString(), sentByName: hrName });
  }

  return (
    <div className="space-y-3">
      {/* Contract signed — for Accepted candidates not yet onboarded, or just onboarded */}
      {(app.status === "Accepted" || app.linkedEmployeeId) && (
        <div className={`flex items-center justify-between rounded-xl border px-4 py-3 ${
          app.contractSigned
            ? "border-emerald-200 bg-emerald-50 dark:border-emerald-900/40 dark:bg-emerald-950/20"
            : "border-amber-200 bg-amber-50 dark:border-amber-900/40 dark:bg-amber-950/20"
        }`}>
          <div>
            <p className={`text-sm font-semibold ${app.contractSigned ? "text-emerald-900 dark:text-emerald-100" : "text-amber-900 dark:text-amber-100"}`}>
              Employment contract
            </p>
            {app.contractSigned
              ? <p className="text-xs text-emerald-700/70 dark:text-emerald-300/60">
                  Signed on {new Date(app.contractSignedAt!).toLocaleDateString("en", { day: "numeric", month: "short", year: "numeric" })} by {app.contractSignedBy}
                </p>
              : <p className="text-xs text-amber-700/70 dark:text-amber-300/60">Not yet marked as signed</p>
            }
          </div>
          {!app.contractSigned && (
            <button
              onClick={() => markContractSigned(app.id, hrName)}
              className="flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white hover:bg-brand-800 transition"
            >
              <Check className="h-3.5 w-3.5" /> Mark signed
            </button>
          )}
        </div>
      )}

      {/* Resend welcome action — only for onboarded candidates */}
      {app.linkedEmployeeId && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 dark:border-emerald-900/40 dark:bg-emerald-950/20">
          <div>
            <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-100">Welcome link</p>
            <p className="text-xs text-emerald-700/70 dark:text-emerald-300/60">Send or resend the account setup link to the employee</p>
            <PrototypeLinkNote className="mt-1" />
          </div>
          <button
            onClick={handleResendWelcome}
            className="flex items-center gap-2 rounded-xl bg-[#25D366] px-4 py-2 text-xs font-bold text-white hover:bg-[#1ebe5d] transition"
          >
            <WAIcon className="h-3.5 w-3.5" /> Send welcome link
          </button>
        </div>
      )}

      {log.length === 0 ? (
        <div className="rounded-xl bg-white py-14 text-center shadow-sm dark:bg-slate-900">
          <Send className="mx-auto mb-3 h-10 w-10 text-slate-300" />
          <p className="text-sm font-semibold text-slate-500">No activity yet</p>
          <p className="mt-1 text-xs text-slate-400">Milestones and WhatsApp messages will appear here.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {log.map(entry => {
            const isMilestone = entry.type === "milestone";
            return (
              <div key={entry.id} className={`flex items-start gap-3 rounded-xl p-4 shadow-sm ${isMilestone ? "border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50" : "bg-white dark:bg-slate-900"}`}>
                <span className="mt-0.5 text-lg leading-none">{COMM_ICONS[entry.type]}</span>
                <div className="min-w-0 flex-1">
                  <p className={`text-sm font-medium ${isMilestone ? "text-slate-600 dark:text-slate-300" : "text-slate-800 dark:text-slate-100"}`}>{entry.label}</p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {isMilestone ? "Recorded by" : "Sent by"} {entry.sentByName} · {new Date(entry.sentAt).toLocaleString("en", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${COMM_PILL[entry.type]}`}>
                  {COMM_LABELS[entry.type]}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
