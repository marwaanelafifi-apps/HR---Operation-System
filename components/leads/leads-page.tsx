"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight, Check, ChevronDown, ChevronUp, ChevronLeft,
  Clock, Download, Eye, FileUp,
  Megaphone, Pencil, Phone, Plus, Search, Star, Trash2, UserPlus, Users, X,
} from "lucide-react";
import { WAIcon } from "@/components/ui/wa-icon";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { StatTile } from "@/components/ui/stat-tile";
import { StatusPill } from "@/components/ui/status-pill";
import {
  Table, TableHeader, TableBody, TableRow, TableHead, TableCell,
} from "@/components/ui/table";
import { Toolbar, ToolbarSearch, ToolbarFilter } from "@/components/ui/toolbar";

import {
  Lead, LeadTeam, LeadStatus, LeadActionType, LeadAction,
  LeadsIdentity,
  LEAD_STATUSES, ACTION_COLORS, CSV_HEADERS,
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
import { LeadDetail } from "./lead-detail";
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
  if (diff < -1)  return { text: `${Math.abs(diff)}d overdue`, cls: "text-danger-500 dark:text-danger-400" };
  if (diff === -1) return { text: "Yesterday",  cls: "text-danger-500 dark:text-danger-400" };
  if (diff === 0)  return { text: "Today",      cls: "text-warning-700 dark:text-warning-500" };
  if (diff === 1)  return { text: "Tomorrow",   cls: "text-success-700 dark:text-success-500" };
  return { text: `${new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`, cls: "text-muted" };
}

type SortKey = "createdAt" | "nextActionDate" | "starRating";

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
  const [sortBy, setSortBy]             = useState<SortKey>("createdAt");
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

  const [showQuickAssign, setShowQuickAssign] = useState(false);
  const [qaMode, setQaMode]                   = useState<"assign" | "reassign">("assign");

  const [showAskDialog,    setShowAskDialog]    = useState(false);
  const [showAskResponses, setShowAskResponses] = useState(false);
  const [activeAsk,        setActiveAsk]        = useState<LeadAskType | null>(null);

  useEffect(() => {
    if (!identity?.isManager && !identity?.isFullAccess) {
      setShowAskResponses(false);
      setShowAskDialog(false);
      setShowQuickAssign(false);
    }
  }, [identity?.employeeId]); // eslint-disable-line react-hooks/exhaustive-deps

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

  useEffect(() => {
    const derived = deriveLeadsIdentity(globalIdentity.employeeId, globalIdentity.employeeName, globalIdentity.employeeRole);
    saveLeadsIdentity(derived);
    setIdentity(derived);
    setLeads(getVisibleLeads(derived));
    setView(derived.isFullAccess || derived.isManager ? "dashboard" : "list");
  }, [globalIdentity.employeeId]); // eslint-disable-line react-hooks/exhaustive-deps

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

  // ── page title ──
  const pageTitle = identity.isMarketing ? "My Leads" : identity.isSales ? "My Assigned Leads" : "Leads";
  const pageDesc  = identity.isMarketing ? "Leads you imported and their sales feedback."
    : identity.isSales ? "Your assigned pipeline — work each lead to progress it."
    : "Track your pipeline, manage assignments, and monitor performance.";

  // ── header actions ──
  const headerActions = (
    <>
      {canExport && (
        <Button variant="outline" size="sm" onClick={exportLeadsCsv} disabled={visible.length === 0}>
          <Download className="h-4 w-4" /> Export CSV
        </Button>
      )}
      {canImport && (
        <Button variant="outline" size="sm" onClick={() => setShowImport(true)}>
          <FileUp className="h-4 w-4" /> Import CSV
        </Button>
      )}
      {canAddLead && (
        <Button size="sm" onClick={() => setShowForm(true)} className="bg-brand-700 hover:bg-brand-800 text-white">
          <Plus className="h-4 w-4" /> Add Lead
        </Button>
      )}
    </>
  );

  // ── detail view ──
  if (view === "detail" && selectedLead) {
    return (
      <LeadDetail
        lead={selectedLead}
        identity={identity}
        onBack={() => { setView(canSeeDashboard ? "dashboard" : "list"); setSelectedLead(null); refresh(); }}
        onRefresh={() => refresh()}
      />
    );
  }

  return (
    <div className="pb-10">
      <PageHeader
        title={pageTitle}
        description={pageDesc}
        actions={headerActions}
      />

      {/* Manager action bar */}
      {canSeeDashboard && canManageLeads && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <button onClick={() => { setQaMode("assign"); setShowQuickAssign(true); }}
            className="flex items-center gap-2 rounded-lg border border-border bg-surface-card px-3 py-2 text-sm font-medium text-primary transition hover:border-brand-700 hover:text-brand-700">
            <UserPlus className="h-4 w-4 shrink-0 text-muted" />
            {(() => { const n = leads.filter(l => !l.assignedToId).length; return n > 0 ? <span className="flex items-center gap-1.5">Assign <span className="rounded-full bg-warning-500 px-1.5 py-0.5 text-[10px] font-bold text-white leading-none">{n}</span></span> : "Assign"; })()}
          </button>
          <button onClick={() => { setQaMode("reassign"); setShowQuickAssign(true); }}
            className="flex items-center gap-2 rounded-lg border border-border bg-surface-card px-3 py-2 text-sm font-medium text-primary transition hover:border-brand-700 hover:text-brand-700">
            <ArrowLeftRight className="h-4 w-4 shrink-0 text-muted" />
            {(() => { const n = leads.filter(l => !!l.assignedToId).length; return n > 0 ? <span className="flex items-center gap-1.5">Reassign <span className="rounded-full bg-info-500 px-1.5 py-0.5 text-[10px] font-bold text-white leading-none">{n}</span></span> : "Reassign"; })()}
          </button>
          <button onClick={() => activeAsk ? setShowAskResponses(true) : setShowAskDialog(true)}
            className="flex items-center gap-2 rounded-lg border border-border bg-surface-card px-3 py-2 text-sm font-medium text-primary transition hover:border-brand-700 hover:text-brand-700">
            <Megaphone className="h-4 w-4 shrink-0 text-muted" />
            {activeAsk ? <span className="flex items-center gap-1.5">Responses <span className="rounded-full bg-success-500 px-1.5 py-0.5 text-[10px] font-bold text-white leading-none">{activeAsk.responses.length}</span></span> : "Ask Sales"}
          </button>

          <div ref={repDropRef} className="relative ml-auto">
            <button onClick={() => { setShowRepDrop(v => !v); setRepSearch(""); }}
              className="flex items-center gap-2 rounded-lg border border-border bg-surface-card px-3 py-2 text-sm font-medium text-primary transition hover:border-brand-700 min-w-[160px]">
              <Users className="h-4 w-4 shrink-0 text-muted" />
              <span className="flex-1 text-left truncate">{selectedRepName}</span>
              <ChevronDown className="h-4 w-4 shrink-0 text-muted" />
            </button>
            {showRepDrop && (
              <div className="absolute right-0 top-full z-50 mt-1 w-56 overflow-hidden rounded-xl border border-border bg-surface-card shadow-lg dark:shadow-black/40">
                <div className="border-b border-border p-2">
                  <div className="flex items-center gap-2 rounded-lg bg-surface-raised px-2 py-1.5">
                    <Search className="h-3.5 w-3.5 text-muted" />
                    <input autoFocus value={repSearch} onChange={e => setRepSearch(e.target.value)}
                      placeholder="Search rep…" className="w-full bg-transparent text-xs text-primary placeholder:text-muted focus:outline-none" />
                  </div>
                </div>
                <div className="max-h-56 overflow-y-auto py-1">
                  {!repSearch && (
                    <button onClick={() => { setFilterRep("All"); setShowRepDrop(false); }}
                      className={cn("flex w-full items-center gap-2 px-3 py-2 text-sm transition hover:bg-brand-25 dark:hover:bg-brand-950/30", filterRep === "All" ? "font-semibold text-brand-700 dark:text-brand-300" : "text-primary")}>
                      {filterRep === "All" && <Check className="h-3.5 w-3.5" />}
                      {filterRep !== "All" && <span className="h-3.5 w-3.5" />}
                      All Users
                    </button>
                  )}
                  {filteredRepOptions.map(([id, name]) => (
                    <button key={id} onClick={() => { setFilterRep(id); setShowRepDrop(false); setRepSearch(""); }}
                      className={cn("flex w-full items-center gap-2 px-3 py-2 text-sm transition hover:bg-brand-25 dark:hover:bg-brand-950/30", filterRep === id ? "font-semibold text-brand-700 dark:text-brand-300" : "text-primary")}>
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

      {/* Stat tiles */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile
          label={identity.isMarketing ? "My Imported" : "All Leads"}
          value={stats.total}
          sub={stats.unassigned > 0 ? `${stats.unassigned} unassigned` : "All caught up"}
          tone="info"
        />
        <StatTile
          label="Fresh"
          value={stats.fresh}
          sub={stats.total ? `${Math.round(stats.fresh / stats.total * 100)}% of total` : "No leads yet"}
          tone="warning"
        />
        <StatTile
          label="Contacted"
          value={stats.contacted}
          sub={stats.overdue > 0 ? `${stats.overdue} overdue` : "On track"}
          tone="brand"
        />
        <StatTile
          label={identity.isSales ? "Won" : "Qualified"}
          value={identity.isSales ? stats.won : stats.qualified}
          sub={stats.total ? `${Math.round((identity.isSales ? stats.won : stats.qualified) / stats.total * 100)}% of total` : undefined}
          tone="success"
        />
      </div>

      {/* View toggle + count */}
      {canSeeDashboard && (
        <div className="mb-5 flex flex-wrap items-center gap-3">
          <div className="flex gap-1 rounded-lg border border-border bg-surface-card p-0.5">
            <button onClick={() => setView("dashboard")} className={cn("rounded-md px-3 py-1.5 text-sm font-medium transition", view === "dashboard" ? "bg-brand-700 text-white" : "text-muted hover:text-primary")}>Dashboard</button>
            <button onClick={() => setView("list")}      className={cn("rounded-md px-3 py-1.5 text-sm font-medium transition", view === "list"      ? "bg-brand-700 text-white" : "text-muted hover:text-primary")}>All Leads</button>
          </div>
        </div>
      )}

      {/* New assignment banner */}
      {identity.isSales && newlyAssignedLeads.length > 0 && (
        <div className="mb-5 flex items-center gap-3 rounded-xl border border-warning-500/30 bg-warning-50 px-5 py-3.5 dark:border-warning-500/20 dark:bg-warning-500/5">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-warning-500">
            <UserPlus className="h-4 w-4 text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-warning-700 dark:text-warning-500">{newlyAssignedLeads.length} new lead{newlyAssignedLeads.length !== 1 ? "s" : ""} urgently assigned to you</p>
            <p className="text-xs text-warning-700/70 dark:text-warning-500/70">By {[...new Set(newlyAssignedLeads.map(l => l.assignedByName).filter(Boolean))].join(", ") || "manager"} — highlighted below. Record an action to dismiss.</p>
          </div>
        </div>
      )}

      {/* Dashboard view */}
      {view === "dashboard" ? (
        <div className="flex flex-col gap-6">
          {/* Activity + The Best */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2 rounded-2xl border border-border bg-surface-card p-5">
              <h3 className="mb-3 text-sm font-semibold text-primary">Activity</h3>
              <div className="mb-3 flex gap-2 overflow-x-auto border-b border-border pb-3 [scrollbar-width:none]">
                <button onClick={() => setActivityDate("")} className={cn("shrink-0 rounded-full px-3 py-1 text-xs font-medium transition", activityDate === "" ? "bg-brand-700 text-white" : "text-muted hover:text-primary")}>
                  Fresh Leads <span className="ml-1 opacity-70">{stats.fresh}</span>
                </button>
                {activityDates.map(d => {
                  const count   = allActions.filter(a => a.createdAt.slice(0, 10) === d).length;
                  const isToday = d === todayStr();
                  return (
                    <button key={d} onClick={() => setActivityDate(d)}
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
                    <table className="w-full text-sm">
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
                  <p className="py-6 text-center text-sm text-muted">No fresh leads.</p>
                ) : (
                  <table className="w-full text-sm">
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
                          <td className="py-2"><button onClick={() => openDetail(l)} className="rounded-lg border border-brand-700 px-2.5 py-0.5 text-xs font-medium text-brand-700 hover:bg-brand-700 hover:text-white transition">Contact</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )
              )}
            </div>

            {/* The Best */}
            <div className="rounded-2xl border border-border bg-surface-card p-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-primary">The Best</h3>
                <select value={bestPeriod} onChange={e => setBestPeriod(e.target.value as typeof bestPeriod)} className="rounded-lg border border-border bg-surface-card px-2 py-1 text-xs text-secondary focus:outline-none">
                  <option value="All">All</option>
                  <option value="Today">Today</option>
                  <option value="Weekly">Weekly</option>
                  <option value="Monthly">Monthly</option>
                </select>
              </div>
              {leaderboard.length === 0 ? <p className="py-6 text-center text-sm text-muted">No actions logged yet.</p> : (
                <div className="flex flex-col gap-2">
                  {leaderboard.map((entry, i) => (
                    <div key={i} className={cn("flex items-center gap-3 rounded-lg px-3 py-2", i === 0 && "bg-warning-50 dark:bg-warning-500/10")}>
                      <span className={cn("w-5 text-center text-sm font-bold", i === 0 ? "text-warning-700 dark:text-warning-500" : "text-muted")}>{i + 1}</span>
                      <div className={cn("flex h-8 w-8 items-center justify-center rounded-full text-[10px] font-bold text-white", avatarColor(entry.name))}>{nameInitials(entry.name)}</div>
                      <span className="flex-1 text-sm font-medium text-primary">{entry.name}</span>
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
                <table className="w-full text-sm">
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
                          <td className="py-2"><button onClick={() => openDetail(l)} className="rounded-lg border border-brand-700 px-2.5 py-0.5 text-xs font-medium text-brand-700 hover:bg-brand-700 hover:text-white transition">Preview</button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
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
                      <button key={a.id} onClick={() => lead && openDetail(lead)} disabled={!lead}
                        className="w-full border-b border-border pb-3 text-left transition last:border-0 enabled:cursor-pointer enabled:hover:bg-surface-raised/60 enabled:rounded-lg enabled:-mx-1 enabled:px-1">
                        <div className="flex items-start gap-3">
                          <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white", avatarColor(a.createdByName))}>{nameInitials(a.createdByName)}</div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-primary">{a.createdByName}</p>
                            <p className="text-xs font-medium text-brand-700 dark:text-brand-300">{lead?.clientName || "Unknown"}</p>
                            <p className="mt-0.5 text-xs text-secondary">
                              <span className={cn("font-medium", a.answered ? "text-success-700 dark:text-success-500" : "text-danger-500")}>{a.answered ? "Answered" : "No Answer"}</span>
                              {" "}{a.comment.slice(0, 60)}{a.comment.length > 60 ? "…" : ""}
                            </p>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              {lead?.project && <span className="rounded-full bg-info-50 px-2 py-0.5 text-[10px] font-medium text-info-700 dark:bg-info-500/10 dark:text-info-500">{lead.project}</span>}
                              <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", ACTION_COLORS[a.actionType as LeadActionType])}>{a.actionType}</span>
                            </div>
                            <p className="mt-1 text-[10px] text-muted">{new Date(a.createdAt).toLocaleDateString("en-GB", { weekday: "long" })} - {fmtDateTime(a.createdAt).split(" - ")[1]}</p>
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
        /* ── List view ── */
        <>
          {/* Toolbar */}
          <Toolbar className="mb-4">
            <ToolbarSearch
              value={searchQ}
              onChange={setSearchQ}
              placeholder="Search by name or number…"
              className="flex-1 max-w-xs"
            />
            {identity.isFullAccess && (
              <ToolbarFilter
                value={filterTeam}
                onChange={v => setFilterTeam(v as typeof filterTeam)}
                options={[
                  { value: "All", label: "All teams" },
                  { value: "Marketing Organic", label: "Marketing Organic" },
                  { value: "Marketing Campaigns", label: "Marketing Campaigns" },
                ]}
              />
            )}
            <ToolbarFilter
              value={filterStatus}
              onChange={v => setFilterStatus(v as typeof filterStatus)}
              options={[
                { value: "All", label: "All statuses" },
                ...LEAD_STATUSES.map(s => ({ value: s, label: s })),
              ]}
            />
            {stats.overdue > 0 && (
              <button onClick={() => setFilterOverdue(v => !v)}
                className={cn("flex h-9 items-center gap-1.5 rounded-md border px-3 text-sm font-medium transition",
                  filterOverdue ? "border-danger-500/60 bg-danger-50 text-danger-700 dark:bg-danger-500/10 dark:text-danger-400" : "border-border bg-surface-card text-muted hover:border-danger-500/40 hover:text-danger-500")}>
                <span className="h-1.5 w-1.5 rounded-full bg-danger-500" /> Overdue {stats.overdue}
              </button>
            )}
            <ToolbarFilter
              value={sortBy}
              onChange={v => setSortBy(v as SortKey)}
              options={[
                { value: "createdAt", label: "Sort: Newest" },
                { value: "nextActionDate", label: "Sort: Overdue first" },
                { value: "starRating", label: "Sort: Star rating" },
              ]}
            />
            <span className="ml-auto text-sm text-muted">{visible.length} lead{visible.length !== 1 && "s"}</span>
            {selectedIds.size > 0 && canManageLeads && (
              <Button size="sm" variant="outline" onClick={() => setShowBulkAssign(true)}>
                <UserPlus className="h-4 w-4" /> Assign {selectedIds.size}
              </Button>
            )}
          </Toolbar>

          {visible.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-surface-card p-12 text-center">
              <Users className="mx-auto mb-3 h-10 w-10 text-muted" />
              <p className="text-muted">No leads found.</p>
            </div>
          ) : (
            <>
              {/* Desktop table (sm+) */}
              <div className="hidden sm:block rounded-2xl border border-border bg-surface-card overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      {canManageLeads && (
                        <TableHead className="w-10 pl-4" onClick={e => e.stopPropagation()}>
                          <input type="checkbox"
                            checked={visible.length > 0 && visible.every(l => selectedIds.has(l.id))}
                            onChange={e => { if (e.target.checked) setSelectedIds(new Set(visible.map(l => l.id))); else setSelectedIds(new Set()); }}
                            className="h-4 w-4 rounded border-border accent-brand-700 cursor-pointer" />
                        </TableHead>
                      )}
                      <TableHead
                        className="cursor-pointer select-none"
                        onClick={() => setSortBy(sortBy === "createdAt" ? "nextActionDate" : "createdAt")}>
                        <span className="flex items-center gap-1">Client {sortBy === "createdAt" ? <ChevronDown className="h-3 w-3" /> : sortBy === "nextActionDate" ? <ChevronUp className="h-3 w-3" /> : null}</span>
                      </TableHead>
                      <TableHead>Interest</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Assigned</TableHead>
                      <TableHead>Activity</TableHead>
                      <TableHead>Source</TableHead>
                      <TableHead
                        className="cursor-pointer select-none"
                        onClick={() => setSortBy(sortBy === "starRating" ? "createdAt" : "starRating")}>
                        <span className="flex items-center gap-1">Rating {sortBy === "starRating" ? <ChevronDown className="h-3 w-3" /> : null}</span>
                      </TableHead>
                      {hasPermission(identity.employeeRole, "manage_all_leads") && !readOnly && (
                        <TableHead className="text-right">Actions</TableHead>
                      )}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visible.map((lead, i) => {
                      const over        = isOverdue(lead);
                      const isSelected  = selectedIds.has(lead.id);
                      const isNew       = isNewlyAssigned(lead);
                      const isLocked    = blockingLeads.length > 0 && !isNew && identity.isSales;
                      return (
                        <TableRow key={lead.id}
                          onClick={isLocked ? undefined : () => openDetail(lead)}
                          title={isLocked ? "Open your urgently assigned lead first" : undefined}
                          className={cn(
                            isLocked ? "cursor-not-allowed opacity-40 select-none" : "cursor-pointer",
                            isSelected ? "bg-brand-25 dark:bg-brand-950/30"
                            : isNew    ? "bg-warning-50/60 dark:bg-warning-500/5"
                            : over && !isLocked ? "bg-danger-50/20 dark:bg-danger-500/5"
                            : "",
                            i === visible.length - 1 ? "border-0" : "",
                          )}>
                          {canManageLeads && (
                            <TableCell className="pl-4 w-10" onClick={e => e.stopPropagation()}>
                              <input type="checkbox" checked={isSelected}
                                onChange={e => { const next = new Set(selectedIds); if (e.target.checked) next.add(lead.id); else next.delete(lead.id); setSelectedIds(next); }}
                                className="h-4 w-4 rounded border-border accent-brand-700 cursor-pointer" />
                            </TableCell>
                          )}
                          <TableCell>
                            <div className="flex items-center gap-1.5">
                              <p className="font-semibold text-primary">{lead.clientName || "Unknown"}</p>
                              {isNew && <span className="shrink-0 rounded-full bg-warning-500 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white leading-none">New</span>}
                            </div>
                            {lead.clientNumber && (
                              <div className="mt-0.5 flex items-center gap-1" onClick={e => e.stopPropagation()}>
                                <span className="text-xs text-muted">{lead.clientNumber}</span>
                                <a href={`tel:${lead.clientNumber}`} aria-label="Call" className="grid h-5 w-5 place-items-center rounded-full bg-brand-50 text-brand-700 transition hover:bg-brand-100 dark:bg-brand-950/30 dark:text-brand-300"><Phone className="h-2.5 w-2.5" /></a>
                                <a href={`https://wa.me/${toWhatsAppNumber(lead.clientNumber) ?? ""}`} target="_blank" rel="noreferrer" aria-label="Open WhatsApp chat" className="grid h-5 w-5 place-items-center rounded-full bg-success-50 text-success-700 transition hover:bg-success-100 dark:bg-success-500/10 dark:text-success-500"><WAIcon /></a>
                              </div>
                            )}
                            {(() => { const nxt = nextActionLabel(lead.nextActionDate); return nxt ? <p className={cn("mt-0.5 flex items-center gap-1 text-[11px] font-medium", nxt.cls)}><Clock className="h-2.5 w-2.5" /> {nxt.text}</p> : null; })()}
                          </TableCell>
                          <TableCell className="text-xs">
                            <p className="font-medium text-primary">{lead.interestType || "—"}</p>
                            {lead.unitType && <p className="text-muted">{lead.unitType}</p>}
                            {lead.project  && <p className="text-[10px] text-muted">{lead.project}</p>}
                          </TableCell>
                          <TableCell>
                            <StatusPill status={lead.status} />
                          </TableCell>
                          <TableCell className="text-xs text-secondary">{lead.assignedToName || <span className="text-muted">—</span>}</TableCell>
                          <TableCell className="text-xs">
                            {lead.lastActionType ? <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium whitespace-nowrap", ACTION_COLORS[lead.lastActionType])}>{lead.lastActionType}</span> : <span className="text-muted">No action</span>}
                            <p className="mt-1 text-[10px] text-muted">{fmtDateGB(lead.createdAt?.slice(0, 10) || lead.leadDate)}</p>
                          </TableCell>
                          <TableCell className="text-xs">
                            <p className="text-secondary">{lead.channel || "—"}</p>
                            <p className="text-[10px] text-muted">{lead.marketingTeamMember || lead.submittedByName || ""}</p>
                          </TableCell>
                          {(() => {
                            const ratings  = ratingMap.get(lead.id) || [];
                            const avgStars = ratings.length > 0 ? Math.round(ratings.reduce((s, r) => s + r.stars, 0) / ratings.length) : (lead.starRating || 0);
                            const latestNote = ratings[0];
                            return (
                              <TableCell>
                                <div className="flex items-center gap-0.5">{[1,2,3,4,5].map(s => <span key={s} className={cn("text-xs leading-none", s <= avgStars ? "text-warning-500" : "text-muted/40")}>★</span>)}{ratings.length > 1 && <span className="ml-1 text-[10px] text-muted">({ratings.length})</span>}</div>
                                {latestNote?.text ? <p className="mt-0.5 truncate text-[11px] text-muted max-w-[120px]" title={latestNote.text}>{latestNote.text}</p> : avgStars === 0 ? <p className="mt-0.5 text-[10px] italic text-muted/60">Not rated</p> : null}
                              </TableCell>
                            );
                          })()}
                          {hasPermission(identity.employeeRole, "manage_all_leads") && !readOnly && (
                            <TableCell className="text-right" onClick={e => e.stopPropagation()}>
                              {deleteId === lead.id ? (
                                <div className="flex items-center justify-end gap-1">
                                  <button onClick={() => { deleteLead(lead.id); refresh(); setDeleteId(null); }} className="rounded px-2 py-0.5 text-xs bg-danger-500 text-white hover:bg-danger-600">Delete</button>
                                  <button onClick={() => setDeleteId(null)} className="rounded px-2 py-0.5 text-xs text-muted hover:text-primary">Cancel</button>
                                </div>
                              ) : (
                                <div className="flex items-center justify-end gap-1 opacity-0 group-hover:opacity-100 transition">
                                  <button onClick={() => setEditLead(lead)} className="rounded-lg p-1 text-muted hover:bg-surface-raised hover:text-brand-700"><Pencil className="h-3.5 w-3.5" /></button>
                                  <button onClick={() => setDeleteId(lead.id)} className="rounded-lg p-1 text-muted hover:bg-surface-raised hover:text-danger-500"><Trash2 className="h-3.5 w-3.5" /></button>
                                </div>
                              )}
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile cards (< sm) */}
              <div className="sm:hidden flex flex-col gap-2">
                {visible.map(lead => {
                  const isNew    = isNewlyAssigned(lead);
                  const isLocked = blockingLeads.length > 0 && !isNew && identity.isSales;
                  const nxt      = nextActionLabel(lead.nextActionDate);
                  return (
                    <div key={lead.id}
                      onClick={isLocked ? undefined : () => openDetail(lead)}
                      className={cn(
                        "rounded-2xl border bg-surface-card p-4 transition",
                        isLocked ? "cursor-not-allowed opacity-40" : "cursor-pointer active:scale-[0.99]",
                        isNew    ? "border-warning-500/40 bg-warning-50/50 dark:bg-warning-500/5"
                        : isOverdue(lead) && !isLocked ? "border-danger-500/20 bg-danger-50/20 dark:bg-danger-500/5"
                        : "border-border hover:border-brand-300",
                      )}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-semibold text-primary truncate">{lead.clientName || "Unknown"}</p>
                            {isNew && <span className="shrink-0 rounded-full bg-warning-500 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white leading-none">New</span>}
                          </div>
                          {nxt && <p className={cn("mt-0.5 flex items-center gap-1 text-[11px] font-medium", nxt.cls)}><Clock className="h-2.5 w-2.5" /> {nxt.text}</p>}
                        </div>
                        <StatusPill status={lead.status} />
                      </div>
                      <div className="mt-2 flex items-center gap-2" onClick={e => e.stopPropagation()}>
                        <span className="text-xs text-muted flex-1 truncate">{lead.clientNumber}</span>
                        <a href={`tel:${lead.clientNumber}`} aria-label="Call" className="grid h-7 w-7 place-items-center rounded-full bg-brand-50 text-brand-700 hover:bg-brand-100 dark:bg-brand-950/30 dark:text-brand-300"><Phone className="h-3.5 w-3.5" /></a>
                        <a href={`https://wa.me/${toWhatsAppNumber(lead.clientNumber) ?? ""}`} target="_blank" rel="noreferrer" aria-label="WhatsApp" className="grid h-7 w-7 place-items-center rounded-full bg-success-50 text-success-700 hover:bg-success-100 dark:bg-success-500/10 dark:text-success-500"><WAIcon /></a>
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                        {lead.assignedToName && <span className="flex items-center gap-1"><Users className="h-3 w-3" />{lead.assignedToName}</span>}
                        {lead.lastActionType && <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", ACTION_COLORS[lead.lastActionType])}>{lead.lastActionType}</span>}
                        <span>{lead.channel || lead.source || "—"}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {/* Modals */}
      {showForm    && <LeadForm identity={identity} onSave={() => { refresh(); setShowForm(false); }} onClose={() => setShowForm(false)} />}
      {editLead    && <LeadForm identity={identity} editLead={editLead} onSave={() => { refresh(); setEditLead(null); }} onClose={() => setEditLead(null)} />}
      {showImport  && <CsvImportModal identity={identity} onDone={() => { refresh(); setShowImport(false); }} onClose={() => setShowImport(false)} />}
      {showBulkAssign && <BulkAssignModal leadIds={[...selectedIds]} identity={identity} onDone={() => { refresh(); setSelectedIds(new Set()); setShowBulkAssign(false); }} onClose={() => setShowBulkAssign(false)} />}
      {showQuickAssign && <QuickAssignModal mode={qaMode} leads={leads} identity={identity} activeAsk={activeAsk} onDone={() => refresh()} onClose={() => setShowQuickAssign(false)} />}
      {showAskDialog    && <AskSalesDialog identity={identity} onSent={() => refresh()} onClose={() => setShowAskDialog(false)} />}
      {showAskResponses && activeAsk && <AskResponsesPanel activeAsk={activeAsk} leads={leads} identity={identity} onDone={() => refresh()} onClose={() => setShowAskResponses(false)} />}
    </div>
  );
}
