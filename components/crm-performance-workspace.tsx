"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle, Check, ChevronLeft, ChevronRight, ExternalLink,
  Minus, Plus, Radio, Scale, Star, Trash2, Trophy, Users, X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { UnitTableView } from "@/components/ui/unit-table-editor";
import {
  addAdjustment, addExtraTask, adjustmentsForEmployeeInMonth, adjustmentsForEmployeeOnDate,
  adjustmentTotals, deductionsForEmployee, deleteAdjustment, deleteExtraTask, getDayPerformance,
  getCustomTaskCompletion, loadExtraTasks, onCRMChanged,
  requestsForEmployeeOnDate, taskForEmployeeOnDate, tasksForEmployeeOnDate,
  type AdjustmentKind, type AdsTaskData, type CRMAdjustment, type CRMRequest,
  type KnowledgeTaskData, type CallsTaskData, type RotationTaskData, type DailyTask,
} from "@/lib/crm-store";
import { customTaskAppliesToDate, loadCRMTaskConfig } from "@/lib/crm-task-config";
import { loadRequests, type VisitRequest } from "@/lib/requests-store";
import { DetailsDialog } from "@/components/meetings-workspace";
import { employees } from "@/lib/mock-data";
import { loadLeads } from "@/lib/leads-store";
import { loadDeals, salesProgressForPeriod, MONTHLY_SALES_TARGET_EGP, QUARTERLY_SALES_TARGET_EGP, YEARLY_SALES_TARGET_EGP } from "@/lib/deals-store";
import { useIdentity } from "@/components/identity-context";
import { todayISO, isoDate, daysInMonth } from "@/lib/format";
import {
  COMPETITION_LABELS, DURATION_OPTIONS, competitionEnabledMap, daysRemaining,
  isForever, loadCompetitionConfig, onCompetitionConfigChanged,
  setCompetitionMetric,
  type CompetitionDuration, type CompetitionMetric,
} from "@/lib/competition-config";

// ── Helpers ───────────────────────────────────────────────────────────────────
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function isMapsUrl(url: string): boolean {
  try {
    const h = new URL(url).hostname.replace(/^www\./, "");
    return h === "google.com" || h === "maps.google.com" || h === "maps.app.goo.gl" || h === "goo.gl" || h.endsWith(".google.com");
  } catch { return false; }
}

function formatTimestamp(iso: string) {
  return new Date(iso).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit", hour12: true });
}

function liveDuration(startedAt: string, closedAt?: string): string {
  const start = new Date(startedAt).getTime();
  const end = closedAt ? new Date(closedAt).getTime() : Date.now();
  const mins = Math.floor((end - start) / 60000);
  if (mins < 60) return `${mins}m`;
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

function meetingsForEmployee(employeeName: string, date: string): VisitRequest[] {
  return loadRequests().visits.filter(v =>
    v.employeeName === employeeName && v.date === date
  );
}

function countMeetingsForEmployee(employeeName: string, date: string): number {
  return meetingsForEmployee(employeeName, date).length;
}

function friendlyDate(iso: string) {
  return new Date(`${iso}T00:00`).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" });
}

function fmtDuration(seconds?: number): string | null {
  if (!seconds || seconds <= 0) return null;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m === 0) return `${s}s`;
  return s === 0 ? `${m}m` : `${m}m ${s}s`;
}

function isWeekend(year: number, month: number, day: number) {
  const dow = new Date(year, month, day).getDay();
  return dow === 5 || dow === 6; // Friday/Saturday for Egypt
}

const inputCls = "w-full rounded-xl border border-[#DCE9E6] bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B4F4B] focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100";
const labelCls = "mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400";

// ── Sales employees list ──────────────────────────────────────────────────────
const SALES_EMPLOYEES = employees.filter(e => e.department === "Sales" && e.status !== "Inactive");

// ── Deduction / bonus helpers ─────────────────────────────────────────────────
const DAY_AMOUNTS = [0.25, 0.5, 1, 2] as const;

/** "¼ day" / "½ day" / "2 days" — day units, not currency. */
function fmtDays(n: number): string {
  if (n === 0.25) return "¼ day";
  if (n === 0.5) return "½ day";
  if (n === 0.75) return "¾ day";
  return `${n} ${n === 1 ? "day" : "days"}`;
}

/** Compact form for tiles and table cells: "1.5d". */
function fmtD(n: number): string {
  return `${Number(n.toFixed(2))}d`;
}

function netTone(net: number): string {
  if (net > 0) return "text-emerald-700 dark:text-emerald-400";
  if (net < 0) return "text-rose-600 dark:text-rose-400";
  return "text-slate-400";
}

function netLabel(net: number): string {
  if (net === 0) return "—";
  return `${net > 0 ? "+" : "−"}${fmtD(Math.abs(net))}`;
}

// ── Deductions & bonuses panel ────────────────────────────────────────────────
function AdjustmentsPanel({
  items, title, onAdd, emptyHint,
}: {
  items: CRMAdjustment[];
  title: string;
  onAdd?: () => void;
  emptyHint?: string;
}) {
  const totals = adjustmentTotals(items);

  return (
    <div className="rounded-2xl border border-[#DCE9E6] bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center gap-3 border-b border-[#DCE9E6] px-5 py-3.5 dark:border-slate-700">
        <Scale className="h-4 w-4 text-slate-400" />
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
        <div className="ml-auto flex items-center gap-4 text-xs">
          <span className="text-slate-400">
            Deductions <span className="font-semibold text-rose-600 dark:text-rose-400">{fmtD(totals.deduction)}</span>
          </span>
          <span className="text-slate-400">
            Bonuses <span className="font-semibold text-emerald-700 dark:text-emerald-400">{fmtD(totals.bonus)}</span>
          </span>
          <span className="rounded-lg bg-[#F5F8F7] px-2.5 py-1 dark:bg-slate-800">
            <span className="text-slate-400">Net </span>
            <span className={`font-semibold ${netTone(totals.net)}`}>{netLabel(totals.net)}</span>
          </span>
          {onAdd && (
            <Button size="sm" variant="outline" onClick={onAdd}>
              <Plus className="h-3 w-3" /> Add
            </Button>
          )}
        </div>
      </div>

      {items.length === 0 ? (
        <p className="px-5 py-5 text-sm text-slate-400">{emptyHint ?? "No deductions or bonuses recorded."}</p>
      ) : (
        <div className="divide-y divide-[#DCE9E6] dark:divide-slate-800">
          {items.map(a => {
            const isBonus = a.kind === "bonus";
            return (
              <div key={a.id} className="flex items-start gap-3 px-5 py-3.5">
                <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full ${isBonus ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-400" : "bg-rose-50 text-rose-600 dark:bg-rose-950 dark:text-rose-400"}`}>
                  {isBonus ? <Plus className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`text-sm font-semibold ${isBonus ? "text-emerald-700 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}`}>
                      {isBonus ? "Bonus" : "Deduction"} · {fmtDays(a.days)}
                    </span>
                    <span className="text-xs text-slate-400">{friendlyDate(a.date)}</span>
                  </div>
                  <p className="mt-0.5 text-sm leading-6 text-slate-700 dark:text-slate-200" dir={/[؀-ۿ]/.test(a.note) ? "rtl" : "ltr"}>{a.note}</p>
                  <p className="mt-0.5 text-xs text-slate-400">By {a.createdBy} · {new Date(a.createdAt).toLocaleDateString()}</p>
                </div>
                <button
                  onClick={() => deleteAdjustment(a.id)}
                  aria-label="Delete record"
                  className="mt-0.5 text-slate-300 transition hover:text-rose-500 dark:text-slate-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Add deduction / bonus modal ───────────────────────────────────────────────
function AdjustmentModal({ emp, defaultDate, onClose }: {
  emp: typeof SALES_EMPLOYEES[0];
  defaultDate: string;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<AdjustmentKind>("deduction");
  const [date, setDate] = useState(defaultDate);
  const [days, setDays] = useState<number>(0.5);
  const [note, setNote] = useState("");
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);
  const isBonus = kind === "bonus";

  function handleSubmit() {
    if (!note.trim() || days <= 0) return;
    addAdjustment({
      employeeId: emp.id,
      employeeName: emp.name,
      date,
      kind,
      days,
      note: note.trim(),
      createdBy: "Manager",
    });
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-[#DCE9E6] bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-[#DCE9E6] px-6 py-4 dark:border-slate-700">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Deduction / Bonus — {emp.name}</h2>
          <button onClick={onClose} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-4 w-4" /></button>
        </div>

        <div className="space-y-4 p-6">
          <div>
            <label className={labelCls}>Type</label>
            <div className="flex gap-2">
              {([
                { k: "deduction" as const, label: "Deduction", on: "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300" },
                { k: "bonus" as const, label: "Bonus", on: "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" },
              ]).map(({ k, label, on }) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKind(k)}
                  className={`flex-1 rounded-xl border p-3 text-sm font-semibold transition ${kind === k ? on : "border-[#DCE9E6] text-slate-500 hover:border-[#B7D9D3] dark:border-slate-700"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className={labelCls}>Date</label>
            <DatePicker value={date} onChange={setDate} max={todayISO()} />
          </div>

          <div>
            <label className={labelCls}>Amount (days)</label>
            <div className="flex gap-2">
              {DAY_AMOUNTS.map(d => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDays(d)}
                  className={`flex-1 rounded-xl border p-3 text-sm font-semibold transition ${days === d ? "border-[#0B4F4B] bg-[#E8F3F1] text-[#0B4F4B] dark:border-[#2E7D76] dark:bg-[#0B2927] dark:text-[#8FD4C6]" : "border-[#DCE9E6] text-slate-500 hover:border-[#B7D9D3] dark:border-slate-700"}`}
                >
                  {fmtDays(d)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className={labelCls}>Reason / note *</label>
            <textarea
              rows={3}
              value={note}
              onChange={e => setNote(e.target.value)}
              dir={/[؀-ۿ]/.test(note) ? "rtl" : "ltr"}
              placeholder={isBonus ? "Why does this employee deserve the bonus?" : "Why is this deduction applied?"}
              className={`${inputCls} resize-none`}
            />
            <p className="mt-1.5 text-xs text-slate-400">
              {isBonus
                ? "This bonus will appear in the finance record and attendance calendar."
                : "This deduction will appear in the finance record and attendance calendar."}
            </p>
          </div>

          <div className="flex justify-end gap-3 border-t border-[#DCE9E6] pt-4 dark:border-slate-700">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button onClick={handleSubmit} disabled={!note.trim()}>
              <Check className="h-4 w-4" /> Save {isBonus ? "Bonus" : "Deduction"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Requests detail panel ─────────────────────────────────────────────────────
function RequestsDetail({ requests, target }: { requests: CRMRequest[]; target: number }) {
  const [open, setOpen] = useState(false);
  const count = requests.length;
  const tone = count >= target ? "success" : count > 0 ? "warning" : "default";
  const label = count >= target ? "On target" : count > 0 ? "Partial" : "None";
  return (
    <div className="mb-3 rounded-xl border border-[#DCE9E6] dark:border-slate-700">
      <button
        onClick={() => { if (count > 0) setOpen(o => !o); }}
        className={`flex w-full items-center gap-3 p-3 ${count > 0 ? "cursor-pointer" : "cursor-default"}`}
      >
        <div className="flex-1 text-left">
          <p className="text-xs text-slate-400">Client Requests</p>
          <p className="text-xl font-semibold text-slate-900 dark:text-white">
            {count}<span className="text-sm font-normal text-slate-400">/{target}</span>
          </p>
        </div>
        <Badge tone={tone}>{label}</Badge>
        {count > 0 && (
          <span className="text-xs text-slate-400">{open ? "▲" : "▼"}</span>
        )}
      </button>
      {open && count > 0 && (
        <div className="border-t border-[#DCE9E6] dark:border-slate-700">
          {requests.map((r, i) => (
            <div key={r.id} className={`px-3 py-2.5 text-xs ${i < requests.length - 1 ? "border-b border-[#DCE9E6] dark:border-slate-700" : ""}`}>
              <div className="mb-1 flex items-center gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E8F3F1] text-[10px] font-bold text-[#0B4F4B] dark:bg-[#063C39] dark:text-[#8FD4C6]">{i + 1}</span>
                <span className="font-semibold text-slate-800 dark:text-slate-100">{r.clientName}</span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-500">{r.clientNumber}</span>
              </div>
              <div className="ml-7 flex flex-wrap gap-x-4 gap-y-1 text-slate-500">
                <span><span className="font-medium text-slate-600 dark:text-slate-300">Source:</span> {r.leadSource}</span>
                {r.budget && <span><span className="font-medium text-slate-600 dark:text-slate-300">Budget:</span> {r.budget}</span>}
                {r.feedback && <span className="w-full"><span className="font-medium text-slate-600 dark:text-slate-300">Feedback:</span> {r.feedback}</span>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Meetings detail panel ─────────────────────────────────────────────────────
function MeetingsDetail({ meetings, done }: { meetings: VisitRequest[]; done: boolean }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<VisitRequest | null>(null);
  const count = meetings.length;
  return (
    <div className="mb-4 rounded-xl border border-[#DCE9E6] dark:border-slate-700">
      <button
        onClick={() => { if (count > 0) setOpen(o => !o); }}
        className={`flex w-full items-center gap-3 p-3 ${count > 0 ? "cursor-pointer" : "cursor-default"}`}
      >
        <div className="flex-1 text-left">
          <p className="text-xs text-slate-400">Client Meetings</p>
          <p className="text-xl font-semibold text-slate-900 dark:text-white">{count}</p>
        </div>
        <Badge tone={done ? "success" : "default"}>{done ? "Done" : "None"}</Badge>
        {count > 0 && (
          <span className="text-xs text-slate-400">{open ? "▲" : "▼"}</span>
        )}
      </button>
      {open && count > 0 && (
        <div className="border-t border-[#DCE9E6] dark:border-slate-700">
          {meetings.map((m, i) => {
            const checkinLabel = m.attendanceOverride?.checkIn
              ? <span className="text-emerald-700 dark:text-emerald-400">Zone (forced)</span>
              : m.checkInPreference === "field"
                ? <span className="text-blue-600 dark:text-blue-400">Field</span>
                : <span>Office</span>;
            const checkoutLabel = m.checkOutSource
              ? (m.checkOutSource === "field" ? <span className="text-blue-600 dark:text-blue-400">Field</span> : <span>Office</span>)
              : <span className="italic text-slate-400">Pending</span>;
            const outcome = m.outcomeNotes || m.notes;

            return (
              <div key={m.id} className={`p-4 text-xs ${i < meetings.length - 1 ? "border-b border-[#DCE9E6] dark:border-slate-700" : ""}`}>
                {/* Row header */}
                <div className="flex items-center gap-2">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#E8F3F1] text-[10px] font-bold text-[#0B4F4B] dark:bg-[#063C39] dark:text-[#8FD4C6]">{i + 1}</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-100">{m.clientName}</span>
                  {m.startedAt && !m.closed && (
                    <a href={`/tracking/${m.id}`} target="_blank" rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-emerald-700">
                      <Radio className="h-2.5 w-2.5 animate-pulse" />Track live
                    </a>
                  )}
                  <div className="ml-auto flex items-center gap-2">
                    {m.status && (
                      <Badge tone={m.status === "approved" ? "success" : m.status === "rejected" ? "danger" : "default"}>
                        {m.status}
                      </Badge>
                    )}
                    <button onClick={e => { e.stopPropagation(); setSelected(m); }}
                      className="rounded-md px-2 py-0.5 text-[10px] font-semibold text-[#0B4F4B] hover:bg-[#E8F3F1] dark:text-[#8FD4C6] dark:hover:bg-slate-700">
                      View
                    </button>
                  </div>
                </div>

                {/* Key/value grid */}
                <dl className="ml-7 mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5">
                  {m.projectName && (
                    <div className="flex gap-1.5">
                      <dt className="shrink-0 text-slate-400">Project</dt>
                      <dd className="font-medium text-slate-700 dark:text-slate-200">{m.projectName}</dd>
                    </div>
                  )}
                  {m.zone && (
                    <div className="flex gap-1.5">
                      <dt className="shrink-0 text-slate-400">Zone</dt>
                      <dd className="font-medium text-slate-700 dark:text-slate-200">{m.zone}</dd>
                    </div>
                  )}
                  {m.time && (
                    <div className="flex gap-1.5">
                      <dt className="shrink-0 text-slate-400">Time</dt>
                      <dd className="font-medium text-slate-700 dark:text-slate-200">{m.time}</dd>
                    </div>
                  )}
                  {m.meetingLocation && (
                    <div className="flex gap-1.5">
                      <dt className="shrink-0 text-slate-400">Location</dt>
                      <dd>
                        {isMapsUrl(m.meetingLocation) ? (
                          <a href={m.meetingLocation} target="_blank" rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 font-medium text-[#0B4F4B] underline underline-offset-2 hover:text-[#063C39] dark:text-[#8FD4C6]">
                            <ExternalLink className="h-3 w-3" />Maps link
                          </a>
                        ) : <span className="font-medium text-slate-700 dark:text-slate-200">{m.meetingLocation}</span>}
                      </dd>
                    </div>
                  )}
                  {m.startedAt && (
                    <>
                      <div className="flex gap-1.5">
                        <dt className="shrink-0 text-slate-400">Started</dt>
                        <dd className="font-medium text-slate-700 dark:text-slate-200">{formatTimestamp(m.startedAt)}</dd>
                      </div>
                      <div className="flex gap-1.5">
                        <dt className="shrink-0 text-slate-400">Duration</dt>
                        <dd className="font-medium text-slate-700 dark:text-slate-200">
                          {liveDuration(m.startedAt, m.closedAt)}
                          {!m.closed && <span className="ml-1 text-emerald-600 dark:text-emerald-400">(live)</span>}
                        </dd>
                      </div>
                    </>
                  )}
                  <div className="flex gap-1.5">
                    <dt className="shrink-0 text-slate-400">Check-in</dt>
                    <dd className="font-medium">{checkinLabel}</dd>
                  </div>
                  <div className="flex gap-1.5">
                    <dt className="shrink-0 text-slate-400">Check-out</dt>
                    <dd className="font-medium">{checkoutLabel}</dd>
                  </div>
                </dl>

                {/* GPS points + outcome — full width */}
                <div className="ml-7 mt-1.5 space-y-1">
                  {m.startLocation && (
                    <div className="flex gap-1.5">
                      <span className="shrink-0 text-slate-400">Start GPS</span>
                      <a href={`https://www.google.com/maps?q=${m.startLocation.lat},${m.startLocation.lng}`} target="_blank" rel="noopener noreferrer"
                        className="font-medium text-[#0B4F4B] underline underline-offset-2 hover:text-[#063C39] dark:text-[#8FD4C6]">
                        {m.startLocation.lat.toFixed(5)}, {m.startLocation.lng.toFixed(5)}
                      </a>
                    </div>
                  )}
                  {m.closeLocation && (
                    <div className="flex gap-1.5">
                      <span className="shrink-0 text-slate-400">Close GPS</span>
                      <a href={`https://www.google.com/maps?q=${m.closeLocation.lat},${m.closeLocation.lng}`} target="_blank" rel="noopener noreferrer"
                        className="font-medium text-[#0B4F4B] underline underline-offset-2 hover:text-[#063C39] dark:text-[#8FD4C6]">
                        {m.closeLocation.lat.toFixed(5)}, {m.closeLocation.lng.toFixed(5)}
                      </a>
                    </div>
                  )}
                  <div className="flex gap-1.5">
                    <span className="shrink-0 text-slate-400">{m.outcomeNotes ? "Outcome" : "Notes"}</span>
                    {outcome
                      ? <span className="font-medium text-slate-700 dark:text-slate-200">{outcome}</span>
                      : <span className="italic text-slate-400">No notes</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {selected && <DetailsDialog visit={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

// ── Day performance card ──────────────────────────────────────────────────────
function DayPerfCard({ emp, date, onAssignTask, onAddAdjustment }: { emp: typeof SALES_EMPLOYEES[0]; date: string; onAssignTask: () => void; onAddAdjustment: () => void }) {
  const cfg = loadCRMTaskConfig();
  const perf = getDayPerformance(emp.id, date, (d) => countMeetingsForEmployee(emp.name, d), cfg.requestsTarget, cfg.meetingsTarget, cfg.knowledgeTarget);

  const adsTask = taskForEmployeeOnDate(emp.id, date, "ads") as (DailyTask & { durationSeconds?: number }) | undefined;
  const adsData = adsTask?.data as AdsTaskData | undefined;

  const knowledgeTasks = tasksForEmployeeOnDate(emp.id, date, "knowledge") as (DailyTask & { durationSeconds?: number })[];

  const callsTask = taskForEmployeeOnDate(emp.id, date, "calls") as (DailyTask & { durationSeconds?: number }) | undefined;
  const callsData = callsTask?.data as CallsTaskData | undefined;

  const rotationTask = taskForEmployeeOnDate(emp.id, date, "rotation") as (DailyTask & { durationSeconds?: number }) | undefined;
  const rotData = rotationTask?.data as RotationTaskData | undefined;

  // Custom task completions for this employee/date
  const customTasks = loadCRMTaskConfig().customTasks.filter(ct => customTaskAppliesToDate(ct, date));
  const customCompletions = customTasks.map(ct => ({ task: ct, completion: getCustomTaskCompletion(emp.id, ct.id, date) }));

  const extraTasks = perf.extraTasks;
  const adjustments = adjustmentsForEmployeeOnDate(emp.id, date);

  const requestsList = requestsForEmployeeOnDate(emp.id, date);
  const meetingsList = meetingsForEmployee(emp.name, date);

  function TaskRow({ label, done, duration, children }: { label: string; done: boolean; duration?: number; children?: React.ReactNode }) {
    const [open, setOpen] = useState(false);
    const hasDetail = !!children;
    const durationLabel = done ? fmtDuration(duration) : null;
    return (
      <div className="border-b border-[#DCE9E6] last:border-0 dark:border-slate-700">
        <button
          onClick={() => { if (hasDetail) setOpen(o => !o); }}
          className={`flex w-full items-center gap-2.5 py-2.5 text-left ${hasDetail ? "cursor-pointer hover:bg-[#F5F8F7] dark:hover:bg-slate-800" : "cursor-default"} rounded-lg px-1`}
        >
          <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] ${done ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "bg-slate-100 text-slate-400 dark:bg-slate-800"}`}>
            {done ? <Check className="h-3 w-3" /> : "–"}
          </span>
          <span className={`flex-1 text-sm font-medium ${done ? "text-slate-800 dark:text-slate-100" : "text-slate-400"}`}>{label}</span>
          {durationLabel && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">{durationLabel}</span>}
          {hasDetail && done && (
            <span className="text-xs text-slate-400">{open ? "▲" : "▼"}</span>
          )}
        </button>
        {open && hasDetail && (
          <div className="mb-2 ml-7 rounded-xl border border-[#DCE9E6] bg-[#F5F8F7] p-3 text-xs dark:border-slate-700 dark:bg-slate-800">
            {children}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
    <div className="rounded-2xl border border-[#DCE9E6] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4">
        <p className="font-semibold text-slate-900 dark:text-white">{friendlyDate(date)}</p>
        <p className="text-xs text-slate-400">{emp.name} · {emp.role}</p>
      </div>

      <RequestsDetail requests={requestsList} target={perf.requestsTarget} />
      <MeetingsDetail meetings={meetingsList} done={perf.meetingsDone} />

      <DayPerfSalesTarget empId={emp.id} date={date} />

      <div className="border-t border-[#DCE9E6] pt-3 dark:border-slate-700">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Tasks</p>
        <TaskRow label="Ads & WhatsApp Campaign" done={perf.adsTaskDone} duration={adsTask?.durationSeconds}>
          {adsData && (
            <div className="space-y-1.5">
              {adsData.urls.map((url, i) => (
                <div key={i} className="flex items-start gap-2">
                  <span className="mt-0.5 shrink-0 font-semibold text-[#0B4F4B] dark:text-[#8FD4C6]">{i + 1}.</span>
                  <div className="min-w-0">
                    <span className="font-medium text-slate-500">{adsData.platform[i] ?? "Link"} — </span>
                    <a href={url} target="_blank" rel="noreferrer" className="break-all text-[#0B4F4B] underline dark:text-[#8FD4C6]">{url}</a>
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
                  <div key={kt.id} className={knowledgeTasks.length > 1 ? "border-b border-[#DCE9E6] pb-3 last:border-0 last:pb-0 dark:border-slate-600" : ""}>
                    {knowledgeTasks.length > 1 && (
                      <p className="mb-1.5 font-semibold text-[#0B4F4B] dark:text-[#8FD4C6]">#{idx + 1}</p>
                    )}
                    {kd.voiceNoteTranscript ? (
                      <div>
                        <p className="mb-1 font-semibold text-slate-500">Voice note ({kd.voiceNoteLanguage === "ar" ? "Arabic" : "English"})</p>
                        <p className={`leading-6 text-slate-700 dark:text-slate-200`} dir={kd.voiceNoteLanguage === "ar" ? "rtl" : "ltr"}>
                          {kd.voiceNoteTranscript}
                        </p>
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
                          <div key={k} className="rounded-lg bg-white px-2.5 py-1.5 dark:bg-slate-900">
                            <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{k}</p>
                            <p className="leading-5 text-slate-800 dark:text-slate-100" dir={/[؀-ۿ]/.test(v) ? "rtl" : "ltr"}>{v}</p>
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
              <div><span className="font-semibold text-emerald-600">{callsData.freshCalls}</span><span className="ml-1 text-slate-500">Fresh</span></div>
              <div><span className="font-semibold text-sky-600">{callsData.oldCalls}</span><span className="ml-1 text-slate-500">Old</span></div>
              <div><span className="font-semibold text-amber-600">{callsData.delayCalls}</span><span className="ml-1 text-slate-500">Delay</span></div>
              <div className="ml-auto"><span className="font-semibold text-slate-700 dark:text-slate-200">{callsData.freshCalls + callsData.oldCalls + callsData.delayCalls}</span><span className="ml-1 text-slate-500">Total</span></div>
            </div>
          )}
        </TaskRow>
        <TaskRow label="Rotation" done={perf.rotationTaskDone} duration={rotationTask?.durationSeconds}>
          {rotData && (
            <div className="space-y-1">
              {rotData.rotatedWithNames.length > 0 && (
                <p><span className="font-semibold text-slate-500">Rotated with: </span>{rotData.rotatedWithNames.join(", ")}</p>
              )}
              {rotData.notes && <p><span className="font-semibold text-slate-500">Notes: </span>{rotData.notes}</p>}
            </div>
          )}
        </TaskRow>
        {customCompletions.map(({ task: ct, completion }) => (
          <TaskRow key={ct.id} label={ct.labelEn} done={!!completion} duration={completion?.durationSeconds}>
            {completion && (
              <div className="space-y-1">
                {completion.wasBlocked && <p className="font-semibold text-rose-500">⚠ Assessment was locked</p>}
                {completion.note && <p className="text-slate-700 dark:text-slate-200">{completion.note}</p>}
              </div>
            )}
          </TaskRow>
        ))}
      </div>

      {extraTasks.length > 0 && (
        <div className="mt-3 border-t border-[#DCE9E6] pt-3 dark:border-slate-700">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-500">Extra Tasks</p>
          {extraTasks.map(et => (
            <div key={et.id} className="mb-2 rounded-lg border border-amber-100 bg-amber-50 px-3 py-2 text-xs dark:border-amber-900 dark:bg-amber-950">
              <p className="font-semibold text-amber-700 dark:text-amber-300">{et.note}</p>
            </div>
          ))}
        </div>
      )}

    </div>

      <AdjustmentsPanel
        items={adjustments}
        title={`Deductions & Bonuses — ${friendlyDate(date)}`}
        onAdd={onAddAdjustment}
        emptyHint="Nothing recorded for this day."
      />
    </div>
  );
}

type SummaryPeriod = "month" | "Q1" | "Q2" | "Q3" | "Q4" | "year";

function periodMonthsFor(period: SummaryPeriod, currentMonth: number): number[] {
  if (period === "month") return [currentMonth];
  if (period === "year") return [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const q = parseInt(period.slice(1), 10);
  const start = (q - 1) * 3;
  return [start, start + 1, start + 2];
}

function periodLabelText(period: SummaryPeriod, year: number, month: number): string {
  if (period === "month") return new Date(year, month, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  if (period === "year") return `Year ${year}`;
  return `${period} ${year}`;
}

// ── Month calendar grid ───────────────────────────────────────────────────────
function MonthView({ emp, year, month, period: summaryPeriod, onDayClick, onAddAdjustment }: { emp: typeof SALES_EMPLOYEES[0]; year: number; month: number; period: SummaryPeriod; onDayClick: (date: string) => void; onAddAdjustment: () => void }) {
  const today = todayISO();
  const dim = daysInMonth(year, month);
  const firstDow = new Date(year, month, 1).getDay();
  const cfg = loadCRMTaskConfig();

  // Collect per-day performance for the whole month
  const perfByDay = useMemo(() => {
    const result: Record<number, ReturnType<typeof getDayPerformance>> = {};
    for (let d = 1; d <= dim; d++) {
      const date = isoDate(year, month, d);
      if (date > today) continue;
      if (isWeekend(year, month, d)) continue;
      result[d] = getDayPerformance(emp.id, date, (dt) => countMeetingsForEmployee(emp.name, dt), cfg.requestsTarget, cfg.meetingsTarget, cfg.knowledgeTarget);
    }
    return result;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emp, year, month, dim, today]);

  // Deductions/bonuses keyed by day, so the calendar can flag both
  const adjByDay = useMemo(() => {
    const map: Record<string, CRMAdjustment[]> = {};
    for (const a of adjustmentsForEmployeeInMonth(emp.id, `${year}-${String(month + 1).padStart(2, "0")}`)) {
      (map[a.date] ??= []).push(a);
    }
    return map;
  }, [emp, year, month]);

  // Summary across the selected period (month / Q / year)
  const summary = useMemo(() => {
    const months = periodMonthsFor(summaryPeriod, month);
    let workdays = 0, reqTotal = 0, meetingsDone = 0, tasksDone = 0, knowledgeTotal = 0, callsTotal = 0;
    const adjAcc = { deduction: 0, bonus: 0, net: 0 };

    for (const m of months) {
      const d_im = daysInMonth(year, m);
      for (let d = 1; d <= d_im; d++) {
        const date = isoDate(year, m, d);
        if (date > today) continue;
        if (isWeekend(year, m, d)) continue;
        workdays++;
        // Reuse perfByDay for the current month; compute on the fly for others
        const perf = (m === month)
          ? perfByDay[d]
          : getDayPerformance(emp.id, date, (dt) => countMeetingsForEmployee(emp.name, dt), cfg.requestsTarget, cfg.meetingsTarget, cfg.knowledgeTarget);
        if (!perf) continue;
        reqTotal += perf.requestsCount;
        if (perf.meetingsDone) meetingsDone++;
        knowledgeTotal += perf.knowledgeCount;
        callsTotal += perf.callsCount;
        if (perf.adsTaskDone) tasksDone++;
        if (perf.knowledgeTaskDone) tasksDone++;
        if (perf.callsTaskDone) tasksDone++;
        if (perf.rotationTaskDone) tasksDone++;
      }
      const t = adjustmentTotals(adjustmentsForEmployeeInMonth(emp.id, `${year}-${String(m + 1).padStart(2, "0")}`));
      adjAcc.deduction += t.deduction;
      adjAcc.bonus += t.bonus;
      adjAcc.net += t.net;
    }
    const reqTarget = workdays * cfg.requestsTarget;
    const knowledgeTarget = workdays * cfg.knowledgeTarget;
    const tasksTotal = workdays * 4;

    // Deal count across the period
    const dealsCount = loadDeals().reduce((n, dl) => {
      if (dl.dealStatus === "Cancelled") return n;
      if (!dl.parties.some(p => p.role === "Sales" && p.employeeId === emp.id)) return n;
      const iso = dl.contractDate || dl.reservationDate;
      if (!iso) return n;
      const dt = new Date(`${iso}T00:00`);
      if (dt.getFullYear() !== year) return n;
      if (!months.includes(dt.getMonth())) return n;
      return n + 1;
    }, 0);
    return { workdays, reqTotal, reqTarget, meetingsDone, tasksDone, tasksTotal, knowledgeTotal, knowledgeTarget, adj: adjAcc, dealsCount, callsTotal };
  }, [perfByDay, emp, year, month, summaryPeriod, cfg, today]);

  function cellColor(d: number): string {
    if (isWeekend(year, month, d)) return "bg-slate-50 dark:bg-slate-800/40";
    const date = isoDate(year, month, d);
    if (date > today) return "bg-white dark:bg-slate-900";
    const perf = perfByDay[d];
    if (!perf) return "bg-white dark:bg-slate-900";
    const score = [perf.requestsCount >= perf.requestsTarget, perf.meetingsDone, perf.adsTaskDone, perf.knowledgeTaskDone, perf.callsTaskDone, perf.rotationTaskDone].filter(Boolean).length;
    if (score >= 5) return "bg-emerald-50 dark:bg-emerald-950/40";
    if (score >= 3) return "bg-amber-50 dark:bg-amber-950/30";
    return "bg-rose-50 dark:bg-rose-950/30";
  }

  const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  return (
    <div className="space-y-6">
      {/* Summary cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-9">
        {[
          {
            label: "Deals",
            value: `${summary.dealsCount}`,
            sub: summary.dealsCount === 0 ? "none" : summary.dealsCount === 1 ? "closed" : "closed",
            tone: summary.dealsCount > 0 ? "text-[#0B4F4B] dark:text-[#8FD4C6]" : undefined,
          },
          { label: "Meetings done", value: `${summary.meetingsDone}/${summary.workdays}`, sub: "days with ≥1 meeting" },
          { label: "Requests", value: `${summary.reqTotal}/${summary.reqTarget}`, sub: `${summary.workdays} workdays` },
          { label: "Projects in Market", value: `${summary.knowledgeTotal}/${summary.knowledgeTarget}`, sub: `${Math.round((summary.knowledgeTotal / Math.max(1, summary.knowledgeTarget)) * 100)}% of target` },
          {
            label: "Calls",
            value: `${summary.callsTotal}`,
            sub: "calls logged",
            tone: summary.callsTotal > 0 ? "text-[#0B4F4B] dark:text-[#8FD4C6]" : undefined,
          },
          { label: "Tasks completed", value: `${summary.tasksDone}/${summary.tasksTotal}`, sub: `${Math.round((summary.tasksDone / Math.max(1, summary.tasksTotal)) * 100)}% completion` },
          {
            label: "Total deductions",
            value: summary.adj.deduction > 0 ? `−${fmtD(summary.adj.deduction)}` : "—",
            sub: summaryPeriod === "month" ? "this month" : summaryPeriod === "year" ? "this year" : `this ${summaryPeriod}`,
            tone: summary.adj.deduction > 0 ? "text-rose-600 dark:text-rose-400" : undefined,
          },
          {
            label: "Total bonuses",
            value: summary.adj.bonus > 0 ? `+${fmtD(summary.adj.bonus)}` : "—",
            sub: summaryPeriod === "month" ? "this month" : summaryPeriod === "year" ? "this year" : `this ${summaryPeriod}`,
            tone: summary.adj.bonus > 0 ? "text-emerald-700 dark:text-emerald-400" : undefined,
          },
          {
            label: "Net balance",
            value: netLabel(summary.adj.net),
            sub: "bonuses − deductions",
            tone: netTone(summary.adj.net),
          },
        ].map(({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: string }) => (
          <div key={label} className="rounded-2xl border border-[#DCE9E6] bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
            <p className={`mt-1.5 text-2xl font-semibold ${tone ?? "text-slate-950 dark:text-white"}`}>{value}</p>
            <p className="mt-0.5 text-xs text-slate-400">{sub}</p>
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="overflow-hidden rounded-2xl border border-[#DCE9E6] dark:border-slate-800">
        <div className="grid grid-cols-7 border-b border-[#DCE9E6] dark:border-slate-700">
          {DOW.map(d => (
            <div key={d} className="border-r border-[#DCE9E6] bg-[#F5F8F7] py-2 text-center text-xs font-semibold text-slate-500 last:border-r-0 dark:border-slate-700 dark:bg-slate-800">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {Array.from({ length: firstDow }).map((_, i) => (
            <div key={`empty-${i}`} className="min-h-[72px] border-b border-r border-[#DCE9E6] bg-slate-50 dark:border-slate-700 dark:bg-slate-800/20 last:border-r-0" />
          ))}
          {Array.from({ length: dim }).map((_, i) => {
            const d = i + 1;
            const date = isoDate(year, month, d);
            const isToday = date === today;
            const isFuture = date > today;
            const weekend = isWeekend(year, month, d);
            const perf = perfByDay[d];
            const dayAdj = adjByDay[date] ?? [];
            const hasDeduction = (perf?.deductions.length ?? 0) > 0 || dayAdj.some(a => a.kind === "deduction");
            const hasBonus = dayAdj.some(a => a.kind === "bonus");

            const isClickable = !weekend && !isFuture;
            const CellTag = isClickable ? "button" : "div";

            return (
              <CellTag
                key={d}
                {...(isClickable ? { type: "button" as const, onClick: () => onDayClick(date) } : {})}
                className={`relative min-h-[80px] w-full border-b border-r border-[#DCE9E6] p-2 text-left dark:border-slate-700 last:border-r-0 ${cellColor(d)} ${isClickable ? "cursor-pointer hover:ring-2 hover:ring-inset hover:ring-[#0B4F4B]/30 dark:hover:ring-[#2E7D76]/40" : ""}`}
              >
                <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${isToday ? "bg-[#0B4F4B] text-white" : weekend ? "text-slate-300 dark:text-slate-600" : "text-slate-700 dark:text-slate-200"}`}>{d}</span>
                {!weekend && !isFuture && perf && (
                  <>
                    <div className="mt-1 space-y-0.5">
                      <div className="flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                        <span className={`text-[10px] font-semibold leading-none ${perf.requestsCount >= perf.requestsTarget ? "text-emerald-700 dark:text-emerald-400" : perf.requestsCount > 0 ? "text-amber-600 dark:text-amber-400" : "text-slate-400"}`}>
                          {perf.requestsCount}/{perf.requestsTarget}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                        <span className={`text-[10px] font-semibold leading-none ${perf.meetingsDone ? "text-blue-700 dark:text-blue-400" : perf.meetingsCount > 0 ? "text-amber-600 dark:text-amber-400" : "text-slate-400"}`}>
                          {perf.meetingsCount}/1
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span title="Projects in Market" className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                        <span className={`text-[10px] font-semibold leading-none ${perf.knowledgeTaskDone ? "text-amber-700 dark:text-amber-400" : perf.knowledgeCount > 0 ? "text-amber-600 dark:text-amber-400" : "text-slate-400"}`}>
                          {perf.knowledgeCount}/{perf.knowledgeTarget}
                        </span>
                      </div>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-0.5">
                      {perf.adsTaskDone && <span title="Ads" className="h-1.5 w-1.5 rounded-full bg-purple-500" />}
                      {perf.callsTaskDone && <span title="Calls" className="h-1.5 w-1.5 rounded-full bg-sky-500" />}
                      {perf.rotationTaskDone && <span title="Rotation" className="h-1.5 w-1.5 rounded-full bg-teal-500" />}
                      {hasDeduction && <span title="Deduction" className="h-1.5 w-1.5 rounded-full bg-rose-500" />}
                      {hasBonus && <span title="Bonus" className="h-1.5 w-1.5 rounded-full bg-emerald-600" />}
                    </div>
                  </>
                )}
              </CellTag>
            );
          })}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-4 text-xs text-slate-500">
        {[
          { color: "bg-emerald-500", label: "Requests" },
          { color: "bg-blue-500", label: "Meetings" },
          { color: "bg-amber-500", label: "Projects in Market" },
          { color: "bg-purple-500", label: "Ads ✓" },
          { color: "bg-sky-500", label: "Calls ✓" },
          { color: "bg-teal-500", label: "Rotation ✓" },
          { color: "bg-rose-500", label: "Deduction" },
          { color: "bg-emerald-600", label: "Bonus" },
        ].map(({ color, label }) => (
          <div key={label} className="flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${color}`} />
            {label}
          </div>
        ))}
      </div>

      {/* Deductions & bonuses this month */}
      <AdjustmentsPanel
        items={adjustmentsForEmployeeInMonth(emp.id, `${year}-${String(month + 1).padStart(2, "0")}`)
          .sort((a, b) => a.date.localeCompare(b.date))}
        title={`Deductions & Bonuses — ${MONTH_NAMES[month]} ${year}`}
        onAdd={onAddAdjustment}
        emptyHint="Nothing recorded this month."
      />

      {/* Extra tasks this month */}
      <ExtraTasksList emp={emp} monthPrefix={`${year}-${String(month + 1).padStart(2, "0")}`} />
    </div>
  );
}

// ── Extra tasks list ──────────────────────────────────────────────────────────
function ExtraTasksList({ emp, monthPrefix }: { emp: typeof SALES_EMPLOYEES[0]; monthPrefix?: string }) {
  const extras = loadExtraTasks().filter(t =>
    t.targetEmployeeId === emp.id &&
    (!monthPrefix || t.assignedDate.startsWith(monthPrefix))
  );

  if (extras.length === 0) return null;

  return (
    <div>
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-amber-600 dark:text-amber-400">Extra Tasks Assigned</h3>
      <div className="space-y-2">
        {extras.map(et => (
          <div key={et.id} className="flex items-start gap-3 rounded-xl border border-amber-100 bg-amber-50 px-4 py-3 dark:border-amber-900 dark:bg-amber-950/50">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-amber-800 dark:text-amber-200">{friendlyDate(et.assignedDate)}</span>
                {et.deductionDays > 0 && <Badge tone="danger">{et.deductionDays}d deduction</Badge>}
                {et.acknowledged && <Badge tone="success">Acknowledged</Badge>}
              </div>
              <p className="mt-0.5 text-sm text-amber-700 dark:text-amber-300">{et.note}</p>
              <p className="mt-0.5 text-xs text-amber-500">By {et.createdBy} · {new Date(et.createdAt).toLocaleDateString()}</p>
            </div>
            <button onClick={() => deleteExtraTask(et.id)} className="mt-0.5 text-amber-400 transition hover:text-rose-500">
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Assign extra task modal ───────────────────────────────────────────────────
function AssignTaskModal({ emp, defaultDate, onClose }: { emp: typeof SALES_EMPLOYEES[0]; defaultDate: string; onClose: () => void }) {
  const [date, setDate] = useState(defaultDate);
  const [task, setTask] = useState("");
  const [reason, setReason] = useState("");
  const [deduction, setDeduction] = useState<number>(0);
  const [bonus, setBonus] = useState<number>(0);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);

  const hasTask = task.trim().length > 0;
  const hasReason = reason.trim().length > 0;
  const hasAdjustment = deduction > 0 || bonus > 0;

  // Validation per the 4 scenarios:
  //  1) Adjustment only (no task): reason required
  //  2) Task + adjustment, no reason: OK (task doubles as reason)
  //  3) Task + adjustment + reason: OK
  //  4) Task only (no adjustment, no reason): OK
  //  Must have at least ONE action (task or adjustment).
  const canSubmit =
    (hasTask || hasAdjustment) &&
    !(hasAdjustment && !hasTask && !hasReason);

  function handleSubmit() {
    if (!canSubmit) return;
    const t = task.trim();
    const r = reason.trim();

    // 1. The task (if any) carries ONLY its own text
    if (hasTask) {
      addExtraTask({
        targetEmployeeId: emp.id,
        targetEmployeeName: emp.name,
        assignedDate: date,
        note: t,
        createdBy: "Manager",
        deductionDays: 0, // deduction is tracked as its own adjustment below
      });
    }
    // 2. Deduction carries ONLY its own reason (not the task text)
    if (deduction > 0) {
      addAdjustment({
        employeeId: emp.id,
        employeeName: emp.name,
        date,
        kind: "deduction",
        days: deduction,
        note: r,
        createdBy: "Manager",
      });
    }
    // 3. Bonus carries ONLY its own reason (not the task text)
    if (bonus > 0) {
      addAdjustment({
        employeeId: emp.id,
        employeeName: emp.name,
        date,
        kind: "bonus",
        days: bonus,
        note: r,
        createdBy: "Manager",
      });
    }
    onClose();
  }

  const AMOUNTS: { v: number; label: string }[] = [
    { v: 0, label: "None" },
    { v: 0.25, label: "¼ day" },
    { v: 0.5, label: "0.5 day" },
    { v: 1, label: "1 day" },
    { v: 2, label: "2 days" },
    { v: 3, label: "3 days" },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-[#DCE9E6] bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-[#DCE9E6] px-6 py-4 dark:border-slate-700">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Extra Task · Deduction · Bonus — {emp.name}</h2>
          <button onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100"><X className="h-4 w-4" /></button>
        </div>
        <div className="space-y-4 p-6">
          <div>
            <label className={labelCls}>Date</label>
            <DatePicker value={date} onChange={setDate} max={todayISO()} />
          </div>
          <div>
            <label className={labelCls}>
              Task description <span className="text-slate-400">(optional — fill to assign an extra task)</span>
            </label>
            <textarea rows={2} value={task} onChange={e => setTask(e.target.value)}
              placeholder="e.g. Follow up with the client about the proposal…"
              className={`${inputCls} resize-none`} />
          </div>
          <div>
            <label className={labelCls}>
              Reason for deduction / bonus {hasAdjustment && !hasTask && !hasReason ? <span className="text-rose-500">* required</span> : <span className="text-slate-400">(optional{hasAdjustment && hasTask ? " — defaults to the task text" : ""})</span>}
            </label>
            <textarea rows={2} value={reason} onChange={e => setReason(e.target.value)}
              placeholder="e.g. Missed check-in · exceeded monthly target · etc."
              className={`${inputCls} resize-none`} />
          </div>

          {/* Deduction & Bonus side by side */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>Deduction</label>
              <div className="grid grid-cols-3 gap-1.5">
                {AMOUNTS.map(({ v, label }) => (
                  <label key={v} className={`flex cursor-pointer items-center justify-center rounded-xl border p-2.5 text-sm font-semibold transition ${deduction === v ? "border-rose-400 bg-rose-50 text-rose-600 dark:border-rose-700 dark:bg-rose-950 dark:text-rose-300" : "border-[#DCE9E6] text-slate-500 hover:border-rose-200 dark:border-slate-700"}`}>
                    <input type="radio" name="deduction" value={v} checked={deduction === v} onChange={() => setDeduction(v)} className="sr-only" />
                    {label}
                  </label>
                ))}
              </div>
              {deduction > 0 && (
                <p className="mt-1.5 text-xs text-rose-500">Appears in finance & calendar.</p>
              )}
            </div>
            <div>
              <label className={labelCls}>Bonus</label>
              <div className="grid grid-cols-3 gap-1.5">
                {AMOUNTS.map(({ v, label }) => (
                  <label key={v} className={`flex cursor-pointer items-center justify-center rounded-xl border p-2.5 text-sm font-semibold transition ${bonus === v ? "border-emerald-400 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" : "border-[#DCE9E6] text-slate-500 hover:border-emerald-200 dark:border-slate-700"}`}>
                    <input type="radio" name="bonus" value={v} checked={bonus === v} onChange={() => setBonus(v)} className="sr-only" />
                    {label}
                  </label>
                ))}
              </div>
              {bonus > 0 && (
                <p className="mt-1.5 text-xs text-emerald-600">Appears in finance & calendar.</p>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-3 border-t border-[#DCE9E6] pt-4 dark:border-slate-700">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button onClick={handleSubmit} disabled={!canSubmit}>
              <Check className="h-4 w-4" /> Save
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── All-employees month summary table ─────────────────────────────────────────
function AllMonthView({ year, month, tick, period, onEmpClick }: { year: number; month: number; tick: number; period: SummaryPeriod; onEmpClick: (empId: string) => void }) {
  const today = todayISO();
  const cfg = loadCRMTaskConfig();

  const wonLeadsByEmp = useMemo(() => {
    const leads = loadLeads().filter(l => l.status === "Won");
    const map: Record<string, number> = {};
    for (const l of leads) {
      if (l.assignedToId) map[l.assignedToId] = (map[l.assignedToId] ?? 0) + 1;
    }
    return map;
  // tick ensures this recomputes when leads change in the same session
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick]);

  const periodTargetFn = period === "year" ? "year" : period === "month" ? "month" : period;
  const salesProgress = useMemo(
    () => salesProgressForPeriod(loadDeals(), periodTargetFn, year, month),
    [year, month, periodTargetFn],
  );
  const dealsList = useMemo(() => loadDeals(), [tick]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = useMemo(() => SALES_EMPLOYEES.map(emp => {
    const months = periodMonthsFor(period, month);
    let reqTotal = 0, meetingsDone = 0, knowledgeTotal = 0, tasksDone = 0, tasksTotal = 0, callsTotal = 0;
    let workdays = 0;
    const adjAcc = { deduction: 0, bonus: 0, net: 0 };
    for (const m of months) {
      const d_im = daysInMonth(year, m);
      for (let d = 1; d <= d_im; d++) {
        const date = isoDate(year, m, d);
        if (date > today || isWeekend(year, m, d)) continue;
        workdays++;
        const perf = getDayPerformance(emp.id, date, (dt) => countMeetingsForEmployee(emp.name, dt), cfg.requestsTarget, cfg.meetingsTarget, cfg.knowledgeTarget);
        reqTotal += perf.requestsCount;
        if (perf.meetingsDone) meetingsDone++;
        knowledgeTotal += perf.knowledgeCount;
        callsTotal += perf.callsCount;
        if (perf.adsTaskDone) tasksDone++;
        if (perf.knowledgeTaskDone) tasksDone++;
        if (perf.callsTaskDone) tasksDone++;
        if (perf.rotationTaskDone) tasksDone++;
        tasksTotal += 4;
      }
      const t = adjustmentTotals(adjustmentsForEmployeeInMonth(emp.id, `${year}-${String(m + 1).padStart(2, "0")}`));
      adjAcc.deduction += t.deduction;
      adjAcc.bonus += t.bonus;
      adjAcc.net += t.net;
    }
    const reqTarget = workdays * cfg.requestsTarget;
    const knowledgeTarget = workdays * cfg.knowledgeTarget;
    const wonLeads = wonLeadsByEmp[emp.id] ?? 0;
    const target = salesProgress.find(s => s.employeeId === emp.id);
    const dealsCount = dealsList.reduce((n, dl) => {
      if (dl.dealStatus === "Cancelled") return n;
      if (!dl.parties.some(p => p.role === "Sales" && p.employeeId === emp.id)) return n;
      const iso = dl.contractDate || dl.reservationDate;
      if (!iso) return n;
      const dt = new Date(`${iso}T00:00`);
      if (dt.getFullYear() !== year) return n;
      if (!months.includes(dt.getMonth())) return n;
      return n + 1;
    }, 0);
    return { emp, workdays, reqTotal, reqTarget, meetingsDone, knowledgeTotal, knowledgeTarget, tasksDone, tasksTotal, adj: adjAcc, wonLeads, target, dealsCount, callsTotal };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [year, month, today, wonLeadsByEmp, salesProgress, period, dealsList]);

  function pct(a: number, b: number) { return b === 0 ? 0 : Math.round((a / b) * 100); }
  function tone(a: number, b: number) {
    const p = pct(a, b);
    if (p >= 100) return "text-emerald-700 dark:text-emerald-400";
    if (p >= 50) return "text-amber-600 dark:text-amber-400";
    return "text-rose-600 dark:text-rose-400";
  }

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-2xl border border-[#DCE9E6] dark:border-slate-800">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-sm">
          <thead>
            <tr className="border-b border-[#DCE9E6] bg-[#F5F8F7] dark:border-slate-700 dark:bg-slate-800">
              {["Employee", "Tasks", "Projects in Market", "Calls", "Requests", "Meetings", "Deals", "Target", "Deduction", "Bonus", "Net"].map(h => (
                <th key={h} className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DCE9E6] dark:divide-slate-800">
            {rows.map(({ emp, reqTotal, reqTarget, meetingsDone, workdays, knowledgeTotal, knowledgeTarget, tasksDone, tasksTotal, adj, target, dealsCount, callsTotal }) => (
              <tr key={emp.id} onClick={() => onEmpClick(emp.id)} className="cursor-pointer transition hover:bg-[#F5F8F7] dark:hover:bg-slate-800/50">
                <td className="px-5 py-3">
                  <p className="font-semibold text-slate-900 dark:text-white">{emp.name}</p>
                  <p className="text-xs text-slate-400">{emp.role}</p>
                </td>
                <td className="px-5 py-3">
                  <span className={`font-semibold ${tone(tasksDone, tasksTotal)}`}>{tasksDone}</span>
                  <span className="text-slate-400">/{tasksTotal}</span>
                  <p className="text-[11px] text-slate-400">{pct(tasksDone, tasksTotal)}%</p>
                </td>
                <td className="px-5 py-3">
                  <span className={`font-semibold ${tone(knowledgeTotal, knowledgeTarget)}`}>{knowledgeTotal}</span>
                  <span className="text-slate-400">/{knowledgeTarget}</span>
                </td>
                <td className="px-5 py-3">
                  <span className={callsTotal > 0 ? "font-semibold text-slate-700 dark:text-slate-200" : "text-slate-400"}>
                    {callsTotal > 0 ? callsTotal : "—"}
                  </span>
                </td>
                <td className="px-5 py-3">
                  <span className={`font-semibold ${tone(reqTotal, reqTarget)}`}>{reqTotal}</span>
                  <span className="text-slate-400">/{reqTarget}</span>
                </td>
                <td className="px-5 py-3">
                  <span className={`font-semibold ${tone(meetingsDone, workdays)}`}>{meetingsDone}</span>
                  <span className="text-slate-400">/{workdays} days</span>
                </td>
                <td className="px-5 py-3">
                  <span className={dealsCount > 0 ? "font-semibold text-[#0B4F4B] dark:text-[#8FD4C6]" : "text-slate-400"}>
                    {dealsCount > 0 ? dealsCount : "—"}
                  </span>
                </td>
                <td className="px-5 py-3">
                  {target ? (
                    <>
                      <span className={`font-semibold ${target.pct >= 100 ? "text-emerald-700 dark:text-emerald-400" : target.pct >= 50 ? "text-amber-600 dark:text-amber-400" : target.value > 0 ? "text-slate-700 dark:text-slate-200" : "text-slate-400"}`}>
                        {fmtEGPCompact(target.value)}
                      </span>
                      <span className="text-slate-400">/{fmtEGPCompact(target.target)}</span>
                      <p className="text-[11px] text-slate-400">{target.pct}%</p>
                    </>
                  ) : (
                    <span className="text-slate-400">—</span>
                  )}
                </td>
                <td className="px-5 py-3">
                  <span className={adj.deduction > 0 ? "font-semibold text-rose-600 dark:text-rose-400" : "text-slate-400"}>
                    {adj.deduction > 0 ? fmtD(adj.deduction) : "—"}
                  </span>
                </td>
                <td className="px-5 py-3">
                  <span className={adj.bonus > 0 ? "font-semibold text-emerald-700 dark:text-emerald-400" : "text-slate-400"}>
                    {adj.bonus > 0 ? fmtD(adj.bonus) : "—"}
                  </span>
                </td>
                <td className="px-5 py-3">
                  <span className={`font-semibold ${netTone(adj.net)}`}>{netLabel(adj.net)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-[#DCE9E6] px-5 py-2 text-xs text-slate-400 dark:border-slate-700">Click a row to view that employee&apos;s month in detail.</p>
    </div>
    </div>
  );
}

// ── All-employees day summary ──────────────────────────────────────────────────
function AllDayView({ date, onEmpClick }: { date: string; onEmpClick: (empId: string) => void }) {
  const cfg = loadCRMTaskConfig();
  // Month-to-date sales target progress for the month that contains `date`
  const d = new Date(`${date}T00:00`);
  const salesProgress = useMemo(
    () => salesProgressForPeriod(loadDeals(), "month", d.getFullYear(), d.getMonth()),
    [date], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const dealsList = useMemo(() => loadDeals(), []);

  return (
    <div className="overflow-hidden rounded-2xl border border-[#DCE9E6] dark:border-slate-800">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[1000px] text-sm">
          <thead>
            <tr className="border-b border-[#DCE9E6] bg-[#F5F8F7] dark:border-slate-700 dark:bg-slate-800">
              {["Employee", "Tasks", "Projects", "Calls", "Requests", "Meetings", "Deals", "Ads", "Target (MTD)", "Deduction", "Bonus", "Net"].map(h => (
                <th key={h} className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DCE9E6] dark:divide-slate-800">
            {SALES_EMPLOYEES.map(emp => {
              const perf = getDayPerformance(emp.id, date, (dt) => countMeetingsForEmployee(emp.name, dt), cfg.requestsTarget, cfg.meetingsTarget, cfg.knowledgeTarget);
              const adj = adjustmentTotals(adjustmentsForEmployeeOnDate(emp.id, date));
              const target = salesProgress.find(s => s.employeeId === emp.id);
              const tasksDone = (perf.adsTaskDone ? 1 : 0) + (perf.knowledgeTaskDone ? 1 : 0) + (perf.callsTaskDone ? 1 : 0) + (perf.rotationTaskDone ? 1 : 0);
              const dealsCount = dealsList.reduce((n, dl) => {
                if (dl.dealStatus === "Cancelled") return n;
                if (!dl.parties.some(p => p.role === "Sales" && p.employeeId === emp.id)) return n;
                const iso = dl.contractDate || dl.reservationDate;
                return iso === date ? n + 1 : n;
              }, 0);
              function Cell({ done, label }: { done: boolean; label?: string }) {
                return (
                  <td className="px-3 py-2.5">
                    {done ? (
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400">
                        {label ?? "✓"}
                      </span>
                    ) : (
                      <span className="text-slate-300 dark:text-slate-700">—</span>
                    )}
                  </td>
                );
              }
              return (
                <tr key={emp.id} onClick={() => onEmpClick(emp.id)} className="cursor-pointer transition hover:bg-[#F5F8F7] dark:hover:bg-slate-800/50">
                  <td className="px-3 py-2.5">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{emp.name}</p>
                    <p className="text-[11px] text-slate-400">{emp.role}</p>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-bold ${tasksDone === 4 ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400" : tasksDone > 0 ? "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400" : "text-slate-400"}`}>
                      {tasksDone}/4
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={perf.knowledgeCount > 0 ? "font-semibold text-slate-700 dark:text-slate-200" : "text-slate-300 dark:text-slate-700"}>
                      {perf.knowledgeCount > 0 ? perf.knowledgeCount : "—"}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={perf.callsCount > 0 ? "font-semibold text-slate-700 dark:text-slate-200" : "text-slate-300 dark:text-slate-700"}>
                      {perf.callsCount > 0 ? perf.callsCount : "—"}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={perf.requestsCount > 0 ? "font-semibold text-slate-700 dark:text-slate-200" : "text-slate-300 dark:text-slate-700"}>
                      {perf.requestsCount > 0 ? perf.requestsCount : "—"}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={perf.meetingsCount > 0 ? "font-semibold text-slate-700 dark:text-slate-200" : "text-slate-300 dark:text-slate-700"}>
                      {perf.meetingsCount > 0 ? perf.meetingsCount : "—"}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    {dealsCount > 0 ? (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-[#E8F3F1] px-2 py-0.5 text-xs font-bold text-[#0B4F4B] dark:bg-[#133E3C] dark:text-[#8FD4C6]">
                        {dealsCount}
                      </span>
                    ) : <span className="text-slate-300 dark:text-slate-700">—</span>}
                  </td>
                  <Cell done={perf.adsTaskDone} />
                  <td className="px-3 py-2.5">
                    {target ? (
                      <div>
                        <div className="flex items-baseline gap-0.5 text-xs">
                          <span className={`font-bold ${target.pct >= 100 ? "text-emerald-700 dark:text-emerald-400" : target.pct >= 50 ? "text-amber-600 dark:text-amber-400" : target.value > 0 ? "text-slate-700 dark:text-slate-200" : "text-slate-400"}`}>
                            {fmtEGPCompact(target.value)}
                          </span>
                          <span className="text-slate-400">/{fmtEGPCompact(target.target)}</span>
                        </div>
                        <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div className={`h-full rounded-full ${target.pct >= 100 ? "bg-emerald-500" : target.pct >= 50 ? "bg-amber-400" : "bg-slate-300"}`}
                            style={{ width: `${Math.min(100, target.pct)}%` }} />
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-300 dark:text-slate-700">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={adj.deduction > 0 ? "font-semibold text-rose-600 dark:text-rose-400" : "text-slate-300 dark:text-slate-700"}>
                      {adj.deduction > 0 ? fmtD(adj.deduction) : "—"}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <span className={adj.bonus > 0 ? "font-semibold text-emerald-700 dark:text-emerald-400" : "text-slate-300 dark:text-slate-700"}>
                      {adj.bonus > 0 ? fmtD(adj.bonus) : "—"}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    {adj.deduction === 0 && adj.bonus === 0
                      ? <span className="text-slate-300 dark:text-slate-700">—</span>
                      : <span className={`font-semibold ${netTone(adj.net)}`}>{netLabel(adj.net)}</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="border-t border-[#DCE9E6] px-5 py-2 text-xs text-slate-400 dark:border-slate-700">Click a row to view that employee&apos;s day in detail.</p>
    </div>
  );
}

// ── Competition leaderboards ─────────────────────────────────────────────────
function initialsOf(name: string): string {
  return name.split(/\s+/).map(w => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
}
function avatarColorForName(name: string): string {
  const palette = ["bg-sky-500", "bg-emerald-500", "bg-rose-500", "bg-amber-500", "bg-violet-500", "bg-cyan-500", "bg-indigo-500", "bg-fuchsia-500"];
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return palette[h % palette.length];
}

function BestBoard({ title, entries, metric, enabled, daysLeft, forever, onEnable, onDisable, canToggle }: { title: string; entries: { id: string; name: string; score: number }[]; metric?: CompetitionMetric; enabled?: boolean; daysLeft?: number | null; forever?: boolean; onEnable?: (duration: CompetitionDuration) => void; onDisable?: () => void; canToggle?: boolean }) {
  const sorted = [...entries].sort((a, b) => b.score - a.score);
  const [draftDuration, setDraftDuration] = useState<CompetitionDuration>(7);
  return (
    <div className="rounded-2xl border border-[#DCE9E6] bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-[#0B4F4B] dark:text-[#8FD4C6]" />
          <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">{title}</h3>
          {canToggle && enabled && forever && (
            <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
              Always on
            </span>
          )}
          {canToggle && enabled && !forever && typeof daysLeft === "number" && daysLeft > 0 && (
            <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
              {daysLeft}d left
            </span>
          )}
        </div>
        {canToggle && metric && onEnable && onDisable && (
          <div className="flex items-center gap-1.5">
            {enabled ? (
              <button
                type="button"
                onClick={onDisable}
                className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-700 transition hover:border-rose-300 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
              >
                Turn off
              </button>
            ) : (
              <>
                <select
                  value={String(draftDuration)}
                  onChange={e => setDraftDuration(e.target.value === "forever" ? "forever" : (parseInt(e.target.value, 10) as 7 | 14 | 30))}
                  className="rounded-lg border border-[#DCE9E6] bg-white px-1.5 py-1 text-[10px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  {DURATION_OPTIONS.map(o => (
                    <option key={String(o.value)} value={String(o.value)}>{o.label}</option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => onEnable(draftDuration)}
                  className="rounded-lg bg-[#0B4F4B] px-2 py-1 text-[10px] font-semibold text-white hover:bg-[#063C39]"
                >
                  Enable
                </button>
              </>
            )}
          </div>
        )}
      </div>
      {sorted.length === 0 || sorted.every(e => e.score === 0) ? (
        <p className="py-4 text-center text-xs text-slate-400">No activity yet</p>
      ) : (
        <div className="flex flex-col gap-1">
          {sorted.map((e, i) => {
            const maxScore = sorted[0]?.score ?? 1;
            const isFirst = i === 0 && e.score > 0;
            const rankColor = i === 0 ? "text-amber-500" : i === 1 ? "text-slate-400" : i === 2 ? "text-orange-400" : "text-slate-300 dark:text-slate-600";
            return (
              <div key={e.id}
                className={`flex items-center gap-2 rounded-lg px-2 py-1.5 ${isFirst ? "bg-amber-50 dark:bg-amber-900/20" : "hover:bg-slate-50 dark:hover:bg-slate-800/40"}`}
              >
                <span className={`w-4 shrink-0 text-center text-[11px] font-bold ${rankColor}`}>{i + 1}</span>
                <div className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white ${avatarColorForName(e.name)}`}>
                  {initialsOf(e.name)}
                </div>
                <span className={`flex-1 truncate text-xs font-medium ${isFirst ? "text-slate-800 dark:text-slate-100" : "text-slate-600 dark:text-slate-300"}`}>{e.name}</span>
                {/* Mini bar showing relative score */}
                {maxScore > 0 && (
                  <div className="hidden w-10 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 sm:block" style={{ height: "4px" }}>
                    <div className={`h-full rounded-full ${isFirst ? "bg-amber-400" : "bg-slate-300 dark:bg-slate-600"}`}
                      style={{ width: `${Math.round((e.score / maxScore) * 100)}%` }} />
                  </div>
                )}
                <span className={`min-w-[1.75rem] text-right text-xs font-bold tabular-nums ${isFirst ? "text-amber-600 dark:text-amber-400" : "text-slate-500 dark:text-slate-400"}`}>
                  {e.score}
                </span>
                {isFirst && <Star className="h-3 w-3 fill-amber-400 text-amber-400" />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function CompetitionSection({ year, month, period }: { year: number; month: number; period: SummaryPeriod }) {
  const cfg = loadCRMTaskConfig();
  const today = todayISO();
  const { employeeRole } = useIdentity();
  const canToggle = employeeRole === "CEO / Owner" || employeeRole === "Operations Admin" || employeeRole === "Sales Manager";
  const [cfgRaw, setCfgRaw] = useState(() => loadCompetitionConfig());
  useEffect(() => {
    const unsub = onCompetitionConfigChanged(() => setCfgRaw(loadCompetitionConfig()));
    return unsub;
  }, []);
  const enabledCfg = competitionEnabledMap(cfgRaw);
  function enable(metric: CompetitionMetric, duration: CompetitionDuration) {
    setCompetitionMetric(metric, duration);
  }
  function disable(metric: CompetitionMetric) {
    setCompetitionMetric(metric, null);
  }

  const metrics = useMemo(() => {
    const months = periodMonthsFor(period, month);
    const leads = loadLeads();
    const deals = loadDeals();

    return SALES_EMPLOYEES.map(emp => {
      let requests = 0, meetings = 0, projects = 0, calls = 0, cleanDays = 0, tasks = 0;
      // Attendance (clean) = workday with no deduction records on that date
      const allDeductions = deductionsForEmployee(emp.id);
      const deductionDates = new Set(allDeductions.map(d => d.date));

      for (const m of months) {
        const d_im = daysInMonth(year, m);
        for (let d = 1; d <= d_im; d++) {
          const date = isoDate(year, m, d);
          if (date > today || isWeekend(year, m, d)) continue;
          const perf = getDayPerformance(emp.id, date, (dt) => countMeetingsForEmployee(emp.name, dt), cfg.requestsTarget, cfg.meetingsTarget, cfg.knowledgeTarget);
          requests += perf.requestsCount;
          if (perf.meetingsDone) meetings++;
          projects += perf.knowledgeCount;
          calls += perf.callsCount;
          if (!deductionDates.has(date)) cleanDays++;
          if (perf.adsTaskDone) tasks++;
          if (perf.knowledgeTaskDone) tasks++;
          if (perf.callsTaskDone) tasks++;
          if (perf.rotationTaskDone) tasks++;
        }
      }
      // Leads won in the period, assigned to this rep
      const leadsWon = leads.reduce((n, l) => {
        if (l.status !== "Won") return n;
        if (l.assignedToId !== emp.id) return n;
        const iso = (l.createdAt ?? "").slice(0, 10);
        if (!iso) return n;
        const dt = new Date(`${iso}T00:00`);
        if (dt.getFullYear() !== year) return n;
        if (!months.includes(dt.getMonth())) return n;
        return n + 1;
      }, 0);
      // Deals closed in the period, where rep is Sales party
      const dealsCount = deals.reduce((n, dl) => {
        if (dl.dealStatus === "Cancelled") return n;
        if (!dl.parties.some(p => p.role === "Sales" && p.employeeId === emp.id)) return n;
        const iso = dl.contractDate || dl.reservationDate;
        if (!iso) return n;
        const dt = new Date(`${iso}T00:00`);
        if (dt.getFullYear() !== year) return n;
        if (!months.includes(dt.getMonth())) return n;
        return n + 1;
      }, 0);

      return { emp, requests, meetings, projects, calls, cleanDays, leadsWon, tasks, dealsCount };
    });
  }, [year, month, period, cfg, today]);

  const toEntries = (field: (m: typeof metrics[0]) => number) =>
    metrics.map(m => ({ id: m.emp.id, name: m.emp.name, score: field(m) }));

  const cards: { metric: CompetitionMetric; title: string; get: (m: typeof metrics[0]) => number }[] = [
    { metric: "attendance", title: COMPETITION_LABELS.attendance, get: m => m.cleanDays },
    { metric: "tasks",      title: COMPETITION_LABELS.tasks,      get: m => m.tasks },
    { metric: "projects",   title: COMPETITION_LABELS.projects,   get: m => m.projects },
    { metric: "leads",      title: COMPETITION_LABELS.leads,      get: m => m.leadsWon },
    { metric: "calls",      title: COMPETITION_LABELS.calls,      get: m => m.calls },
    { metric: "requests",   title: COMPETITION_LABELS.requests,   get: m => m.requests },
    { metric: "meetings",   title: COMPETITION_LABELS.meetings,   get: m => m.meetings },
    { metric: "deals",      title: COMPETITION_LABELS.deals,      get: m => m.dealsCount },
  ];

  return (
    <section className="mb-6">
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-500" />
          <h2 className="text-base font-bold text-slate-900 dark:text-white">The Best</h2>
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-600 dark:bg-amber-950/40 dark:text-amber-400">Leaderboard</span>
        </div>
        {canToggle && (
          <p className="text-xs text-slate-400">Pick a duration and enable to show on sales Home.</p>
        )}
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {cards.map(c => (
          <BestBoard
            key={c.metric}
            title={c.title}
            entries={toEntries(c.get)}
            metric={c.metric}
            enabled={enabledCfg[c.metric]}
            daysLeft={daysRemaining(cfgRaw, c.metric)}
            forever={isForever(cfgRaw, c.metric)}
            onEnable={d => enable(c.metric, d)}
            onDisable={() => disable(c.metric)}
            canToggle={canToggle}
          />
        ))}
      </div>
    </section>
  );
}

// ── Main workspace ────────────────────────────────────────────────────────────
type ViewMode = "day" | "month";

export function CRMPerformanceWorkspace() {
  const { employeeId: ME_ID } = useIdentity();
  const today = todayISO();
  const todayDate = new Date();

  const [ready, setReady] = useState(false);
  const [selectedEmpId, setSelectedEmpId] = useState(SALES_EMPLOYEES[0]?.id ?? "");
  const [viewMode, setViewMode] = useState<ViewMode>("day");
  const [selectedDate, setSelectedDate] = useState(today);
  const [viewYear, setViewYear] = useState(todayDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(todayDate.getMonth());
  const [summaryPeriod, setSummaryPeriod] = useState<SummaryPeriod>("month");
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    setReady(true);
    const unsub = onCRMChanged(() => setTick(t => t + 1));
    return unsub;
  }, []);

  void tick;

  if (!ready) return null;

  const selectedEmp = SALES_EMPLOYEES.find(e => e.id === selectedEmpId) ?? SALES_EMPLOYEES[0];

  function prevMonth() {
    if (viewMonth === 0) { setViewYear(y => y - 1); setViewMonth(11); }
    else setViewMonth(m => m - 1);
  }
  function nextMonth() {
    if (viewMonth === 11) { setViewYear(y => y + 1); setViewMonth(0); }
    else setViewMonth(m => m + 1);
  }

  return (
    <div className="pb-10">
      {/* Header */}
      <header className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0B4F4B] dark:text-[#8FD4C6]">CRM</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-[-0.03em] text-slate-950 dark:text-white sm:text-4xl">Team Performance</h1>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">Review daily and monthly performance for each sales agent.</p>
      </header>

      {/* Controls */}
      <div className="mb-6 flex flex-wrap items-center gap-3">
        {/* My Performance shortcut */}
        <button
          onClick={() => setSelectedEmpId(ME_ID)}
          className={`rounded-xl border px-4 py-2 text-sm font-semibold transition ${selectedEmpId === ME_ID ? "border-[#0B4F4B] bg-[#0B4F4B] text-white" : "border-[#DCE9E6] bg-white text-[#0B4F4B] hover:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-[#8FD4C6]"}`}
        >
          My Performance
        </button>

        {/* Employee selector */}
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-slate-400" />
          <select
            value={selectedEmpId}
            onChange={e => setSelectedEmpId(e.target.value)}
            className="rounded-xl border border-[#DCE9E6] bg-white px-4 py-2 text-sm font-medium dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="all">All Employees</option>
            {SALES_EMPLOYEES.map(e => (
              <option key={e.id} value={e.id}>{e.name} — {e.role}</option>
            ))}
          </select>
        </div>

        {/* Day/Month tab */}
        <div className="flex gap-1 rounded-2xl border border-[#DCE9E6] bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          {(["day", "month"] as const).map(m => (
            <button key={m} onClick={() => setViewMode(m)}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${viewMode === m ? "bg-[#0B4F4B] text-white" : "text-slate-500 hover:text-[#0B4F4B] dark:text-slate-400"}`}>
              {m.charAt(0).toUpperCase() + m.slice(1)}
            </button>
          ))}
        </div>

        {/* Date / month picker */}
        {viewMode === "day" ? (
          <div className="flex items-center gap-2">
            <DatePicker value={selectedDate} max={today} onChange={setSelectedDate} className="w-48" />
          </div>
        ) : (
          <>
            <div className="flex items-center gap-1 rounded-2xl border border-[#DCE9E6] bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
              <button onClick={prevMonth} className="rounded-xl p-2 text-slate-500 transition hover:bg-[#E8F3F1] hover:text-[#0B4F4B] dark:hover:bg-slate-800"><ChevronLeft className="h-4 w-4" /></button>
              <span className="min-w-36 text-center text-sm font-semibold text-slate-900 dark:text-white">{MONTH_NAMES[viewMonth]} {viewYear}</span>
              <button onClick={nextMonth} className="rounded-xl p-2 text-slate-500 transition hover:bg-[#E8F3F1] hover:text-[#0B4F4B] dark:hover:bg-slate-800"><ChevronRight className="h-4 w-4" /></button>
            </div>
            {/* Summary period tabs */}
            <div className="flex flex-wrap gap-1 rounded-2xl border border-[#DCE9E6] bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
              {(["month", "Q1", "Q2", "Q3", "Q4", "year"] as SummaryPeriod[]).map(p => (
                <button key={p} onClick={() => setSummaryPeriod(p)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${summaryPeriod === p ? "bg-[#0B4F4B] text-white" : "text-slate-500 hover:text-[#0B4F4B] dark:text-slate-400"}`}>
                  {p === "month" ? "Monthly" : p === "year" ? "Yearly" : p}
                </button>
              ))}
            </div>
          </>
        )}

        {/* Manager actions — only for a specific employee */}
        {selectedEmpId !== "all" && (
          <div className="ml-auto flex items-center gap-2">
            <Button onClick={() => setShowAssignModal(true)}>
              <Scale className="h-4 w-4" /> Extra Task · Deduction · Bonus
            </Button>
          </div>
        )}
      </div>

      {/* Sales targets — hidden for single-employee day view (shown inside DayPerfCard instead) */}
      {!(selectedEmpId !== "all" && viewMode === "day") && (
        <PerfSalesTargets
          selectedEmpId={selectedEmpId}
          onSelectEmp={setSelectedEmpId}
          period={viewMode === "month" ? summaryPeriod : "month"}
          year={viewYear}
          month={viewMonth}
        />
      )}

      {/* Competition leaderboards — when "All Employees" is selected (any view) */}
      {selectedEmpId === "all" && (
        <CompetitionSection year={viewYear} month={viewMonth} period={viewMode === "month" ? summaryPeriod : "month"} />
      )}

      {/* Content */}
      {selectedEmpId === "all" ? (
        viewMode === "day" ? (
          <AllDayView date={selectedDate} onEmpClick={(id) => { setSelectedEmpId(id); }} />
        ) : (
          <AllMonthView year={viewYear} month={viewMonth} tick={tick} period={summaryPeriod} onEmpClick={(id) => { setSelectedEmpId(id); }} />
        )
      ) : viewMode === "day" ? (
        <DayPerfCard
          emp={selectedEmp}
          date={selectedDate}
          onAssignTask={() => setShowAssignModal(true)}
          onAddAdjustment={() => setShowAssignModal(true)}
        />
      ) : (
        <MonthView
          emp={selectedEmp}
          year={viewYear}
          month={viewMonth}
          period={summaryPeriod}
          onDayClick={(date) => { setSelectedDate(date); setViewMode("day"); }}
          onAddAdjustment={() => setShowAssignModal(true)}
        />
      )}

      {showAssignModal && selectedEmpId !== "all" && selectedEmp && (
        <AssignTaskModal
          emp={selectedEmp}
          defaultDate={viewMode === "day" ? selectedDate : today}
          onClose={() => setShowAssignModal(false)}
        />
      )}

    </div>
  );
}

function fmtEGPCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M EGP`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}k EGP`;
  return `${n.toLocaleString("en-EG")} EGP`;
}

const MONTH_LABELS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function DayPerfSalesTarget({ empId, date }: { empId: string; date: string }) {
  const [deals, setDeals] = useState<ReturnType<typeof loadDeals>>([]);
  useEffect(() => { setDeals(loadDeals()); }, []);
  const d = new Date(`${date}T00:00`);
  const year = d.getFullYear();
  const monthIdx = d.getMonth();
  const qLabel = (`Q${Math.floor(monthIdx / 3) + 1}`) as "Q1" | "Q2" | "Q3" | "Q4";
  const [historyYear, setHistoryYear] = useState(year);
  const [showHistory, setShowHistory] = useState(false);

  const month = useMemo(() => salesProgressForPeriod(deals, "month", year, monthIdx).find(x => x.employeeId === empId), [deals, year, monthIdx, empId]);
  const quarter = useMemo(() => salesProgressForPeriod(deals, qLabel, year).find(x => x.employeeId === empId), [deals, qLabel, year, empId]);

  if (!month || !quarter) return null;

  return (
    <div className="mb-4 rounded-xl border border-[#DCE9E6] p-3 dark:border-slate-700">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Sales Target</p>
        <span className="text-[10px] text-slate-400">{MONTH_LABELS_SHORT[monthIdx]} · {qLabel} {year}</span>
      </div>
      <div className="space-y-2.5">
        <PerfTargetBar label={`${MONTH_LABELS_SHORT[monthIdx]} ${year}`} value={month.value} target={month.target} pct={month.pct} />
        <PerfTargetBar label={`${qLabel} ${year}`} value={quarter.value} target={quarter.target} pct={quarter.pct} />
      </div>
      <div className="mt-3 flex justify-end">
        <button onClick={() => setShowHistory(s => !s)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE9E6] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B4F4B] hover:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-[#8FD4C6]">
          {showHistory ? <Minus className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
          {showHistory ? "Hide history" : "Show history & past years"}
        </button>
      </div>
      {showHistory && (
        <PerfTargetHistory
          deals={deals}
          employeeId={empId}
          year={historyYear}
          onYearChange={setHistoryYear}
          currentYear={year}
        />
      )}
    </div>
  );
}

function PerfSalesTargets({ selectedEmpId, onSelectEmp, period, year, month }: { selectedEmpId: string; onSelectEmp: (id: string) => void; period: SummaryPeriod; year: number; month: number }) {
  const [deals, setDeals] = useState<ReturnType<typeof loadDeals>>([]);
  useEffect(() => { setDeals(loadDeals()); }, []);

  const now = new Date();
  const currentYear = now.getFullYear();
  const [historyYear, setHistoryYear] = useState(currentYear);
  const [showHistory, setShowHistory] = useState(false);

  // Choose what to display based on the selected period
  // - "month"  → show current month + current quarter bars
  // - "Q1-Q4"  → show the selected quarter bar only
  // - "year"   → show the full-year bar only
  const progress = useMemo(() => {
    if (period === "month") {
      return {
        kind: "month" as const,
        month: salesProgressForPeriod(deals, "month", year, month),
        quarter: salesProgressForPeriod(deals, (`Q${Math.floor(month / 3) + 1}`) as "Q1" | "Q2" | "Q3" | "Q4", year),
      };
    }
    return {
      kind: period,
      data: salesProgressForPeriod(deals, period, year),
    };
  }, [deals, period, year, month]);

  const idsFromData = progress.kind === "month" ? progress.month.map(m => m.employeeId) : progress.data.map(m => m.employeeId);
  const reps = selectedEmpId === "all" ? idsFromData : [selectedEmpId];

  const visible = reps.map(id => {
    if (progress.kind === "month") {
      const m = progress.month.find(x => x.employeeId === id);
      const q = progress.quarter.find(x => x.employeeId === id);
      if (!m || !q) return null;
      return { id, name: m.employeeName, kind: "month" as const, month: m, quarter: q };
    }
    const d = progress.data.find(x => x.employeeId === id);
    if (!d) return null;
    return { id, name: d.employeeName, kind: progress.kind, single: d };
  }).filter((x): x is NonNullable<typeof x> => x !== null);

  if (visible.length === 0) return null;

  const singleEmp = selectedEmpId !== "all";
  const periodHeader = period === "month"
    ? `${MONTH_LABELS_SHORT[month]} · Q${Math.floor(month / 3) + 1} ${year}`
    : period === "year" ? `Year ${year}` : `${period} ${year}`;

  return (
    <section className="mb-6 rounded-2xl border border-[#DCE9E6] bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      {/* Header */}
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Sales Targets</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Monthly: <b className="text-[#0B4F4B] dark:text-[#8FD4C6]">{fmtEGPCompact(MONTHLY_SALES_TARGET_EGP)}</b>
            {" · "}Quarterly: <b className="text-[#0B4F4B] dark:text-[#8FD4C6]">{fmtEGPCompact(QUARTERLY_SALES_TARGET_EGP)}</b>
            {" · "}Yearly: <b className="text-[#0B4F4B] dark:text-[#8FD4C6]">{fmtEGPCompact(YEARLY_SALES_TARGET_EGP)}</b>
          </p>
        </div>
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{periodHeader}</span>
      </div>

      {/* Per-rep progress */}
      <div className={`grid gap-3 ${visible.length === 1 ? "sm:grid-cols-1" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
        {visible.map(v => (
          <button
            key={v.id}
            onClick={() => onSelectEmp(v.id)}
            className={`rounded-xl border p-3 text-left transition hover:border-[#0B4F4B] ${v.id === selectedEmpId ? "border-[#0B4F4B] bg-[#F0F8F6] dark:border-[#8FD4C6]/60 dark:bg-[#133E3C]" : "border-[#DCE9E6] bg-[#F8FBFA] dark:border-slate-700 dark:bg-slate-800/50"}`}
          >
            <p className="text-sm font-semibold text-slate-900 dark:text-white">{v.name}</p>
            <div className="mt-3 space-y-2.5">
              {v.kind === "month" ? (
                <>
                  <PerfTargetBar label={`${MONTH_LABELS_SHORT[month]} ${year}`} value={v.month.value} target={v.month.target} pct={v.month.pct} />
                  <PerfTargetBar label={`Q${Math.floor(month / 3) + 1} ${year}`} value={v.quarter.value} target={v.quarter.target} pct={v.quarter.pct} />
                </>
              ) : (
                <PerfTargetBar label={periodHeader} value={v.single.value} target={v.single.target} pct={v.single.pct} />
              )}
            </div>
          </button>
        ))}
      </div>

      {/* Expand / History */}
      {singleEmp && (
        <>
          <div className="mt-4 flex justify-end">
            <button
              onClick={() => setShowHistory(s => !s)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE9E6] bg-white px-3 py-1.5 text-xs font-semibold text-[#0B4F4B] transition hover:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-[#8FD4C6]"
            >
              {showHistory ? <Minus className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
              {showHistory ? "Hide history" : "Show history & past years"}
            </button>
          </div>

          {showHistory && (
            <PerfTargetHistory
              deals={deals}
              employeeId={selectedEmpId}
              year={historyYear}
              onYearChange={setHistoryYear}
              currentYear={currentYear}
            />
          )}
        </>
      )}
    </section>
  );
}

function PerfTargetHistory({
  deals, employeeId, year, onYearChange, currentYear,
}: {
  deals: ReturnType<typeof loadDeals>;
  employeeId: string;
  year: number;
  onYearChange: (y: number) => void;
  currentYear: number;
}) {
  const yearProg = salesProgressForPeriod(deals, "year", year).find(x => x.employeeId === employeeId);
  const quarters = (["Q1", "Q2", "Q3", "Q4"] as const).map(q => ({
    label: q,
    data: salesProgressForPeriod(deals, q, year).find(x => x.employeeId === employeeId),
  }));
  const months = MONTH_LABELS_SHORT.map((label, i) => ({
    label,
    data: salesProgressForPeriod(deals, "month", year, i).find(x => x.employeeId === employeeId),
  }));

  if (!yearProg) return null;

  return (
    <div className="mt-5 border-t border-[#DCE9E6] pt-5 dark:border-slate-800">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">History · {year}</h3>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-[#DCE9E6] bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
            <button onClick={() => onYearChange(year - 1)} className="rounded-lg p-1 text-slate-500 hover:bg-[#E8F3F1] hover:text-[#0B4F4B] dark:hover:bg-slate-800">
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-14 text-center text-xs font-semibold tabular-nums text-slate-900 dark:text-white">{year}</span>
            <button onClick={() => onYearChange(year + 1)} className="rounded-lg p-1 text-slate-500 hover:bg-[#E8F3F1] hover:text-[#0B4F4B] dark:hover:bg-slate-800">
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {year !== currentYear && (
            <button onClick={() => onYearChange(currentYear)}
              className="rounded-xl border border-[#DCE9E6] bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
              Current
            </button>
          )}
        </div>
      </div>

      {/* Yearly */}
      <div className="mb-3 rounded-xl border border-[#DCE9E6] bg-[#F8FBFA] p-3 dark:border-slate-700 dark:bg-slate-800/50">
        <PerfTargetBar label="Yearly" value={yearProg.value} target={yearProg.target} pct={yearProg.pct} />
      </div>

      {/* Quarters */}
      <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {quarters.map(q => q.data && (
          <div key={q.label} className="rounded-xl border border-[#DCE9E6] bg-[#F8FBFA] p-3 dark:border-slate-700 dark:bg-slate-800/50">
            <PerfTargetBar label={q.label} value={q.data.value} target={q.data.target} pct={q.data.pct} />
          </div>
        ))}
      </div>

      {/* Months */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {months.map(m => m.data && (
          <div key={m.label} className="rounded-xl border border-[#DCE9E6] bg-[#F8FBFA] p-3 dark:border-slate-700 dark:bg-slate-800/50">
            <PerfTargetBar label={m.label} value={m.data.value} target={m.data.target} pct={m.data.pct} />
          </div>
        ))}
      </div>
    </div>
  );
}

function PerfTargetBar({ label, value, target, pct }: { label: string; value: number; target: number; pct: number }) {
  const barColor = pct >= 100 ? "bg-emerald-500" : pct >= 60 ? "bg-[#0B4F4B]" : pct >= 30 ? "bg-amber-500" : "bg-rose-400";
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-[11px]">
        <span className="font-semibold uppercase tracking-wide text-slate-500">{label}</span>
        <span className="tabular-nums text-slate-600 dark:text-slate-300">
          {fmtEGPCompact(value)} <span className="text-slate-400">/ {fmtEGPCompact(target)}</span>
          <span className={`ml-1.5 font-semibold ${pct >= 100 ? "text-emerald-600" : "text-slate-500"}`}>{pct}%</span>
        </span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div className={`h-full transition-all ${barColor}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
