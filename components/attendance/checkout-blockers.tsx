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

const BOX = "flex items-start gap-3 rounded-md border border-amber-200 bg-warning-50 p-4 text-warning-700 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200";
const LINK = "mt-2 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4";

/** What still has to happen before a salesperson can check out, with the way to do it. */
export function CheckoutBlockers({ pendingTasks, openVisits }: { pendingTasks: DailyTaskType[]; openVisits: VisitRequest[] }) {
  return (
    <>
      {pendingTasks.length > 0 && (
        <div className={BOX}>
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
          <div className="min-w-0">
            <p className="text-sm font-semibold">Check-out opens when today&apos;s CRM tasks are done: {pendingTasks.length} to go</p>
            <ul className="mt-1 list-disc pl-5 text-sm">{pendingTasks.map(t => <li key={t}>{TASK_LABELS[t]}</li>)}</ul>
            <Link href="/crm/tasks" className={LINK}>Finish them in Daily Tasks</Link>
          </div>
        </div>
      )}
      {openVisits.length > 0 && (
        <div className={BOX}>
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
          <div className="min-w-0">
            <p className="text-sm font-semibold">{openVisits.length === 1 ? "1 meeting still needs" : `${openVisits.length} meetings still need`} outcome notes before check-out</p>
            <ul className="mt-1 list-disc pl-5 text-sm">
              {openVisits.map(v => <li key={v.id}><span className="font-medium"><bdi>{v.projectName}</bdi></span> · {v.clientName} · {fmtDateGB(v.date)}</li>)}
            </ul>
            <Link href="/meetings" className={LINK}>Close them in Meetings</Link>
          </div>
        </div>
      )}
    </>
  );
}
