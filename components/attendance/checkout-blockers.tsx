import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import type { DailyTaskType } from "@/lib/crm-store";
import { fmtDateGB } from "@/lib/format";
import type { VisitRequest } from "@/lib/requests-store";

const TASK_LABELS: Record<DailyTaskType, string> = {
  ads: "Ads & WhatsApp Campaign",
  knowledge: "Projects in Market",
  calls: "Calls",
  rotation: "Rotation Fresh Leads",
};

/** What still has to happen before a salesperson can check out. */
export function CheckoutBlockers({ pendingTasks, openVisits }: { pendingTasks: DailyTaskType[]; openVisits: VisitRequest[] }) {
  return (
    <>
      {pendingTasks.length > 0 && (
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/60 dark:bg-amber-950/30">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div className="flex-1">
            <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">
              {pendingTasks.length} daily CRM task{pendingTasks.length === 1 ? "" : "s"} still pending
            </p>
            <ul className="mt-2 space-y-1 text-xs text-amber-800 dark:text-amber-200">
              {pendingTasks.map(t => (
                <li key={t} className="flex items-center gap-2">
                  <span className="h-1 w-1 rounded-full bg-amber-600" />
                  <strong className="font-semibold">{TASK_LABELS[t]}</strong>
                </li>
              ))}
            </ul>
            <Link href="/crm/tasks" className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900 underline-offset-4 hover:underline dark:text-amber-200">
              Finish them in Daily Tasks →
            </Link>
          </div>
        </div>
      )}

      {openVisits.length > 0 && (
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-900/60 dark:bg-amber-950/30">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div className="flex-1">
            <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">
              {openVisits.length} meeting{openVisits.length === 1 ? "" : "s"} still need outcome notes
            </p>
            <ul className="mt-2 space-y-1 text-xs text-amber-800 dark:text-amber-200">
              {openVisits.map(v => (
                <li key={v.id} className="flex items-center gap-2">
                  <span className="h-1 w-1 rounded-full bg-amber-600" />
                  <strong className="font-semibold">{v.projectName}</strong>
                  <span>· {v.clientName} · {fmtDateGB(v.date)}</span>
                </li>
              ))}
            </ul>
            <Link href="/meetings" className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900 underline-offset-4 hover:underline dark:text-amber-200">
              Go close them in Meetings →
            </Link>
          </div>
        </div>
      )}
    </>
  );
}
