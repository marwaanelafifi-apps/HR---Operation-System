"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight, Check, ChevronDown, Clock, Download, Eye, FileUp,
  Megaphone, Pencil, Phone, Plus, Search, Star, Trash2, UserPlus, Users, X,
} from "lucide-react";
import { WAIcon } from "@/components/ui/wa-icon";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

import {
  Lead, LeadTeam, LeadStatus, LeadActionType, LeadAction,
  LeadsIdentity,
  LEAD_STATUSES, STATUS_COLORS, ACTION_COLORS, CSV_HEADERS,
  loadLeads, updateLead, deleteLead,
  getVisibleLeads, leadStats,
  loadAllLeadNotes, saveLeadsIdentity,
} from "@/lib/leads-store";
import { hasPermission } from "@/lib/permissions-store";
import { useIdentity } from "@/components/identity-context";
import { addDaysISO, fmtDateGB, nameInitials, todayISO, toWhatsAppNumber } from "@/lib/format";
import { canExportLeads, isLeadsReadOnly } from "@/lib/access";
import { downloadCsv, toCsv } from "@/lib/csv";
import { loadEmployees } from "@/lib/employees-store";
import { getActiveAsk, onLeadAsksChanged, type LeadAsk as LeadAskType } from "@/lib/lead-ask-store";

import { avatarColor, deriveLeadsIdentity, fmtDateTime, isLRNote, parseLRNote } from "./helpers";
import { LeadDetail, StatTile } from "./lead-detail";
import { LeadForm } from "./lead-form";
import { CsvImportModal } from "./import-export";
import { BulkAssignModal } from "./assign-dialog";
import { QuickAssignModal } from "./quick-assign";
import { AskSalesDialog } from "./ask-dialog";
import { AskResponsesPanel } from "./ask-responses";

const todayStr = todayISO;

function isOverdue(l: Lead): boolean {
  return !!l.nextActionDate && new Date(l.nextActionDate) < new Date();
}

function nextActionLabel(d: string | undefined): { text: string; cls: string } | null {
  if (!d) return null;
  const diff = Math.round((new Date(d).getTime() - Date.now()) / 86400000);
  if (diff < -1)  return { text: `${Math.abs(diff)}d overdue`, cls: "text-rose-500 dark:text-rose-400" };
  if (diff === -1) return { text: "Yesterday", cls: "text-rose-500 dark:text-rose-400" };
  if (diff === 0)  return { text: "Today", cls: "text-amber-500 dark:text-amber-400" };
  if (diff === 1)  return { text: "Tomorrow", cls: "text-emerald-600 dark:text-emerald-400" };
  return { text: `${new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`, cls: "text-slate-400" };
}

export function LeadsWorkspace() {
  const globalIdentity = useIdentity();
  const [employees]    = useState(() => loadEmployees());
  const [identity, setIdentity] = useState<LeadsIdentity | null>(null);
  const [leads, setLeads]       = useState<Lead[]>([]);
  const [view, setView]         = useState<"dashboard" | "list" | "detail">("list");
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [showForm, setShowForm]         = useState(false);
  const [showImport, setShowImport]     = useState(false);
  const [filterTeam, setFilterTeam]     = useState<LeadTeam | "All">("All");
  const [filterStatus, setFilterStatus] = useState<LeadStatus | "All">("All");
  const [filterRep, setFilterRep]       = useState("All");
  const [filterOverdue, setFilterOverdue] = useState(false);
  const [sortBy, setSortBy]             = useState<"createdAt" | "nextActionDate" | "starRating">("createdAt");
  const [searchQ, setSearchQ]           = useState("");
  const [delayTab, setDelayTab]         = useState<"Follow up" | "Follow up to meeting" | "No Answer" | "No Answer At All">("Follow up");
  const [deleteId, setDeleteId]         = useState<string | null>(null);
  const [editLead, setEditLead]         = useState<Lead | null>(null);
  const [selectedIds, setSelectedIds]   = useState<Set<string>>(new Set());
  const [showBulkAssign, setShowBulkAssign] = useState(false);
  const [activityDate, setActivityDate] = useState(todayStr());
  const [activityActionTab, setActivityActionTab] = useState<"No Answer" | "Follow up" | "Follow up to meeting">("No Answer");
  const [bestPeriod, setBestPeriod]     = useState<"All" | "Today" | "Weekly" | "Monthly">("Monthly");
  const [repSearch, setRepSearch]       = useState("");
  const [showRepDrop, setShowRepDrop]   = useState(false);
  const repDropRef = useRef<HTMLDivElement>(null);

  // Quick Assign — only mode is orchestrator-level; full state inside QuickAssignModal
  const [showQuickAssign, setShowQuickAssign] = useState(false);
  const [qaMode, setQaMode]                   = useState<"assign" | "reassign">("assign");

  // Lead Ask — full state inside child components
  const [showAskDialog,    setShowAskDialog]    = useState(false);
  const [showAskResponses, setShowAskResponses] = useState(false);
  const [activeAsk,        setActiveAsk]        = useState<LeadAskType | null>(null);

  // Close management dialogs when identity switches to non-manager
  useEffect(() => {
    if (!identity?.isManager && !identity?.isFullAccess) {
      setShowAskResponses(false);
      setShowAskDialog(false);
      setShowQuickAssign(false);
    }
  }, [identity?.employeeId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sync activeAsk; auto-open responses when new reply arrives (managers only)
  const prevResponseCountRef = useRef(0);
  useEffect(() => {
    const check = () => {
      const ask = getActiveAsk();
      setActiveAsk(ask);
      if (ask) {
        const count = ask.responses.length;
        const canManage = (identity?.isManager || identity?.isFullAccess) && !isLeadsReadOnly(identity?.employeeRole ?? "");
        if (count > prevResponseCountRef.current && canManage) setShowAskResponses(true);
        prevResponseCountRef.current = count;
      } else {
        prevResponseCountRef.current = 0;
      }
    };
    check();
    return onLeadAsksChanged(check);
  }, [identity]); // eslint-disable-line react-hooks/exhaustive-deps

  // Derive leads identity from global identity
  useEffect(() => {
    const derived = deriveLeadsIdentity(globalIdentity.employeeId, globalIdentity.employeeName, globalIdentity.employeeRole);
    saveLeadsIdentity(derived);
    setIdentity(derived);
    setLeads(getVisibleLeads(derived));
    setView(derived.isFullAccess || derived.isManager ? "dashboard" : "list");
  }, [globalIdentity.employeeId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Deep link: /leads?lead=<id>
  const deepLinkHandled = useRef(false);
  useEffect(() => {
    if (!identity || deepLinkHandled.current) return;
    const id = new URLSearchParams(window.location.search).get("lead");
    if (!id) return;
    deepLinkHandled.current = true;
    const mine = getVisibleLeads(identity);
    const target = mine.find(l => l.id === id);
    if (!target) return;
    const urgentForMe = (l: Lead) => identity.isSales && l.assignedToId === identity.employeeId && !!l.assignmentUrgent;
    const blocked = mine.some(l => urgentForMe(l) && !l.assignmentViewed) && !urgentForMe(target);
    if (!blocked) openDetail(target);
  }, [identity]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (repDropRef.current && !repDropRef.current.contains(e.target as Node)) setShowRepDrop(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const handler = () => {
      setView(identity?.isFullAccess || identity?.isManager ? "dashboard" : "list");
      setSelectedLead(null);
    };
    window.addEventListener("workspace:reset:/leads", handler);
    return () => window.removeEventListener("workspace:reset:/leads", handler);
  }, [identity]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const handler = () => {
      if ((identity?.isManager || identity?.isFullAccess) && !isLeadsReadOnly(identity?.employeeRole ?? "")) setShowAskResponses(true);
    };
    window.addEventListener("leads:open-responses", handler);
    return () => window.removeEventListener("leads:open-responses", handler);
  }, [identity]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (showQuickAssign) { setShowQuickAssign(false); return; }
      if (showAskResponses) { setShowAskResponses(false); return; }
      if (showAskDialog) { setShowAskDialog(false); return; }
      if (showForm) { setShowForm(false); return; }
      if (showImport) { setShowImport(false); return; }
      if (editLead) { setEditLead(null); return; }
      if (deleteId) { setDeleteId(null); return; }
      if (showBulkAssign) { setShowBulkAssign(false); return; }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [showQuickAssign, showAskResponses, showAskDialog, showForm, showImport, editLead, deleteId, showBulkAssign]);

  function refresh(id?: LeadsIdentity) {
    const me = id || identity;
    if (!me) return;
    setLeads(getVisibleLeads(me));
    if (selectedLead) {
      const updated = loadLeads().find(l => l.id === selectedLead.id);
      if (updated) setSelectedLead(updated);
    }
  }

  function openDetail(lead: Lead) {
    if (lead.assignmentUrgent && !lead.assignmentViewed && lead.assignedToId === identity?.employeeId) {
      updateLead(lead.id, { assignmentViewed: true });
      refresh();
    }
    setSelectedLead(lead);
    setView("detail");
  }

  if (!identity) return null;

  // ── derived data ──
  const visible = leads.filter(l => {
    if (!identity.isFullAccess && !hasPermission(identity.employeeRole, "manage_all_leads")) {
      if (l.assignedToId !== identity.employeeId && l.submittedById !== identity.employeeId) return false;
    }
    if (filterTeam   !== "All" && l.channel !== filterTeam) return false;
    if (filterStatus !== "All" && l.status  !== filterStatus) return false;
    if (filterRep    !== "All" && l.assignedToId !== filterRep && l.submittedById !== filterRep) return false;
    if (filterOverdue && !isOverdue(l)) return false;
    if (searchQ) {
      const haystack = [l.clientName, l.clientNumber, l.project, l.interestType, l.interestDetails, l.unitType, l.status, l.source, l.assignedToName, l.submittedByName, l.channel, l.notes].filter(Boolean).join(" ").toLowerCase();
      const words = searchQ.toLowerCase().trim().split(/\s+/);
      if (!words.every(w => haystack.includes(w))) return false;
    }
    return true;
  }).sort((a, b) => {
    const aU = !!a.assignmentUrgent, bU = !!b.assignmentUrgent;
    if (aU !== bU) return aU ? -1 : 1;
    if (sortBy === "nextActionDate") {
      const aOver = isOverdue(a), bOver = isOverdue(b);
      if (aOver !== bOver) return aOver ? -1 : 1;
      return (a.nextActionDate ?? "9999").localeCompare(b.nextActionDate ?? "9999");
    }
    if (sortBy === "starRating") return (b.starRating ?? 0) - (a.starRating ?? 0);
    return b.createdAt.localeCompare(a.createdAt);
  });

  const repFilteredLeads = filterRep === "All" ? leads : leads.filter(l => l.assignedToId === filterRep || l.submittedById === filterRep);
  const stats = leadStats(repFilteredLeads);

  const allActions: LeadAction[] = typeof window !== "undefined" ? (() => { try { return JSON.parse(localStorage.getItem("opshub_lead_actions") || "[]") as LeadAction[]; } catch { return []; } })() : [];
  const allLeadNotes = typeof window !== "undefined" ? loadAllLeadNotes() : [];
  const ratingMap = new Map<string, { stars: number; text: string }[]>();
  allLeadNotes.filter(n => isLRNote(n.comment)).forEach(n => {
    const parsed = parseLRNote(n.comment);
    ratingMap.set(n.leadId, [...(ratingMap.get(n.leadId) || []), parsed]);
  });

  const overdue        = leads.filter(l => l.nextActionDate && new Date(l.nextActionDate) <= new Date());
  const delayFollowUp  = overdue.filter(l => l.lastActionType === "Follow up");
  const delayMeeting   = overdue.filter(l => l.lastActionType === "Follow up to meeting");
  const delayNoAnswer  = overdue.filter(l => l.lastActionType === "No Answer");
  const delayNoAnswerAtAll = overdue.filter(l => l.lastActionType === "No Answer At All");
  const delayMap: Record<string, Lead[]> = { "Follow up": delayFollowUp, "Follow up to meeting": delayMeeting, "No Answer": delayNoAnswer, "No Answer At All": delayNoAnswerAtAll };

  const bestStart = (() => {
    const now = new Date();
    if (bestPeriod === "Today")   return new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    if (bestPeriod === "Weekly")  { const d = new Date(now); d.setDate(d.getDate() - 7);    return d.toISOString(); }
    if (bestPeriod === "Monthly") { const d = new Date(now); d.setMonth(d.getMonth() - 1); return d.toISOString(); }
    return "";
  })();
  const filteredActions  = bestStart ? allActions.filter(a => a.createdAt >= bestStart) : allActions;
  const actionCounts     = new Map<string, { name: string; count: number }>();
  filteredActions.forEach(a => { const prev = actionCounts.get(a.createdById); actionCounts.set(a.createdById, { name: a.createdByName, count: (prev?.count || 0) + 1 }); });
  const leaderboard = [...actionCounts.entries()].map(([, v]) => v).sort((a, b) => b.count - a.count).slice(0, 10);

  const activityDates  = Array.from({ length: 5 }, (_, i) => addDaysISO(-i));
  const actForDate     = allActions.filter(a => a.createdAt.slice(0, 10) === activityDate);
  const actNoAnswer    = actForDate.filter(a => a.actionType === "No Answer" || a.actionType === "No Answer At All");
  const actFollowUp    = actForDate.filter(a => a.actionType === "Follow up");
  const actMeeting     = actForDate.filter(a => a.actionType === "Follow up to meeting");
  const actMap: Record<string, LeadAction[]> = { "No Answer": actNoAnswer, "Follow up": actFollowUp, "Follow up to meeting": actMeeting };
  const lastComments   = [...allActions].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 20);

  const allRepOptions: [string, string][] = employees.filter(e => e.status !== "Inactive").map(e => [e.id, e.name]);
  const filteredRepOptions = repSearch.trim() ? allRepOptions.filter(([, name]) => name.toLowerCase().includes(repSearch.toLowerCase())) : allRepOptions;
  const selectedRepName = filterRep === "All" ? "All Users" : (allRepOptions.find(([id]) => id === filterRep)?.[1] ?? filterRep);

  const canSeeDashboard  = identity.isFullAccess || identity.isManager;
  const readOnly         = isLeadsReadOnly(identity.employeeRole);
  const canManageLeads   = (identity.isFullAccess || identity.isManager) && !readOnly;
  const canImport        = !readOnly && (identity.isMarketing || identity.isFullAccess || identity.isManager);
  const canAddLead       = !readOnly && (identity.isMarketing || identity.isFullAccess || identity.isManager);
  const canExport        = canExportLeads(identity.employeeRole);

  const isNewlyAssigned = (l: Lead) => identity.isSales && l.assignedToId === identity.employeeId && !!l.assignmentUrgent;
  const newlyAssignedLeads = visible.filter(isNewlyAssigned);
  const blockingLeads      = newlyAssignedLeads.filter(l => !l.assignmentViewed);

  function exportLeadsCsv() {
    const headers = [...CSV_HEADERS, "Status", "Channel", "Assigned To", "Submitted By", "Project"];
    const rows = visible.map(l => [l.clientName, l.clientNumber, l.interestType, l.interestDetails, l.budget, l.source, l.leadDate, l.notes, l.status, l.channel, l.assignedToName ?? "", l.submittedByName, l.project ?? ""]);
    downloadCsv(`leads-${todayISO()}.csv`, toCsv(headers, rows));
  }

  // ── detail view ──
  if (view === "detail" && selectedLead) {
    return (
      <div className="min-h-screen bg-brand-25 p-6 dark:bg-slate-950">
        <LeadDetail
          lead={selectedLead}
          identity={identity}
          onBack={() => { setView(canSeeDashboard ? "dashboard" : "list"); setSelectedLead(null); refresh(); }}
          onRefresh={() => refresh()}
        />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-brand-25 dark:bg-slate-950">
      {/* header */}
      {canSeeDashboard ? (
        <div className="bg-gradient-to-r from-brand-700 to-brand-800 px-6 py-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm text-white/50">Welcome back,</p>
              <h1 className="text-xl font-bold text-white">{identity.employeeName}</h1>
              <p className="mt-0.5 text-xs text-white/40">{identity.employeeRole} · Leads CRM</p>
            </div>
            {canManageLeads && (
              <div className="flex items-end gap-3">
                <div className="flex flex-col gap-0.5">
                  <label className="text-[10px] text-white/50">Assign</label>
                  <button onClick={() => { setQaMode("assign"); setShowQuickAssign(true); }}
                    className="flex items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-sm text-white backdrop-blur focus:outline-none hover:bg-white/20 transition">
                    <UserPlus className="h-3.5 w-3.5 shrink-0 text-white/60" />
                    {(() => { const n = leads.filter(l => !l.assignedToId).length; return n > 0 ? <span className="flex items-center gap-1.5">Assign <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-white leading-none">{n}</span></span> : "Assign"; })()}
                  </button>
                </div>
                <div className="flex flex-col gap-0.5">
                  <label className="text-[10px] text-white/50">Reassign</label>
                  <button onClick={() => { setQaMode("reassign"); setShowQuickAssign(true); }}
                    className="flex items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-sm text-white backdrop-blur focus:outline-none hover:bg-white/20 transition">
                    <ArrowLeftRight className="h-3.5 w-3.5 shrink-0 text-white/60" />
                    {(() => { const n = leads.filter(l => !!l.assignedToId).length; return n > 0 ? <span className="flex items-center gap-1.5">Reassign <span className="rounded-full bg-sky-400 px-1.5 py-0.5 text-[10px] font-bold text-white leading-none">{n}</span></span> : "Reassign"; })()}
                  </button>
                </div>
                <div className="flex flex-col gap-0.5">
                  <label className="text-[10px] text-white/50">Lead Ask</label>
                  <button onClick={() => activeAsk ? setShowAskResponses(true) : setShowAskDialog(true)}
                    className="flex items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-sm text-white backdrop-blur focus:outline-none hover:bg-white/20 transition">
                    <Megaphone className="h-3.5 w-3.5 shrink-0 text-white/60" />
                    {activeAsk ? <span className="flex items-center gap-1.5">Responses <span className="rounded-full bg-emerald-400 px-1.5 py-0.5 text-[10px] font-bold text-white leading-none">{activeAsk.responses.length}</span></span> : "Ask Sales"}
                  </button>
                </div>
                <div ref={repDropRef} className="relative">
                  <label className="mb-0.5 block text-[10px] text-white/50">Sales Rep</label>
                  <button onClick={() => { setShowRepDrop(v => !v); setRepSearch(""); }}
                    className="flex items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-sm text-white backdrop-blur focus:outline-none min-w-[160px]">
                    <Users className="h-3.5 w-3.5 shrink-0 text-white/60" />
                    <span className="flex-1 text-left truncate">{selectedRepName}</span>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-white/60" />
                  </button>
                  {showRepDrop && (
                    <div className="absolute right-0 top-full z-50 mt-1 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
                      <div className="border-b border-slate-100 p-2 dark:border-slate-700">
                        <div className="flex items-center gap-2 rounded-lg bg-slate-50 px-2 py-1.5 dark:bg-slate-800">
                          <Search className="h-3.5 w-3.5 text-slate-400" />
                          <input autoFocus value={repSearch} onChange={e => setRepSearch(e.target.value)}
                            placeholder="Search rep…" className="w-full bg-transparent text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none dark:text-slate-200" />
                        </div>
                      </div>
                      <div className="max-h-56 overflow-y-auto py-1">
                        {!repSearch && (
                          <button onClick={() => { setFilterRep("All"); setShowRepDrop(false); }}
                            className={cn("flex w-full items-center gap-2 px-3 py-2 text-sm transition hover:bg-slate-50 dark:hover:bg-slate-800", filterRep === "All" ? "font-semibold text-brand-700 dark:text-brand-300" : "text-slate-700 dark:text-slate-200")}>
                            {filterRep === "All" && <Check className="h-3.5 w-3.5" />}
                            {filterRep !== "All" && <span className="h-3.5 w-3.5" />}
                            All Users
                          </button>
                        )}
                        {filteredRepOptions.map(([id, name]) => (
                          <button key={id} onClick={() => { setFilterRep(id); setShowRepDrop(false); setRepSearch(""); }}
                            className={cn("flex w-full items-center gap-2 px-3 py-2 text-sm transition hover:bg-slate-50 dark:hover:bg-slate-800", filterRep === id ? "font-semibold text-brand-700 dark:text-brand-300" : "text-slate-700 dark:text-slate-200")}>
                            {filterRep === id ? <Check className="h-3.5 w-3.5" /> : <span className="h-3.5 w-3.5" />}
                            {name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="border-b border-brand-100 bg-white px-6 py-4 dark:border-slate-700 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-lg font-bold text-slate-800 dark:text-slate-100">
                {identity.isMarketing ? "My Leads" : identity.isSales ? "My Assigned Leads" : "Leads"}
              </h1>
              <p className="mt-0.5 text-sm text-slate-500">
                {identity.employeeName}
                {identity.isMarketing && <> · <span className="font-medium text-brand-700 dark:text-brand-300">{identity.team}</span></>}
              </p>
            </div>
            <div className="flex gap-2">
              {canImport  && <button onClick={() => setShowImport(true)} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"><FileUp className="h-4 w-4" /> Import CSV</button>}
              {canAddLead && <Button onClick={() => setShowForm(true)} className="flex items-center gap-1.5 bg-brand-700 hover:bg-brand-800 text-white"><Plus className="h-4 w-4" /> Add Lead</Button>}
            </div>
          </div>
        </div>
      )}

      <div className="p-6">
        {/* stat tiles */}
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile label={identity.isMarketing ? "My Imported" : "All Leads"} value={stats.total} sub={stats.unassigned > 0 ? `${stats.unassigned} unassigned` : "All caught up"} accent="sky" />
          <StatTile label="Fresh"     value={stats.fresh}     sub={stats.total ? `${Math.round(stats.fresh / stats.total * 100)}% of total` : "No leads yet"} accent="amber" />
          <StatTile label="Contacted" value={stats.contacted} sub={stats.overdue > 0 ? `${stats.overdue} overdue` : "On track"} accent="emerald" />
          <StatTile label={identity.isSales ? "Won" : "Qualified"} value={identity.isSales ? stats.won : stats.qualified} sub={stats.total ? `${Math.round((identity.isSales ? stats.won : stats.qualified) / stats.total * 100)}% of total` : undefined} accent="rose" />
        </div>

        {/* view toggle + actions */}
        <div className="mb-6 flex flex-wrap items-center gap-2">
          {canSeeDashboard && (
            <div className="flex gap-1 rounded-lg border border-slate-200 p-0.5 dark:border-slate-700">
              <button onClick={() => setView("dashboard")} className={cn("rounded-md px-3 py-1.5 text-sm font-medium transition", view === "dashboard" ? "bg-brand-700 text-white" : "text-slate-500 hover:text-slate-700")}>Dashboard</button>
              <button onClick={() => setView("list")}      className={cn("rounded-md px-3 py-1.5 text-sm font-medium transition", view === "list"      ? "bg-brand-700 text-white" : "text-slate-500 hover:text-slate-700")}>All Leads</button>
            </div>
          )}
          {canSeeDashboard && (
            <div className="ml-auto flex gap-2">
              {canExport  && <button onClick={exportLeadsCsv} disabled={visible.length === 0} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-white disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-300"><Download className="h-4 w-4" /> Export CSV</button>}
              {canImport  && <button onClick={() => setShowImport(true)} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-white dark:border-slate-700 dark:text-slate-300"><FileUp className="h-4 w-4" /> Import CSV</button>}
              {canAddLead && <Button onClick={() => setShowForm(true)} className="flex items-center gap-1.5 bg-brand-700 hover:bg-brand-800 text-white"><Plus className="h-4 w-4" /> Add Lead</Button>}
            </div>
          )}
        </div>

        {/* new assignment banner (broker) */}
        {identity.isSales && newlyAssignedLeads.length > 0 && (
          <div className="mb-4 flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3.5 dark:border-amber-700/50 dark:bg-amber-900/15">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-amber-400">
              <UserPlus className="h-4 w-4 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">{newlyAssignedLeads.length} new lead{newlyAssignedLeads.length !== 1 ? "s" : ""} urgently assigned to you</p>
              <p className="text-xs text-amber-600 dark:text-amber-400">By {[...new Set(newlyAssignedLeads.map(l => l.assignedByName).filter(Boolean))].join(", ") || "manager"} — highlighted below. Record an action to dismiss.</p>
            </div>
          </div>
        )}

        {view === "dashboard" ? (
          <div className="flex flex-col gap-6">
            {/* Activity + The Best */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="lg:col-span-2 rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
                <h3 className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-100">Activity</h3>
                <div className="mb-3 flex gap-2 overflow-x-auto border-b border-slate-100 pb-3 dark:border-slate-700 [scrollbar-width:none]">
                  <button onClick={() => setActivityDate("")} className={cn("shrink-0 rounded-full px-3 py-1 text-xs font-medium transition", activityDate === "" ? "bg-brand-700 text-white" : "text-slate-400 hover:text-slate-600")}>
                    Fresh Leads <span className="ml-1 opacity-70">{stats.fresh}</span>
                  </button>
                  {activityDates.map(d => {
                    const count   = allActions.filter(a => a.createdAt.slice(0, 10) === d).length;
                    const isToday = d === todayStr();
                    return (
                      <button key={d} onClick={() => setActivityDate(d)}
                        className={cn("shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition", activityDate === d ? "bg-brand-700 text-white" : isToday ? "font-semibold text-brand-700" : "text-slate-400 hover:text-slate-600")}>
                        {new Date(d + "T12:00").toLocaleDateString("en-GB", { weekday: "short", month: "short", day: "numeric" })}
                        {" "}<span className={cn("ml-0.5 rounded-full px-1.5 py-0.5 text-[10px]", activityDate === d ? "bg-white/20" : "bg-slate-100 dark:bg-slate-700")}>{count}</span>
                      </button>
                    );
                  })}
                </div>
                {activityDate ? (
                  <>
                    <div className="mb-3 flex gap-3">
                      {([ ["No Answer", actNoAnswer.length], ["Follow up", actFollowUp.length], ["Follow up to meeting", actMeeting.length] ] as [string, number][]).map(([label, count]) => (
                        <button key={label} onClick={() => setActivityActionTab(label as typeof activityActionTab)}
                          className={cn("border-b-2 pb-1.5 text-xs font-medium transition", activityActionTab === label ? "border-brand-700 text-brand-700" : "border-transparent text-slate-400 hover:text-slate-600")}>
                          {label} <span className="ml-1 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] dark:bg-slate-700">{count}</span>
                        </button>
                      ))}
                    </div>
                    {(actMap[activityActionTab] || []).length === 0 ? (
                      <p className="py-4 text-center text-sm text-slate-400">No {activityActionTab.toLowerCase()} actions on this date.</p>
                    ) : (
                      <table className="w-full text-sm">
                        <thead><tr className="text-xs text-slate-500">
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
                              <tr key={a.id} className="border-t border-slate-50 dark:border-slate-700/50">
                                <td className="py-2 font-medium text-amber-700 dark:text-amber-400">{lead?.clientName || "Unknown"}</td>
                                <td className="py-2 text-slate-500">{(lead?.clientNumber || "").replace(/(\d{4})(\d+)/, "$1****")}</td>
                                <td className="py-2 text-slate-500">{fmtDateGB(a.stageDate)}</td>
                                <td className="py-2 text-slate-500 max-w-[200px] truncate">{a.actionType} {a.comment.slice(0, 30)}…</td>
                                <td className="py-2">{lead && <button onClick={() => openDetail(lead)} className="rounded-lg border border-brand-700 px-2.5 py-0.5 text-xs font-medium text-brand-700 hover:bg-brand-700 hover:text-white transition">Preview</button>}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </>
                ) : (
                  stats.fresh === 0 ? (
                    <p className="py-6 text-center text-sm text-slate-400">No fresh leads.</p>
                  ) : (
                    <table className="w-full text-sm">
                      <thead><tr className="text-xs text-slate-500">
                        <th className="pb-2 text-left font-medium">Lead Name</th>
                        <th className="pb-2 text-left font-medium">Mobile</th>
                        <th className="pb-2 text-left font-medium">Interest</th>
                        <th className="pb-2 text-left font-medium">Source</th>
                        <th className="pb-2 text-left font-medium">Date Added</th>
                        <th className="pb-2" />
                      </tr></thead>
                      <tbody>
                        {repFilteredLeads.filter(l => l.status === "Fresh").slice(0, 20).map(l => (
                          <tr key={l.id} className="border-t border-slate-50 dark:border-slate-700/50">
                            <td className="py-2 font-semibold text-slate-800 dark:text-slate-100">{l.clientName || "Unknown"}</td>
                            <td className="py-2 text-slate-500">{l.clientNumber.replace(/(\d{4})(\d+)/, "$1****")}</td>
                            <td className="py-2 text-slate-500">{l.interestType}</td>
                            <td className="py-2"><span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] text-slate-600 dark:bg-slate-700 dark:text-slate-300">{l.source || "—"}</span></td>
                            <td className="py-2 text-slate-400">{fmtDateGB(l.leadDate)}</td>
                            <td className="py-2"><button onClick={() => openDetail(l)} className="rounded-lg border border-brand-700 px-2.5 py-0.5 text-xs font-medium text-brand-700 hover:bg-brand-700 hover:text-white transition">Contact</button></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )
                )}
              </div>

              {/* The Best */}
              <div className="rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">The Best</h3>
                  <select value={bestPeriod} onChange={e => setBestPeriod(e.target.value as typeof bestPeriod)} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    <option value="All">All</option>
                    <option value="Today">Today</option>
                    <option value="Weekly">Weekly</option>
                    <option value="Monthly">Monthly</option>
                  </select>
                </div>
                {leaderboard.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">No actions logged yet.</p> : (
                  <div className="flex flex-col gap-2">
                    {leaderboard.map((entry, i) => (
                      <div key={i} className={cn("flex items-center gap-3 rounded-lg px-3 py-2", i === 0 && "bg-amber-50 dark:bg-amber-900/20")}>
                        <span className={cn("w-5 text-center text-sm font-bold", i === 0 ? "text-amber-600" : "text-slate-400")}>{i + 1}</span>
                        <div className={cn("flex h-8 w-8 items-center justify-center rounded-full text-[10px] font-bold text-white", avatarColor(entry.name))}>{nameInitials(entry.name)}</div>
                        <span className="flex-1 text-sm font-medium text-slate-700 dark:text-slate-200">{entry.name}</span>
                        {i === 0 && <Star className="h-4 w-4 fill-amber-400 text-amber-400" />}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Delay List + Last Comments */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="lg:col-span-2 rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
                <h3 className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-100">Delay List</h3>
                <div className="mb-3 flex gap-3 overflow-x-auto border-b border-slate-100 dark:border-slate-700 [scrollbar-width:none]">
                  {([ ["Follow up", delayFollowUp.length], ["Follow up to meeting", delayMeeting.length], ["No Answer", delayNoAnswer.length], ["No Answer At All", delayNoAnswerAtAll.length] ] as [string, number][]).map(([label, count]) => (
                    <button key={label} onClick={() => setDelayTab(label as typeof delayTab)}
                      className={cn("shrink-0 whitespace-nowrap border-b-2 pb-2 text-xs font-medium transition", delayTab === label ? "border-brand-700 text-brand-700" : "border-transparent text-slate-400 hover:text-slate-600")}>
                      {label} <span className="ml-1 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] dark:bg-slate-700">{count}</span>
                    </button>
                  ))}
                  <span className="ml-auto self-center text-xs text-slate-400">total {overdue.length}</span>
                </div>
                {(delayMap[delayTab] || []).length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-400">No overdue leads in this category.</p>
                ) : (
                  <table className="w-full text-sm">
                    <thead><tr className="text-xs text-slate-500">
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
                          <tr key={l.id} className="border-t border-slate-50 dark:border-slate-700/50">
                            <td className="py-2 font-medium text-amber-700 dark:text-amber-400">{l.clientName || "Unknown"}</td>
                            <td className="py-2 text-slate-500">{l.clientNumber.replace(/(\d{4})(\d+)/, "$1****")}</td>
                            <td className="py-2 text-slate-500">{fmtDateGB(l.nextActionDate || "")}</td>
                            <td className="py-2 text-slate-500 max-w-[200px] truncate">{lastAct ? `${lastAct.actionType} ${lastAct.comment.slice(0, 30)}…` : "—"}</td>
                            <td className="py-2"><button onClick={() => openDetail(l)} className="rounded-lg border border-brand-700 px-2.5 py-0.5 text-xs font-medium text-brand-700 hover:bg-brand-700 hover:text-white transition">Preview</button></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Last Comments */}
              <div className="rounded-2xl border border-brand-100 bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
                <h3 className="mb-4 text-sm font-semibold text-slate-800 dark:text-slate-100">Last Comments</h3>
                {lastComments.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">No comments yet.</p> : (
                  <div className="flex flex-col gap-4 max-h-[400px] overflow-y-auto pr-1">
                    {lastComments.map(a => {
                      const lead = leads.find(l => l.id === a.leadId);
                      return (
                        <button key={a.id} onClick={() => lead && openDetail(lead)} disabled={!lead}
                          className="w-full border-b border-slate-50 pb-3 text-left transition last:border-0 enabled:cursor-pointer enabled:hover:bg-slate-50/60 enabled:rounded-lg enabled:-mx-1 enabled:px-1 dark:border-slate-700/50 dark:enabled:hover:bg-slate-800/40">
                          <div className="flex items-start gap-3">
                            <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white", avatarColor(a.createdByName))}>{nameInitials(a.createdByName)}</div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{a.createdByName}</p>
                              <p className="text-xs font-medium text-brand-700 dark:text-brand-300">{lead?.clientName || "Unknown"}</p>
                              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                                <span className={cn("font-medium", a.answered ? "text-emerald-500" : "text-rose-500")}>{a.answered ? "Answered" : "No Answer"}</span>
                                {" "}{a.comment.slice(0, 60)}{a.comment.length > 60 ? "…" : ""}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                {lead?.project && <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-medium text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">{lead.project}</span>}
                                <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", ACTION_COLORS[a.actionType as LeadActionType])}>{a.actionType}</span>
                                <span className={cn("text-[10px] font-medium", a.answered ? "text-emerald-500" : "text-rose-500")}>{a.answered ? "✓ Answered" : "Not Answered"} - {new Date(a.createdAt).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit", hour12: false })}</span>
                              </div>
                              <p className="mt-1 text-[10px] text-slate-400">{new Date(a.createdAt).toLocaleDateString("en-GB", { weekday: "long" })} - {fmtDateTime(a.createdAt).split(" - ")[1]}</p>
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
        ) : (
          /* ── list view ── */
          <>
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <div className="relative flex-1 max-w-xs">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input value={searchQ} onChange={e => setSearchQ(e.target.value)} placeholder="Search by name or number…"
                  className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
              </div>
              {identity.isFullAccess && (
                <select value={filterTeam} onChange={e => setFilterTeam(e.target.value as typeof filterTeam)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  <option value="All">All teams</option>
                  <option value="Marketing Organic">Marketing Organic</option>
                  <option value="Marketing Campaigns">Marketing Campaigns</option>
                </select>
              )}
              <select value={filterStatus} onChange={e => setFilterStatus(e.target.value as typeof filterStatus)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <option value="All">All statuses</option>
                {LEAD_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              {stats.overdue > 0 && (
                <button onClick={() => setFilterOverdue(v => !v)}
                  className={cn("flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition",
                    filterOverdue ? "border-rose-400 bg-rose-50 text-rose-700 dark:border-rose-700 dark:bg-rose-950/40 dark:text-rose-300" : "border-slate-200 bg-white text-slate-500 hover:border-rose-300 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400")}>
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-500" /> Overdue {stats.overdue}
                </button>
              )}
              <select value={sortBy} onChange={e => setSortBy(e.target.value as typeof sortBy)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <option value="createdAt">Sort: Newest</option>
                <option value="nextActionDate">Sort: Overdue first</option>
                <option value="starRating">Sort: Star rating</option>
              </select>
              <span className="ml-auto text-sm text-slate-400">{visible.length} lead{visible.length !== 1 && "s"}</span>
            </div>

            {visible.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-12 text-center dark:border-slate-700 dark:bg-slate-900">
                <Users className="mx-auto mb-3 h-10 w-10 text-slate-300" />
                <p className="text-slate-400">No leads found.</p>
              </div>
            ) : (
              <div className="rounded-2xl border border-brand-100 bg-white dark:border-slate-700 dark:bg-slate-900 overflow-hidden">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50">
                      {canManageLeads && (
                        <th className="pl-4 pr-1 py-3" onClick={e => e.stopPropagation()}>
                          <input type="checkbox"
                            checked={visible.length > 0 && visible.every(l => selectedIds.has(l.id))}
                            onChange={e => { if (e.target.checked) setSelectedIds(new Set(visible.map(l => l.id))); else setSelectedIds(new Set()); }}
                            className="h-4 w-4 rounded border-slate-300 accent-brand-700 cursor-pointer" />
                        </th>
                      )}
                      <th className="px-3 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">Client</th>
                      <th className="px-2 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">Interest</th>
                      <th className="px-2 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">Status</th>
                      <th className="px-2 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">Assigned</th>
                      <th className="px-2 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">Activity</th>
                      <th className="px-2 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">Source</th>
                      <th className="px-2 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">Rating</th>
                      {hasPermission(identity.employeeRole, "manage_all_leads") && !readOnly && (
                        <th className="px-2 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wide">Actions</th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((lead, i) => {
                      const over        = isOverdue(lead);
                      const isSelected  = selectedIds.has(lead.id);
                      const isNew       = isNewlyAssigned(lead);
                      const isLocked    = blockingLeads.length > 0 && !isNew && identity.isSales;
                      return (
                        <tr key={lead.id}
                          onClick={isLocked ? undefined : () => openDetail(lead)}
                          title={isLocked ? "Open your urgently assigned lead first" : undefined}
                          className={cn("group border-b transition-colors",
                            isLocked ? "cursor-not-allowed opacity-40 select-none" : "cursor-pointer",
                            isSelected ? "bg-brand-25 dark:bg-brand-900/30"
                            : isNew    ? "border-amber-200 bg-amber-50/60 hover:bg-amber-50 dark:border-amber-700/30 dark:bg-amber-900/10 dark:hover:bg-amber-900/20"
                            : over && !isLocked ? "border-rose-100 bg-rose-50/30 hover:bg-rose-50/60 dark:border-rose-900/20 dark:bg-rose-900/5 dark:hover:bg-rose-900/10"
                            : !isLocked ? "border-slate-50 dark:border-slate-700/50 hover:bg-slate-50 dark:hover:bg-slate-800/30"
                            : "border-slate-50 dark:border-slate-700/50",
                            i === visible.length - 1 && "border-0")}>
                          {canManageLeads && (
                            <td className="pl-4 pr-1 py-3" onClick={e => e.stopPropagation()}>
                              <input type="checkbox" checked={isSelected}
                                onChange={e => { const next = new Set(selectedIds); if (e.target.checked) next.add(lead.id); else next.delete(lead.id); setSelectedIds(next); }}
                                className="h-4 w-4 rounded border-slate-300 accent-brand-700 cursor-pointer" />
                            </td>
                          )}
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-1.5">
                              <p className="font-semibold text-slate-800 dark:text-slate-100">{lead.clientName || "Unknown"}</p>
                              {isNew && <span className="shrink-0 rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white leading-none">New</span>}
                            </div>
                            {lead.clientNumber && (
                              <div className="mt-0.5 flex items-center gap-1" onClick={e => e.stopPropagation()}>
                                <span className="text-xs text-slate-400">{lead.clientNumber}</span>
                                <a href={`tel:${lead.clientNumber}`} aria-label="Call" className="grid h-5 w-5 place-items-center rounded-full bg-brand-50 text-brand-700 transition hover:bg-brand-100 dark:bg-brand-800 dark:text-brand-300"><Phone className="h-2.5 w-2.5" /></a>
                                <a href={`https://wa.me/${toWhatsAppNumber(lead.clientNumber) ?? ""}`} target="_blank" rel="noreferrer" aria-label="Open WhatsApp chat" className="grid h-5 w-5 place-items-center rounded-full bg-emerald-50 text-emerald-600 transition hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-400"><WAIcon /></a>
                              </div>
                            )}
                            {(() => { const nxt = nextActionLabel(lead.nextActionDate); return nxt ? <p className={cn("mt-0.5 flex items-center gap-1 text-[11px] font-medium", nxt.cls)}><Clock className="h-2.5 w-2.5" /> {nxt.text}</p> : null; })()}
                          </td>
                          <td className="px-2 py-3 text-xs">
                            <p className="font-medium text-slate-700 dark:text-slate-200">{lead.interestType || "—"}</p>
                            {lead.unitType && <p className="text-slate-500 dark:text-slate-400">{lead.unitType}</p>}
                            {lead.project  && <p className="text-[10px] text-slate-400">{lead.project}</p>}
                          </td>
                          <td className="px-2 py-3">
                            <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", STATUS_COLORS[lead.status])}>{lead.status}</span>
                          </td>
                          <td className="px-2 py-3 text-xs text-slate-600 dark:text-slate-300">{lead.assignedToName || <span className="text-slate-300 dark:text-slate-600">—</span>}</td>
                          <td className="px-2 py-3 text-xs">
                            {lead.lastActionType ? <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium whitespace-nowrap", ACTION_COLORS[lead.lastActionType])}>{lead.lastActionType}</span> : <span className="text-slate-300 dark:text-slate-600">No action</span>}
                            <p className="mt-1 text-[10px] text-slate-400">{fmtDateGB(lead.createdAt?.slice(0, 10) || lead.leadDate)}</p>
                          </td>
                          <td className="px-2 py-3 text-xs">
                            <p className="text-slate-700 dark:text-slate-200">{lead.channel || "—"}</p>
                            <p className="text-[10px] text-slate-400">{lead.marketingTeamMember || lead.submittedByName || ""}</p>
                          </td>
                          {(() => {
                            const ratings  = ratingMap.get(lead.id) || [];
                            const avgStars = ratings.length > 0 ? Math.round(ratings.reduce((s, r) => s + r.stars, 0) / ratings.length) : (lead.starRating || 0);
                            const latestNote = ratings[0];
                            return (
                              <td className="px-2 py-3">
                                <div className="flex items-center gap-0.5">{[1,2,3,4,5].map(s => <span key={s} className={cn("text-xs leading-none", s <= avgStars ? "text-amber-400" : "text-slate-200 dark:text-slate-700")}>★</span>)}{ratings.length > 1 && <span className="ml-1 text-[10px] text-slate-400">({ratings.length})</span>}</div>
                                {latestNote?.text ? <p className="mt-0.5 truncate text-[11px] text-slate-400 dark:text-slate-500 max-w-[120px]" title={latestNote.text}>{latestNote.text}</p> : avgStars === 0 ? <p className="mt-0.5 text-[10px] italic text-slate-300 dark:text-slate-600">Not rated</p> : null}
                              </td>
                            );
                          })()}
                          {hasPermission(identity.employeeRole, "manage_all_leads") && !readOnly && (
                            <td className="px-2 py-3" onClick={e => e.stopPropagation()}>
                              {deleteId === lead.id ? (
                                <div className="flex items-center justify-end gap-1">
                                  <button onClick={() => { deleteLead(lead.id); refresh(); setDeleteId(null); }} className="rounded px-2 py-0.5 text-xs bg-rose-500 text-white hover:bg-rose-600">Delete</button>
                                  <button onClick={() => setDeleteId(null)} className="rounded px-2 py-0.5 text-xs text-slate-400 hover:text-slate-600">Cancel</button>
                                </div>
                              ) : (
                                <div className="flex items-center justify-end gap-0.5">
                                  <button onClick={() => openDetail(lead)} title="View details" className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-brand-700 dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-brand-300"><Eye className="h-3.5 w-3.5" /></button>
                                  <button onClick={() => setEditLead(lead)} title="Edit" className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-brand-700 dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-brand-300"><Pencil className="h-3.5 w-3.5" /></button>
                                  <button onClick={() => setDeleteId(lead.id)} title="Delete" className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-500 dark:text-slate-500 dark:hover:bg-rose-900/20"><Trash2 className="h-3.5 w-3.5" /></button>
                                </div>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}

        {/* modals */}
        {showForm       && <LeadForm identity={identity} onSave={() => { refresh(); setShowForm(false); }} onClose={() => setShowForm(false)} />}
        {editLead       && <LeadForm identity={identity} editLead={editLead} onSave={() => { refresh(); setEditLead(null); }} onClose={() => setEditLead(null)} />}
        {showImport     && <CsvImportModal identity={identity} onDone={() => refresh()} onClose={() => setShowImport(false)} />}
        {showBulkAssign && <BulkAssignModal leadIds={Array.from(selectedIds)} identity={identity} onDone={() => { refresh(); setSelectedIds(new Set()); }} onClose={() => setShowBulkAssign(false)} />}
        {showQuickAssign && <QuickAssignModal mode={qaMode} leads={leads} identity={identity} activeAsk={activeAsk} onDone={() => refresh()} onClose={() => setShowQuickAssign(false)} />}
        {showAskDialog   && <AskSalesDialog identity={identity} onSent={() => setShowAskResponses(true)} onClose={() => setShowAskDialog(false)} />}
        {showAskResponses && activeAsk && <AskResponsesPanel activeAsk={activeAsk} leads={leads} identity={identity} onDone={() => refresh()} onClose={() => setShowAskResponses(false)} />}

        {/* bulk action bar */}
        {selectedIds.size > 0 && canManageLeads && (
          <div className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-2xl border border-brand-100 bg-white px-5 py-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{selectedIds.size} selected</span>
            <Button variant="outline" size="sm" onClick={() => setSelectedIds(new Set())}>Clear</Button>
            <Button size="sm" onClick={() => setShowBulkAssign(true)} className="bg-brand-700 hover:bg-brand-800 text-white">
              <UserPlus className="mr-1.5 h-3.5 w-3.5" /> Assign
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
