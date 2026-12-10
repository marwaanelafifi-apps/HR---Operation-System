"use client";

import { fmtTime, fmtWeekdayDateYear } from "@/lib/format";
import { useEffect, useState } from "react";
import { loadDailyTasks, onCRMChanged, type KnowledgeTaskData, type DailyTask } from "@/lib/crm-store";
import { Check, ChevronDown, ChevronUp, Clock, RefreshCw } from "lucide-react";
import { DatePicker } from "@/components/ui/date-picker";

/* ── Meetings ── */
/* ── Knowledge Submissions ── */
export function KnowledgeSubmissionsTab() {
  const [tasks, setTasks] = useState<DailyTask[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [filterEmp, setFilterEmp] = useState("all");
  const [filterDate, setFilterDate] = useState("");

  function refresh() {
    setTasks(loadDailyTasks().filter(t => t.taskType === "knowledge").sort((a, b) => b.completedAt.localeCompare(a.completedAt)));
  }

  useEffect(() => {
    refresh();
    return onCRMChanged(refresh);
  }, []);

  const empNames = Array.from(new Set(tasks.map(t => t.employeeName))).sort();
  const filtered = tasks.filter(t => {
    if (filterEmp !== "all" && t.employeeName !== filterEmp) return false;
    if (filterDate && t.date !== filterDate) return false;
    return true;
  });

  const FIELD_LABELS: [keyof import("@/lib/crm-store").ProjectAssessment, string][] = [
    ["projectName", "Project Name"],
    ["companyName", "Company Name"],
    ["previousWork", "Previous Projects / Owner History"],
    ["location", "Location"],
    ["projectArea", "Project Acres"],
    ["projectDetails", "Project Details & Facilities"],
    ["unitTable", "Unit Types, Built up Areas & Prices"],
    ["paymentPlan", "Payment Plan"],
    ["finishingType", "Finishing Type"],
    ["construction", "Construction"],
    ["deliveryDate", "Delivery Date"],
    ["maintenance", "Maintenance"],
    ["investorType", "Engineering Consultant"],
    ["managementAndOperations", "Management & Operations"],
    ["termsOfContract", "Terms of Operating Contract"],
    ["sellingPoints", "Selling Points"],
    ["weaknessPoints", "Weakness Points"],
    ["additionalNotes", "Additional Notes"],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Projects in Market — All Submissions</h2>
          <p className="mt-1 text-sm text-slate-500">{filtered.length} submission{filtered.length !== 1 ? "s" : ""} across all employees.</p>
        </div>
        <button onClick={refresh} className="flex shrink-0 items-center gap-1.5 rounded-xl border border-brand-100 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-brand-700 hover:text-brand-700 dark:border-slate-700 dark:text-slate-300">
          <RefreshCw className="h-3 w-3" /> Refresh
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <select
          value={filterEmp}
          onChange={e => setFilterEmp(e.target.value)}
          className="rounded-xl border border-brand-100 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
        >
          <option value="all">All employees</option>
          {empNames.map(n => <option key={n} value={n}>{n}</option>)}
        </select>
        <DatePicker value={filterDate} onChange={setFilterDate} className="w-48" />
        {filterDate && (
          <button onClick={() => setFilterDate("")} className="rounded-xl border border-brand-100 px-3 py-2 text-xs font-semibold text-slate-500 hover:text-brand-700 dark:border-slate-700">
            Clear date
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-brand-100 py-10 text-center dark:border-slate-700">
          <p className="text-sm font-medium text-slate-500">No submissions found</p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map(task => {
            const kd = task.data as KnowledgeTaskData;
            const isOpen = expandedId === task.id;
            const isVoice = !!kd.voiceNoteTranscript;
            const rows = isVoice ? [] : FIELD_LABELS
              .map(([k, label]) => [label, kd.assessment?.[k]] as [string, string])
              .filter(([, v]) => v);

            return (
              <div key={task.id} className="overflow-hidden rounded-2xl border border-brand-100 bg-white dark:border-slate-700 dark:bg-slate-900">
                <button
                  onClick={() => setExpandedId(isOpen ? null : task.id)}
                  className="flex w-full items-center gap-3 px-5 py-4 text-left hover:bg-brand-25 dark:hover:bg-slate-800/50"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950">
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-900 dark:text-white">
                      {isVoice ? "Voice note" : (kd.assessment?.projectName || "—")}
                      {!isVoice && kd.assessment?.companyName && (
                        <span className="ml-2 font-normal text-slate-500">· {kd.assessment.companyName}</span>
                      )}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                      <span>{task.employeeName}</span>
                      <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{fmtWeekdayDateYear(task.date)} · {fmtTime(task.completedAt)}</span>
                      {isVoice && <span className="rounded-full bg-blue-100 px-2 py-0.5 font-semibold text-blue-600 dark:bg-blue-950 dark:text-blue-300">Voice</span>}
                    </div>
                  </div>
                  {isOpen ? <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" /> : <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />}
                </button>

                {isOpen && (
                  <div className="border-t border-brand-100 px-5 py-4 dark:border-slate-700">
                    {isVoice ? (
                      <div>
                        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">
                          Voice note · {kd.voiceNoteLanguage === "ar" ? "Arabic" : "English"}
                        </p>
                        <p className="leading-6 text-slate-700 dark:text-slate-200" dir={kd.voiceNoteLanguage === "ar" ? "rtl" : "ltr"}>
                          {kd.voiceNoteTranscript}
                        </p>
                      </div>
                    ) : (
                      <div className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
                        {rows.map(([label, value]) => (
                          <div key={label} className="flex gap-2">
                            <span className="shrink-0 font-semibold text-slate-500">{label}:</span>
                            <span className="text-slate-700 dark:text-slate-200">{value}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
