"use client";

import { useState } from "react";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { type Lead, type LeadAction, type LeadActionType, type LeadsIdentity, ACTION_COLORS, leadStats } from "@/lib/leads-store";
import { addDaysISO, fmtDateGB, nameInitials, todayISO } from "@/lib/format";
import { avatarColor, fmtDateTime } from "./helpers";

interface LeadsDashboardProps {
  leads: Lead[];
  allActions: LeadAction[];
  filterRep: string;
  identity: LeadsIdentity;
  onOpenDetail: (lead: Lead) => void;
}

export function LeadsDashboard({ leads, allActions, filterRep, onOpenDetail }: Omit<LeadsDashboardProps, "identity">) {
  const [delayTab, setDelayTab]         = useState<"Follow up" | "Follow up to meeting" | "No Answer" | "No Answer At All">("Follow up");
  const [activityDate, setActivityDate] = useState(todayISO());
  const [activityActionTab, setActivityActionTab] = useState<"No Answer" | "Follow up" | "Follow up to meeting">("No Answer");
  const [bestPeriod, setBestPeriod]     = useState<"All" | "Today" | "Weekly" | "Monthly">("Monthly");

  const repFilteredLeads = filterRep === "All" ? leads : leads.filter(l => l.assignedToId === filterRep || l.submittedById === filterRep);
  const stats = leadStats(repFilteredLeads);

  const overdue            = leads.filter(l => l.nextActionDate && new Date(l.nextActionDate) <= new Date());
  const delayFollowUp      = overdue.filter(l => l.lastActionType === "Follow up");
  const delayMeeting       = overdue.filter(l => l.lastActionType === "Follow up to meeting");
  const delayNoAnswer      = overdue.filter(l => l.lastActionType === "No Answer");
  const delayNoAnswerAtAll = overdue.filter(l => l.lastActionType === "No Answer At All");
  const delayMap: Record<string, Lead[]> = { "Follow up": delayFollowUp, "Follow up to meeting": delayMeeting, "No Answer": delayNoAnswer, "No Answer At All": delayNoAnswerAtAll };

  const activityDates = Array.from({ length: 5 }, (_, i) => addDaysISO(-i));
  const actForDate    = allActions.filter(a => a.createdAt.slice(0, 10) === activityDate);
  const actNoAnswer   = actForDate.filter(a => a.actionType === "No Answer" || a.actionType === "No Answer At All");
  const actFollowUp   = actForDate.filter(a => a.actionType === "Follow up");
  const actMeeting    = actForDate.filter(a => a.actionType === "Follow up to meeting");
  const actMap: Record<string, LeadAction[]> = { "No Answer": actNoAnswer, "Follow up": actFollowUp, "Follow up to meeting": actMeeting };
  const lastComments  = [...allActions].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 20);

  const bestStart = (() => {
    const now = new Date();
    if (bestPeriod === "Today") return new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    if (bestPeriod === "Weekly") { const d = new Date(now); d.setDate(d.getDate() - 7); return d.toISOString(); }
    if (bestPeriod === "Monthly") { const d = new Date(now); d.setMonth(d.getMonth() - 1); return d.toISOString(); }
    return "";
  })();
  const filteredActions = bestStart ? allActions.filter(a => a.createdAt >= bestStart) : allActions;
  const actionCounts    = new Map<string, { name: string; count: number }>();
  filteredActions.forEach(a => { const prev = actionCounts.get(a.createdById); actionCounts.set(a.createdById, { name: a.createdByName, count: (prev?.count || 0) + 1 }); });
  const leaderboard = [...actionCounts.entries()].map(([, v]) => v).sort((a, b) => b.count - a.count).slice(0, 10);

  const todayStr = todayISO();

  return (
    <div className="flex flex-col gap-6">
      {/* Activity + The Best */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 rounded-2xl border border-border bg-surface-card p-5 lg:col-span-2">
          <h3 className="mb-3 text-sm font-semibold text-primary">Activity</h3>
          <div className="mb-3 flex gap-2 overflow-x-auto border-b border-border pb-3 [scrollbar-width:none]">
            <button type="button" aria-pressed={activityDate === ""} onClick={() => setActivityDate("")}
              className={cn("shrink-0 rounded-full px-3 py-1 text-xs font-medium transition", activityDate === "" ? "bg-brand-700 text-white" : "text-muted hover:text-primary")}>
              Fresh leads <span className="ml-1 opacity-70">{stats.fresh}</span>
            </button>
            {activityDates.map(d => {
              const count   = allActions.filter(a => a.createdAt.slice(0, 10) === d).length;
              const isToday = d === todayStr;
              return (
                <button key={d} type="button" aria-pressed={activityDate === d} onClick={() => setActivityDate(d)}
                  className={cn("shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition", activityDate === d ? "bg-brand-700 text-white" : isToday ? "font-semibold text-brand-700 dark:text-brand-300" : "text-muted hover:text-primary")}>
                  {new Date(d + "T12:00").toLocaleDateString("en-GB", { weekday: "short", month: "short", day: "numeric" })}
                  {" "}<span className={cn("ml-0.5 rounded-full px-1.5 py-0.5 text-[10px]", activityDate === d ? "bg-white/20" : "bg-surface-raised")}>{count}</span>
                </button>
              );
            })}
          </div>
          {activityDate ? (
            <>
              <div className="mb-3 flex gap-3">
                {([ ["No Answer", actNoAnswer.length], ["Follow up", actFollowUp.length], ["Follow up to meeting", actMeeting.length] ] as [string, number][]).map(([label, count]) => (
                  <button key={label} onClick={() => setActivityActionTab(label as typeof activityActionTab)}
                    className={cn("border-b-2 pb-1.5 text-xs font-medium transition", activityActionTab === label ? "border-brand-700 text-brand-700 dark:text-brand-300" : "border-transparent text-muted hover:text-primary")}>
                    {label} <span className="ml-1 rounded-full bg-surface-raised px-1.5 py-0.5 text-[10px]">{count}</span>
                  </button>
                ))}
              </div>
              {(actMap[activityActionTab] || []).length === 0 ? (
                <p className="py-4 text-center text-sm text-muted">No {activityActionTab.toLowerCase()} actions on this date.</p>
              ) : (
                <div className="overflow-x-auto"><table className="w-full text-sm">
                  <thead><tr className="text-xs text-muted">
                    <th className="pb-2 text-left font-medium">Lead Name</th>
                    <th className="pb-2 text-left font-medium">Mobile</th>
                    <th className="pb-2 text-left font-medium">Stage Date</th>
                    <th className="pb-2 text-left font-medium">Last Comment</th>
                    <th className="pb-2" />
                  </tr></thead>
                  <tbody>
                    {(actMap[activityActionTab] || []).slice(0, 15).map(a => {
                      const lead = leads.find(l => l.id === a.leadId);
                      return (
                        <tr key={a.id} className="border-t border-border">
                          <td className="py-2 font-medium text-warning-700 dark:text-warning-500">{lead?.clientName || "Unknown"}</td>
                          <td className="py-2 text-muted">{(lead?.clientNumber || "").replace(/(\d{4})(\d+)/, "$1****")}</td>
                          <td className="py-2 text-muted">{fmtDateGB(a.stageDate)}</td>
                          <td className="py-2 text-muted max-w-[200px] truncate">{a.actionType} {a.comment.slice(0, 30)}…</td>
                          <td className="py-2">{lead && <button onClick={() => onOpenDetail(lead)} className="rounded-lg border border-brand-700 px-2.5 py-0.5 text-xs font-medium text-brand-700 hover:bg-brand-700 hover:text-white transition dark:border-brand-400 dark:text-brand-300 dark:hover:bg-brand-400 dark:hover:text-brand-950">Preview</button>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table></div>
              )}
            </>
          ) : (
            stats.fresh === 0 ? (
              <p className="py-6 text-center text-sm text-muted">No fresh leads.</p>
            ) : (
              <div className="overflow-x-auto"><table className="w-full text-sm">
                <thead><tr className="text-xs text-muted">
                  <th className="pb-2 text-left font-medium">Lead Name</th>
                  <th className="pb-2 text-left font-medium">Mobile</th>
                  <th className="pb-2 text-left font-medium">Interest</th>
                  <th className="pb-2 text-left font-medium">Source</th>
                  <th className="pb-2 text-left font-medium">Date Added</th>
                  <th className="pb-2" />
                </tr></thead>
                <tbody>
                  {repFilteredLeads.filter(l => l.status === "Fresh").slice(0, 20).map(l => (
                    <tr key={l.id} className="border-t border-border">
                      <td className="py-2 font-semibold text-primary">{l.clientName || "Unknown"}</td>
                      <td className="py-2 text-muted">{l.clientNumber.replace(/(\d{4})(\d+)/, "$1****")}</td>
                      <td className="py-2 text-muted">{l.interestType}</td>
                      <td className="py-2"><span className="rounded-full bg-surface-raised px-2 py-0.5 text-[10px] text-secondary">{l.source || "—"}</span></td>
                      <td className="py-2 text-muted">{fmtDateGB(l.leadDate)}</td>
                      <td className="py-2"><button onClick={() => onOpenDetail(l)} className="rounded-lg border border-brand-700 px-2.5 py-0.5 text-xs font-medium text-brand-700 hover:bg-brand-700 hover:text-white transition dark:border-brand-400 dark:text-brand-300 dark:hover:bg-brand-400 dark:hover:text-brand-950">Contact</button></td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )
          )}
        </div>

        {/* The Best */}
        <div className="rounded-2xl border border-border bg-surface-card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-primary">The Best</h3>
            <select aria-label="Best performers period" value={bestPeriod} onChange={e => setBestPeriod(e.target.value as typeof bestPeriod)} className="rounded-lg border border-border bg-surface-card px-2 py-1 text-xs text-secondary focus:outline-none">
              <option value="All">All</option><option value="Today">Today</option>
              <option value="Weekly">Weekly</option><option value="Monthly">Monthly</option>
            </select>
          </div>
          {leaderboard.length === 0 ? <p className="py-6 text-center text-sm text-muted">No actions logged yet.</p> : (
            <div className="flex flex-col gap-2">
              {leaderboard.map((entry, i) => (
                <div key={i} className={cn("flex items-center gap-3 rounded-lg px-3 py-2", i === 0 && "bg-warning-50 dark:bg-amber-500/10")}>
                  <span className={cn("w-5 text-center text-sm font-bold", i === 0 ? "text-warning-700 dark:text-warning-500" : "text-muted")}>{i + 1}</span>
                  <div className={cn("flex h-8 w-8 items-center justify-center rounded-full text-[10px] font-bold text-white", avatarColor(entry.name))}>{nameInitials(entry.name)}</div>
                  <span className="flex-1 text-sm font-medium text-primary"><bdi>{entry.name}</bdi></span>
                  {i === 0 && <Star className="h-4 w-4 fill-warning-500 text-warning-500" />}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Delay List + Last Comments */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-2xl border border-border bg-surface-card p-5">
          <h3 className="mb-3 text-sm font-semibold text-primary">Delay List</h3>
          <div className="mb-3 flex gap-3 overflow-x-auto border-b border-border [scrollbar-width:none]">
            {([ ["Follow up", delayFollowUp.length], ["Follow up to meeting", delayMeeting.length], ["No Answer", delayNoAnswer.length], ["No Answer At All", delayNoAnswerAtAll.length] ] as [string, number][]).map(([label, count]) => (
              <button key={label} onClick={() => setDelayTab(label as typeof delayTab)}
                className={cn("shrink-0 whitespace-nowrap border-b-2 pb-2 text-xs font-medium transition", delayTab === label ? "border-brand-700 text-brand-700 dark:text-brand-300" : "border-transparent text-muted hover:text-primary")}>
                {label} <span className="ml-1 rounded-full bg-surface-raised px-1.5 py-0.5 text-[10px]">{count}</span>
              </button>
            ))}
            <span className="ml-auto self-center text-xs text-muted">total {overdue.length}</span>
          </div>
          {(delayMap[delayTab] || []).length === 0 ? (
            <p className="py-6 text-center text-sm text-muted">No overdue leads in this category.</p>
          ) : (
            <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead><tr className="text-xs text-muted">
                <th className="pb-2 text-left font-medium">Lead Name</th>
                <th className="pb-2 text-left font-medium">Mobile</th>
                <th className="pb-2 text-left font-medium">Stage Date</th>
                <th className="pb-2 text-left font-medium">Last Comment</th>
                <th className="pb-2" />
              </tr></thead>
              <tbody>
                {(delayMap[delayTab] || []).slice(0, 15).map(l => {
                  const lastAct = allActions.filter(a => a.leadId === l.id).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
                  return (
                    <tr key={l.id} className="border-t border-border">
                      <td className="py-2 font-medium text-warning-700 dark:text-warning-500">{l.clientName || "Unknown"}</td>
                      <td className="py-2 text-muted">{l.clientNumber.replace(/(\d{4})(\d+)/, "$1****")}</td>
                      <td className="py-2 text-muted">{fmtDateGB(l.nextActionDate || "")}</td>
                      <td className="py-2 text-muted max-w-[200px] truncate">{lastAct ? `${lastAct.actionType} ${lastAct.comment.slice(0, 30)}…` : "—"}</td>
                      <td className="py-2"><button onClick={() => onOpenDetail(l)} className="rounded-lg border border-brand-700 px-2.5 py-0.5 text-xs font-medium text-brand-700 hover:bg-brand-700 hover:text-white transition dark:border-brand-400 dark:text-brand-300 dark:hover:bg-brand-400 dark:hover:text-brand-950">Preview</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div>
          )}
        </div>

        {/* Last Comments */}
        <div className="rounded-2xl border border-border bg-surface-card p-5">
          <h3 className="mb-4 text-sm font-semibold text-primary">Last Comments</h3>
          {lastComments.length === 0 ? <p className="py-6 text-center text-sm text-muted">No comments yet.</p> : (
            <div className="flex flex-col gap-4 max-h-[400px] overflow-y-auto pr-1">
              {lastComments.map(a => {
                const lead = leads.find(l => l.id === a.leadId);
                return (
                  <button key={a.id} onClick={() => lead && onOpenDetail(lead)} disabled={!lead}
                    className="w-full border-b border-border pb-3 text-left transition last:border-0 enabled:cursor-pointer enabled:hover:bg-surface-raised/60 enabled:rounded-lg enabled:-mx-1 enabled:px-1">
                    <div className="flex items-start gap-3">
                      <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white", avatarColor(a.createdByName))}>{nameInitials(a.createdByName)}</div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-primary">{a.createdByName}</p>
                        <p className="text-xs font-medium text-brand-700 dark:text-brand-300">{lead?.clientName || "Unknown"}</p>
                        <p className="mt-0.5 text-xs text-secondary">
                          <span className={cn("font-medium", a.answered ? "text-success-700 dark:text-success-500" : "text-danger-700 dark:text-rose-300")}>{a.answered ? "Answered" : "No Answer"}</span>
                          {" "}{a.comment.slice(0, 60)}{a.comment.length > 60 ? "…" : ""}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {lead?.project && <span className="rounded-full bg-info-50 px-2 py-0.5 text-[10px] font-medium text-info-700 dark:bg-blue-950 dark:text-blue-300">{lead.project}</span>}
                          <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", ACTION_COLORS[a.actionType as LeadActionType])}>{a.actionType}</span>
                        </div>
                        <p className="mt-1 text-[10px] text-muted">{fmtDateTime(a.createdAt)}</p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
