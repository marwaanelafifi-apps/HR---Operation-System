"use client";

import React, { useState } from "react";
import { Check } from "lucide-react";
import { UnitTableView } from "@/components/ui/unit-table-editor";
import {
  adjustmentsForEmployeeOnDate, getDayPerformance, getCustomTaskCompletion,
  requestsForEmployeeOnDate, taskForEmployeeOnDate, tasksForEmployeeOnDate,
  type AdsTaskData, type CallsTaskData, type KnowledgeTaskData, type RotationTaskData, type DailyTask,
} from "@/lib/crm-store";
import { customTaskAppliesToDate, loadCRMTaskConfig } from "@/lib/crm-task-config";
import { fmtWeekdayDate } from "@/lib/format";
import { type Employee } from "@/lib/employees-store";
import { AdjustmentsPanel } from "./adjustments-panel";
import { RequestsDetail, MeetingsDetail } from "./requests-meetings-detail";
import { DayPerfSalesTarget } from "./sales-targets";
import { fmtDuration, meetingsForEmployee, countMeetingsForEmployee } from "./helpers";

function TaskRow({ label, done, duration, children }: { label: string; done: boolean; duration?: number; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const hasDetail = !!children;
  const durationLabel = done ? fmtDuration(duration) : null;
  return (
    <div className="border-b border-border last:border-0">
      <button
        onClick={() => { if (hasDetail) setOpen(o => !o); }}
        className={`flex w-full items-center gap-2.5 rounded-lg px-1 py-2.5 text-left ${hasDetail ? "cursor-pointer hover:bg-brand-25 dark:hover:bg-slate-800" : "cursor-default"}`}
      >
        <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] ${done ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "bg-slate-100 text-slate-400 dark:bg-slate-800"}`}>
          {done ? <Check className="h-3 w-3" /> : "–"}
        </span>
        <span className={`flex-1 text-sm font-medium ${done ? "text-primary" : "text-muted"}`}>{label}</span>
        {durationLabel && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">{durationLabel}</span>}
        {hasDetail && done && <span className="text-xs text-muted">{open ? "▲" : "▼"}</span>}
      </button>
      {open && hasDetail && (
        <div className="mb-2 ml-7 rounded-xl border border-border bg-brand-25 p-3 text-xs dark:bg-slate-800">
          {children}
        </div>
      )}
    </div>
  );
}

export function DayPerfCard({ emp, date, onAddAdjustment }: { emp: Employee; date: string; onAddAdjustment: () => void }) {
  const cfg = loadCRMTaskConfig();
  const perf = getDayPerformance(emp.id, date, (d) => countMeetingsForEmployee(emp.name, d), cfg.requestsTarget, cfg.meetingsTarget, cfg.knowledgeTarget);

  const adsTask = taskForEmployeeOnDate(emp.id, date, "ads") as (DailyTask & { durationSeconds?: number }) | undefined;
  const adsData = adsTask?.data as AdsTaskData | undefined;
  const knowledgeTasks = tasksForEmployeeOnDate(emp.id, date, "knowledge") as (DailyTask & { durationSeconds?: number })[];
  const callsTask = taskForEmployeeOnDate(emp.id, date, "calls") as (DailyTask & { durationSeconds?: number }) | undefined;
  const callsData = callsTask?.data as CallsTaskData | undefined;
  const rotationTask = taskForEmployeeOnDate(emp.id, date, "rotation") as (DailyTask & { durationSeconds?: number }) | undefined;
  const rotData = rotationTask?.data as RotationTaskData | undefined;

  const customTasks = loadCRMTaskConfig().customTasks.filter(ct => customTaskAppliesToDate(ct, date));
  const customCompletions = customTasks.map(ct => ({ task: ct, completion: getCustomTaskCompletion(emp.id, ct.id, date) }));

  const extraTasks = perf.extraTasks;
  const adjustments = adjustmentsForEmployeeOnDate(emp.id, date);
  const requestsList = requestsForEmployeeOnDate(emp.id, date);
  const meetingsList = meetingsForEmployee(emp.name, date);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-border bg-surface-card p-5">
        <div className="mb-4">
          <p className="font-semibold text-primary">{fmtWeekdayDate(date)}</p>
          <p className="text-xs text-muted">{emp.name} · {emp.role}</p>
        </div>

        <RequestsDetail requests={requestsList} target={perf.requestsTarget} />
        <MeetingsDetail meetings={meetingsList} done={perf.meetingsDone} />
        <DayPerfSalesTarget empId={emp.id} date={date} />

        <div className="border-t border-border pt-3">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">Tasks</p>
          <TaskRow label="Ads & WhatsApp Campaign" done={perf.adsTaskDone} duration={adsTask?.durationSeconds}>
            {adsData && (
              <div className="space-y-1.5">
                {adsData.urls.map((url, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <span className="mt-0.5 shrink-0 font-semibold text-link">{i + 1}.</span>
                    <div className="min-w-0">
                      <span className="font-medium text-muted">{adsData.platform[i] ?? "Link"} — </span>
                      <a href={url} target="_blank" rel="noreferrer" className="break-all text-link underline">{url}</a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TaskRow>
          <TaskRow label={`Projects in Market (${perf.knowledgeCount}/${perf.knowledgeTarget})`} done={perf.knowledgeTaskDone}>
            {knowledgeTasks.length > 0 && (
              <div className="space-y-3">
                {knowledgeTasks.map((kt, idx) => {
                  const kd = kt.data as KnowledgeTaskData;
                  return (
                    <div key={kt.id} className={knowledgeTasks.length > 1 ? "border-b border-border pb-3 last:border-0 last:pb-0" : ""}>
                      {knowledgeTasks.length > 1 && <p className="mb-1.5 font-semibold text-link">#{idx + 1}</p>}
                      {kd.voiceNoteTranscript ? (
                        <div>
                          <p className="mb-1 font-semibold text-muted">Voice note ({kd.voiceNoteLanguage === "ar" ? "Arabic" : "English"})</p>
                          <p className="leading-6 text-primary" dir={kd.voiceNoteLanguage === "ar" ? "rtl" : "ltr"}>{kd.voiceNoteTranscript}</p>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <UnitTableView rows={kd.assessment?.unitTable ?? []} compact />
                          {([
                            ["Project Name", kd.assessment?.projectName],
                            ["Company Name", kd.assessment?.companyName],
                            ["Previous Projects / Owner History", kd.assessment?.previousWork],
                            ["Location", kd.assessment?.location],
                            ["Project Acres", kd.assessment?.projectArea],
                            ["Project Details & Facilities", kd.assessment?.projectDetails],
                            ["Unit Types", kd.assessment?.unitTypes],
                            ["Prices & Acres", kd.assessment?.pricesAndAcres],
                            ["Payment Plan", kd.assessment?.paymentPlan],
                            ["Finishing Type", kd.assessment?.finishingType],
                            ["Construction", kd.assessment?.construction],
                            ["Delivery Date", kd.assessment?.deliveryDate],
                            ["Maintenance", kd.assessment?.maintenance],
                            ["Engineering Consultant", kd.assessment?.investorType],
                            ["Management & Operations", kd.assessment?.managementAndOperations],
                            ["Terms of Operating Contract", kd.assessment?.termsOfContract],
                            ["Selling Points", kd.assessment?.sellingPoints],
                            ["Weakness Points", kd.assessment?.weaknessPoints],
                            ["Additional Notes", kd.assessment?.additionalNotes],
                          ] as [string, string][]).filter(([, v]) => v).map(([k, v]) => (
                            <div key={k} className="rounded-lg bg-surface-card px-2.5 py-1.5">
                              <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted">{k}</p>
                              <p className="leading-5 text-primary" dir={/[\u0600-\u06FF]/.test(v) ? "rtl" : "ltr"}>{v}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </TaskRow>
          <TaskRow label="Calls" done={perf.callsTaskDone} duration={callsTask?.durationSeconds}>
            {callsData && (
              <div className="flex gap-6">
                <div><span className="font-semibold text-emerald-600">{callsData.freshCalls}</span><span className="ml-1 text-muted">Fresh</span></div>
                <div><span className="font-semibold text-sky-600">{callsData.oldCalls}</span><span className="ml-1 text-muted">Old</span></div>
                <div><span className="font-semibold text-amber-600">{callsData.delayCalls}</span><span className="ml-1 text-muted">Delay</span></div>
                <div className="ml-auto"><span className="font-semibold text-primary">{callsData.freshCalls + callsData.oldCalls + callsData.delayCalls}</span><span className="ml-1 text-muted">Total</span></div>
              </div>
            )}
          </TaskRow>
          <TaskRow label="Rotation" done={perf.rotationTaskDone} duration={rotationTask?.durationSeconds}>
            {rotData && (
              <div className="space-y-1">
                {rotData.rotatedWithNames.length > 0 && <p><span className="font-semibold text-muted">Rotated with: </span>{rotData.rotatedWithNames.join(", ")}</p>}
                {rotData.notes && <p><span className="font-semibold text-muted">Notes: </span>{rotData.notes}</p>}
              </div>
            )}
          </TaskRow>
          {customCompletions.map(({ task: ct, completion }) => (
            <TaskRow key={ct.id} label={ct.labelEn} done={!!completion} duration={completion?.durationSeconds}>
              {completion && (
                <div className="space-y-1">
                  {completion.wasBlocked && <p className="font-semibold text-rose-500">⚠ Assessment was locked</p>}
                  {completion.note && <p className="text-primary"><bdi>{completion.note}</bdi></p>}
                </div>
              )}
            </TaskRow>
          ))}
        </div>

        {extraTasks.length > 0 && (
          <div className="mt-3 border-t border-border pt-3">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-500">Extra Tasks</p>
            {extraTasks.map(et => (
              <div key={et.id} className="mb-2 rounded-lg border border-amber-100 bg-amber-50 px-3 py-2 text-xs dark:border-amber-900 dark:bg-amber-950">
                <p className="font-semibold text-amber-700 dark:text-amber-300"><bdi>{et.note}</bdi></p>
              </div>
            ))}
          </div>
        )}
      </div>

      <AdjustmentsPanel
        items={adjustments}
        title={`Deductions & Bonuses — ${fmtWeekdayDate(date)}`}
        onAdd={onAddAdjustment}
        emptyHint="Nothing recorded for this day."
      />
    </div>
  );
}
