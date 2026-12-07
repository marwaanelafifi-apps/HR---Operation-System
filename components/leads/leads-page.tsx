"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight, Check, ChevronDown, Clock,
  Download, FileUp, Megaphone, MoreVertical, Pencil, Phone, Plus, Search,
  Trash2, Users, UserPlus, X,
} from "lucide-react";
import { WAIcon } from "@/components/ui/wa-icon";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { StatTile } from "@/components/ui/stat-tile";
import { StatusPill } from "@/components/ui/status-pill";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Toolbar, ToolbarSearch, ToolbarFilter } from "@/components/ui/toolbar";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";

import {
  Lead, LeadTeam, LeadStatus, LeadAction,
  LeadsIdentity, LEAD_STATUSES, ACTION_COLORS, CSV_HEADERS,
  loadLeads, updateLead, deleteLead,
  getVisibleLeads, leadStats, loadAllLeadNotes, saveLeadsIdentity,
} from "@/lib/leads-store";
import { hasPermission } from "@/lib/permissions-store";
import { useIdentity } from "@/components/identity-context";
import { fmtDateGB, todayISO, toWhatsAppNumber } from "@/lib/format";
import { canExportLeads, isLeadsReadOnly } from "@/lib/access";
import { downloadCsv, toCsv } from "@/lib/csv";
import { loadEmployees } from "@/lib/employees-store";
import { getActiveAsk, onLeadAsksChanged, type LeadAsk as LeadAskType } from "@/lib/lead-ask-store";

import { deriveLeadsIdentity, isLRNote, parseLRNote } from "./helpers";
import { LeadDetail } from "./lead-detail";
import { LeadForm } from "./lead-form";
import { CsvImportModal } from "./import-export";
import { BulkAssignModal } from "./assign-dialog";
import { QuickAssignModal } from "./quick-assign";
import { AskSalesDialog } from "./ask-dialog";
import { AskResponsesPanel } from "./ask-responses";
import { LeadsDashboard } from "./leads-dashboard";

const todayStr = todayISO;

type SortKey = "createdAt" | "nextActionDate" | "starRating" | "status" | "assignee" | "clientName";
type QuickFilter = "overdue" | "unassigned" | "urgent" | "today" | null;

function isOverdue(l: Lead): boolean { return !!l.nextActionDate && new Date(l.nextActionDate) < new Date(); }

function nextActionLabel(d: string | undefined): { text: string; cls: string } | null {
  if (!d) return null;
  const diff = Math.round((new Date(d).getTime() - Date.now()) / 86400000);
  if (diff < -1)  return { text: `${Math.abs(diff)}d overdue`, cls: "text-danger-500 dark:text-danger-400" };
  if (diff === -1) return { text: "Yesterday",  cls: "text-danger-500 dark:text-danger-400" };
  if (diff === 0)  return { text: "Today",      cls: "text-warning-700 dark:text-warning-500" };
  if (diff === 1)  return { text: "Tomorrow",   cls: "text-success-700 dark:text-success-500" };
  return { text: new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" }), cls: "text-muted" };
}

export function LeadsWorkspace() {
  const globalIdentity  = useIdentity();
  const [employees]     = useState(() => loadEmployees());
  const [identity, setIdentity] = useState<LeadsIdentity | null>(null);
  const [leads, setLeads]       = useState<Lead[]>([]);
  const [loading, setLoading]   = useState(true);
  const [view, setView]         = useState<"dashboard" | "list" | "detail">("list");
  const [selectedLead, setSelectedLead]   = useState<Lead | null>(null);
  const [showForm, setShowForm]           = useState(false);
  const [showImport, setShowImport]       = useState(false);
  const [filterTeam, setFilterTeam]       = useState<LeadTeam | "All">("All");
  const [filterStatus, setFilterStatus]   = useState<LeadStatus | "All">("All");
  const [filterRep, setFilterRep]         = useState("All");
  const [quickFilter, setQuickFilter]     = useState<QuickFilter>(null);
  const [sortBy, setSortBy]               = useState<SortKey>("createdAt");
  const [sortDir, setSortDir]             = useState<"asc" | "desc">("desc");
  const [searchQ, setSearchQ]             = useState("");
  const [deleteId, setDeleteId]           = useState<string | null>(null);
  const [editLead, setEditLead]           = useState<Lead | null>(null);
  const [selectedIds, setSelectedIds]     = useState<Set<string>>(new Set());
  const [showBulkAssign, setShowBulkAssign] = useState(false);
  const [repSearch, setRepSearch]         = useState("");
  const [showRepDrop, setShowRepDrop]     = useState(false);
  const repDropRef = useRef<HTMLDivElement>(null);
  const [showQuickAssign, setShowQuickAssign]   = useState(false);
  const [qaMode, setQaMode]                     = useState<"assign" | "reassign">("assign");
  const [showAskDialog, setShowAskDialog]       = useState(false);
  const [showAskResponses, setShowAskResponses] = useState(false);
  const [activeAsk, setActiveAsk]               = useState<LeadAskType | null>(null);

  useEffect(() => {
    if (!identity?.isManager && !identity?.isFullAccess) {
      setShowAskResponses(false); setShowAskDialog(false); setShowQuickAssign(false);
    }
  }, [identity?.employeeId]); // eslint-disable-line react-hooks/exhaustive-deps

  const prevResponseCountRef = useRef(0);
  useEffect(() => {
    const check = () => {
      const ask = getActiveAsk(); setActiveAsk(ask);
      if (ask) {
        const count = ask.responses.length;
        const canManage = (identity?.isManager || identity?.isFullAccess) && !isLeadsReadOnly(identity?.employeeRole ?? "");
        if (count > prevResponseCountRef.current && canManage) setShowAskResponses(true);
        prevResponseCountRef.current = count;
      } else { prevResponseCountRef.current = 0; }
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
    setLoading(false);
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
    const handler = () => { setView(identity?.isFullAccess || identity?.isManager ? "dashboard" : "list"); setSelectedLead(null); };
    window.addEventListener("workspace:reset:/leads", handler);
    return () => window.removeEventListener("workspace:reset:/leads", handler);
  }, [identity]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const handler = () => { if ((identity?.isManager || identity?.isFullAccess) && !isLeadsReadOnly(identity?.employeeRole ?? "")) setShowAskResponses(true); };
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
    const me = id || identity; if (!me) return;
    setLeads(getVisibleLeads(me));
    if (selectedLead) {
      const updated = loadLeads().find(l => l.id === selectedLead.id);
      if (updated) setSelectedLead(updated);
    }
  }

  function openDetail(lead: Lead) {
    if (lead.assignmentUrgent && !lead.assignmentViewed && lead.assignedToId === identity?.employeeId) {
      updateLead(lead.id, { assignmentViewed: true }); refresh();
    }
    setSelectedLead(lead); setView("detail");
  }

  function toggleSort(key: SortKey) {
    if (sortBy === key) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortBy(key); setSortDir("desc"); }
  }

  if (!identity) return null;

  const allActions: LeadAction[] = typeof window !== "undefined" ? (() => { try { return JSON.parse(localStorage.getItem("opshub_lead_actions") || "[]") as LeadAction[]; } catch { return []; } })() : [];
  const allLeadNotes = typeof window !== "undefined" ? loadAllLeadNotes() : [];
  const ratingMap = new Map<string, { stars: number; text: string }[]>();
  allLeadNotes.filter(n => isLRNote(n.comment)).forEach(n => { const parsed = parseLRNote(n.comment); ratingMap.set(n.leadId, [...(ratingMap.get(n.leadId) || []), parsed]); });

  const stats           = leadStats(filterRep === "All" ? leads : leads.filter(l => l.assignedToId === filterRep || l.submittedById === filterRep));
  const readOnly        = isLeadsReadOnly(identity.employeeRole);
  const canSeeDashboard = identity.isFullAccess || identity.isManager;
  const canManageLeads  = (identity.isFullAccess || identity.isManager) && !readOnly;
  const canImport       = !readOnly && (identity.isMarketing || identity.isFullAccess || identity.isManager);
  const canAddLead      = !readOnly && (identity.isMarketing || identity.isFullAccess || identity.isManager);
  const canExport       = canExportLeads(identity.employeeRole);

  const isNewlyAssigned = (l: Lead) => identity.isSales && l.assignedToId === identity.employeeId && !!l.assignmentUrgent;
  const newlyAssignedLeads = leads.filter(isNewlyAssigned);
  const blockingLeads      = newlyAssignedLeads.filter(l => !l.assignmentViewed);

  // Quick filter chip data
  const qfCounts = {
    overdue:    leads.filter(l => isOverdue(l)).length,
    unassigned: leads.filter(l => !l.assignedToId).length,
    urgent:     leads.filter(l => !!l.assignmentUrgent).length,
    today:      leads.filter(l => l.nextActionDate?.slice(0, 10) === todayStr()).length,
  };

  const visible = leads.filter(l => {
    if (!identity.isFullAccess && !hasPermission(identity.employeeRole, "manage_all_leads")) {
      if (l.assignedToId !== identity.employeeId && l.submittedById !== identity.employeeId) return false;
    }
    if (filterTeam   !== "All" && l.channel !== filterTeam) return false;
    if (filterStatus !== "All" && l.status  !== filterStatus) return false;
    if (filterRep    !== "All" && l.assignedToId !== filterRep && l.submittedById !== filterRep) return false;
    if (quickFilter === "overdue")    return isOverdue(l);
    if (quickFilter === "unassigned") return !l.assignedToId;
    if (quickFilter === "urgent")     return !!l.assignmentUrgent;
    if (quickFilter === "today")      return l.nextActionDate?.slice(0, 10) === todayStr();
    if (searchQ) {
      const haystack = [l.clientName, l.clientNumber, l.project, l.interestType, l.interestDetails, l.unitType, l.status, l.source, l.assignedToName, l.submittedByName, l.channel, l.notes].filter(Boolean).join(" ").toLowerCase();
      const words = searchQ.toLowerCase().trim().split(/\s+/);
      if (!words.every(w => haystack.includes(w))) return false;
    }
    return true;
  }).sort((a, b) => {
    const aU = !!a.assignmentUrgent, bU = !!b.assignmentUrgent;
    if (aU !== bU) return aU ? -1 : 1;
    const dir = sortDir === "asc" ? 1 : -1;
    if (sortBy === "clientName") return dir * a.clientName.localeCompare(b.clientName);
    if (sortBy === "status")     return dir * a.status.localeCompare(b.status);
    if (sortBy === "assignee")   return dir * (a.assignedToName ?? "").localeCompare(b.assignedToName ?? "");
    if (sortBy === "nextActionDate") {
      const aOver = isOverdue(a), bOver = isOverdue(b);
      if (aOver !== bOver) return aOver ? -1 : 1;
      return dir * (a.nextActionDate ?? "9999").localeCompare(b.nextActionDate ?? "9999");
    }
    if (sortBy === "starRating") return dir * ((b.starRating ?? 0) - (a.starRating ?? 0));
    return dir * b.createdAt.localeCompare(a.createdAt);
  });

  const allRepOptions         = employees.filter(e => e.status !== "Inactive").map(e => [e.id, e.name] as [string, string]);
  const filteredRepOptions    = repSearch.trim() ? allRepOptions.filter(([, name]) => name.toLowerCase().includes(repSearch.toLowerCase())) : allRepOptions;
  const selectedRepName       = filterRep === "All" ? "All Users" : (allRepOptions.find(([id]) => id === filterRep)?.[1] ?? filterRep);

  const pageTitle = identity.isMarketing ? "My Leads" : identity.isSales ? "My Assigned Leads" : "Leads";
  const pageDesc  = identity.isMarketing ? "Leads you imported and their sales feedback."
    : identity.isSales ? "Your assigned pipeline — work each lead to progress it."
    : "Track your pipeline, manage assignments, and monitor performance.";

  function exportLeadsCsv() {
    const headers = [...CSV_HEADERS, "Status", "Channel", "Assigned To", "Submitted By", "Project"];
    const rows = visible.map(l => [l.clientName, l.clientNumber, l.interestType, l.interestDetails, l.budget, l.source, l.leadDate, l.notes, l.status, l.channel, l.assignedToName ?? "", l.submittedByName, l.project ?? ""]);
    downloadCsv(`leads-${todayISO()}.csv`, toCsv(headers, rows));
  }

  function SortIcon({ col }: { col: SortKey }) {
    if (sortBy !== col) return <span className="ml-1 opacity-30">↕</span>;
    return <span className="ml-1">{sortDir === "asc" ? "↑" : "↓"}</span>;
  }

  if (view === "detail" && selectedLead) {
    return <LeadDetail lead={selectedLead} identity={identity}
      onBack={() => { setView(canSeeDashboard ? "dashboard" : "list"); setSelectedLead(null); refresh(); }}
      onRefresh={() => refresh()} />;
  }

  return (
    <div className="pb-10">
      <PageHeader title={pageTitle} description={pageDesc}
        actions={<>
          {canExport && <Button variant="outline" size="sm" onClick={exportLeadsCsv} disabled={visible.length === 0}><Download className="h-4 w-4" /> Export CSV</Button>}
          {canImport && <Button variant="outline" size="sm" onClick={() => setShowImport(true)}><FileUp className="h-4 w-4" /> Import CSV</Button>}
          {canAddLead && <Button size="sm" onClick={() => setShowForm(true)} className="bg-brand-700 hover:bg-brand-800 text-white"><Plus className="h-4 w-4" /> Add Lead</Button>}
        </>}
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
              <div className="absolute right-0 top-full z-50 mt-1 w-56 overflow-hidden rounded-xl border border-border bg-surface-card shadow-lg">
                <div className="border-b border-border p-2">
                  <div className="flex items-center gap-2 rounded-lg bg-surface-raised px-2 py-1.5">
                    <Search className="h-3.5 w-3.5 text-muted" />
                    <input autoFocus value={repSearch} onChange={e => setRepSearch(e.target.value)} placeholder="Search rep…" className="w-full bg-transparent text-xs text-primary placeholder:text-muted focus:outline-none" />
                  </div>
                </div>
                <div className="max-h-56 overflow-y-auto py-1">
                  {!repSearch && <button onClick={() => { setFilterRep("All"); setShowRepDrop(false); }} className={cn("flex w-full items-center gap-2 px-3 py-2 text-sm transition hover:bg-brand-25 dark:hover:bg-brand-950/30", filterRep === "All" ? "font-semibold text-brand-700 dark:text-brand-300" : "text-primary")}>{filterRep === "All" && <Check className="h-3.5 w-3.5" />}{filterRep !== "All" && <span className="h-3.5 w-3.5" />}All Users</button>}
                  {filteredRepOptions.map(([id, name]) => (
                    <button key={id} onClick={() => { setFilterRep(id); setShowRepDrop(false); setRepSearch(""); }} className={cn("flex w-full items-center gap-2 px-3 py-2 text-sm transition hover:bg-brand-25 dark:hover:bg-brand-950/30", filterRep === id ? "font-semibold text-brand-700 dark:text-brand-300" : "text-primary")}>
                      {filterRep === id ? <Check className="h-3.5 w-3.5" /> : <span className="h-3.5 w-3.5" />}{name}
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
        <StatTile label={identity.isMarketing ? "My Imported" : "All Leads"} value={stats.total} sub={stats.unassigned > 0 ? `${stats.unassigned} unassigned` : "All caught up"} tone="info" />
        <StatTile label="Fresh" value={stats.fresh} sub={stats.total ? `${Math.round(stats.fresh / stats.total * 100)}% of total` : "No leads yet"} tone="warning" />
        <StatTile label="Contacted" value={stats.contacted} sub={stats.overdue > 0 ? `${stats.overdue} overdue` : "On track"} tone="brand" />
        <StatTile label={identity.isSales ? "Won" : "Qualified"} value={identity.isSales ? stats.won : stats.qualified} sub={stats.total ? `${Math.round((identity.isSales ? stats.won : stats.qualified) / stats.total * 100)}% of total` : undefined} tone="success" />
      </div>

      {/* New assignment banner */}
      {identity.isSales && newlyAssignedLeads.length > 0 && (
        <div className="mb-5 flex items-center gap-3 rounded-xl border border-warning-500/30 bg-warning-50 px-5 py-3.5 dark:border-warning-500/20 dark:bg-warning-500/5">
          <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-warning-500"><UserPlus className="h-4 w-4 text-white" /></div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-warning-700 dark:text-warning-500">{newlyAssignedLeads.length} new lead{newlyAssignedLeads.length !== 1 ? "s" : ""} urgently assigned to you</p>
            <p className="text-xs text-warning-700/70 dark:text-warning-500/70">By {[...new Set(newlyAssignedLeads.map(l => l.assignedByName).filter(Boolean))].join(", ") || "manager"} — highlighted below.</p>
          </div>
        </div>
      )}

      {/* View toggle */}
      {canSeeDashboard && (
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="flex gap-1 rounded-lg border border-border bg-surface-card p-0.5">
            <button onClick={() => setView("dashboard")} className={cn("rounded-md px-3 py-1.5 text-sm font-medium transition", view === "dashboard" ? "bg-brand-700 text-white" : "text-muted hover:text-primary")}>Dashboard</button>
            <button onClick={() => setView("list")}      className={cn("rounded-md px-3 py-1.5 text-sm font-medium transition", view === "list"      ? "bg-brand-700 text-white" : "text-muted hover:text-primary")}>All Leads</button>
          </div>
        </div>
      )}

      {view === "dashboard" ? (
        <LeadsDashboard leads={leads} allActions={allActions} filterRep={filterRep} onOpenDetail={openDetail} />
      ) : (
        <>
          {/* Quick filter chips */}
          <div className="mb-3 flex flex-wrap gap-2">
            {([ ["overdue", "My Overdue", qfCounts.overdue] as const, ...(!identity.isSales ? [["unassigned", "Unassigned", qfCounts.unassigned] as const] : []), ...(identity.isSales || identity.isManager || identity.isFullAccess ? [["urgent", "Urgent", qfCounts.urgent] as const] : []), ["today", "Today's Follow-ups", qfCounts.today] as const ]).map(([key, label, count]) => (
              <button key={key} onClick={() => setQuickFilter(quickFilter === key ? null : key)}
                className={cn("flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition",
                  quickFilter === key ? "border-brand-700 bg-brand-700 text-white" : count > 0 ? "border-border bg-surface-card text-secondary hover:border-brand-700 hover:text-brand-700" : "border-border bg-surface-card text-muted opacity-60 cursor-default")}>
                {label}
                {count > 0 && <span className={cn("rounded-full px-1.5 py-0.5 text-[10px] leading-none", quickFilter === key ? "bg-white/20 text-white" : key === "overdue" ? "bg-danger-100 text-danger-700 dark:bg-danger-500/10 dark:text-danger-400" : "bg-surface-raised text-secondary")}>{count}</span>}
                {quickFilter === key && <X className="h-3 w-3" />}
              </button>
            ))}
          </div>

          {/* Toolbar */}
          <Toolbar className="mb-4">
            <ToolbarSearch value={searchQ} onChange={setSearchQ} placeholder="Search by name or number…" className="flex-1 max-w-xs" />
            {identity.isFullAccess && (
              <ToolbarFilter value={filterTeam} onChange={v => setFilterTeam(v as typeof filterTeam)}
                options={[{ value: "All", label: "All teams" }, { value: "Marketing Organic", label: "Marketing Organic" }, { value: "Marketing Campaigns", label: "Marketing Campaigns" }]} />
            )}
            <ToolbarFilter value={filterStatus} onChange={v => setFilterStatus(v as typeof filterStatus)}
              options={[{ value: "All", label: "All statuses" }, ...LEAD_STATUSES.map(s => ({ value: s, label: s }))]} />
            <span className="ml-auto text-sm text-muted">{visible.length} lead{visible.length !== 1 && "s"}</span>
            {selectedIds.size > 0 && canManageLeads && (
              <Button size="sm" variant="outline" onClick={() => setShowBulkAssign(true)}>
                <UserPlus className="h-4 w-4" /> Assign {selectedIds.size}
              </Button>
            )}
          </Toolbar>

          {loading ? (
            <div className="space-y-3">
              {[1,2,3,4,5].map(i => <Skeleton key={i} className="h-14 w-full rounded-xl" />)}
            </div>
          ) : visible.length === 0 ? (
            <EmptyState
              title={quickFilter === "overdue" ? "No overdue leads" : quickFilter === "unassigned" ? "All leads assigned" : quickFilter === "urgent" ? "No urgent leads" : quickFilter === "today" ? "Nothing due today" : "No leads found"}
              description={quickFilter ? "Try a different filter or clear the selection." : "No leads match your search."}
              action={canAddLead ? <Button size="sm" onClick={() => setShowForm(true)}>Add Lead</Button> : undefined}
            />
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden sm:block rounded-2xl border border-border bg-surface-card overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      {canManageLeads && <TableHead className="w-10 pl-4" onClick={e => e.stopPropagation()}>
                        <input type="checkbox" checked={visible.length > 0 && visible.every(l => selectedIds.has(l.id))}
                          onChange={e => { if (e.target.checked) setSelectedIds(new Set(visible.map(l => l.id))); else setSelectedIds(new Set()); }}
                          className="h-4 w-4 rounded border-border accent-brand-700 cursor-pointer" />
                      </TableHead>}
                      <TableHead className="cursor-pointer select-none" onClick={() => toggleSort("clientName")}>Client <SortIcon col="clientName" /></TableHead>
                      <TableHead>Interest</TableHead>
                      <TableHead className="cursor-pointer select-none" onClick={() => toggleSort("status")}>Status <SortIcon col="status" /></TableHead>
                      <TableHead className="cursor-pointer select-none" onClick={() => toggleSort("assignee")}>Assigned <SortIcon col="assignee" /></TableHead>
                      <TableHead className="cursor-pointer select-none" onClick={() => toggleSort("nextActionDate")}>Next Action <SortIcon col="nextActionDate" /></TableHead>
                      <TableHead className="cursor-pointer select-none" onClick={() => toggleSort("starRating")}>Rating <SortIcon col="starRating" /></TableHead>
                      <TableHead className="cursor-pointer select-none" onClick={() => toggleSort("createdAt")}>Created <SortIcon col="createdAt" /></TableHead>
                      {hasPermission(identity.employeeRole, "manage_all_leads") && !readOnly && <TableHead className="w-10" />}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {visible.map((lead, i) => {
                      const nxt        = nextActionLabel(lead.nextActionDate);
                      const over        = isOverdue(lead);
                      const isSelected  = selectedIds.has(lead.id);
                      const isNew       = isNewlyAssigned(lead);
                      const isLocked    = blockingLeads.length > 0 && !isNew && identity.isSales;
                      const ratings     = ratingMap.get(lead.id) || [];
                      const avgStars    = ratings.length > 0 ? Math.round(ratings.reduce((s, r) => s + r.stars, 0) / ratings.length) : (lead.starRating || 0);
                      return (
                        <TableRow key={lead.id}
                          onClick={isLocked ? undefined : () => openDetail(lead)}
                          title={isLocked ? "Open your urgently assigned lead first" : undefined}
                          className={cn(isLocked ? "cursor-not-allowed opacity-40 select-none" : "cursor-pointer",
                            isSelected ? "bg-brand-25 dark:bg-brand-950/30" : isNew ? "bg-warning-50/60 dark:bg-warning-500/5" : over && !isLocked ? "bg-danger-50/20 dark:bg-danger-500/5" : "",
                            i === visible.length - 1 ? "border-0" : "")}>
                          {canManageLeads && <TableCell className="pl-4 w-10" onClick={e => e.stopPropagation()}>
                            <input type="checkbox" checked={isSelected}
                              onChange={e => { const next = new Set(selectedIds); if (e.target.checked) next.add(lead.id); else next.delete(lead.id); setSelectedIds(next); }}
                              className="h-4 w-4 rounded border-border accent-brand-700 cursor-pointer" />
                          </TableCell>}
                          <TableCell>
                            <div className="flex items-center gap-1.5">
                              <p className="font-semibold text-primary">{lead.clientName || "Unknown"}</p>
                              {isNew && <span className="shrink-0 rounded-full bg-warning-500 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white leading-none">New</span>}
                            </div>
                            {lead.clientNumber && (
                              <div className="mt-0.5 flex items-center gap-1" onClick={e => e.stopPropagation()}>
                                <span className="text-xs text-muted">{lead.clientNumber}</span>
                                <a href={`tel:${lead.clientNumber}`} aria-label="Call" className="grid h-5 w-5 place-items-center rounded-full bg-brand-50 text-brand-700 transition hover:bg-brand-100 dark:bg-brand-950/30 dark:text-brand-300"><Phone className="h-2.5 w-2.5" /></a>
                                <a href={`https://wa.me/${toWhatsAppNumber(lead.clientNumber) ?? ""}`} target="_blank" rel="noreferrer" aria-label="WhatsApp" className="grid h-5 w-5 place-items-center rounded-full bg-success-50 text-success-700 hover:bg-success-100 dark:bg-success-500/10 dark:text-success-500"><WAIcon /></a>
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-xs">
                            <p className="font-medium text-primary">{lead.interestType || "—"}</p>
                            {lead.unitType && <p className="text-muted">{lead.unitType}</p>}
                          </TableCell>
                          <TableCell><StatusPill status={lead.status} /></TableCell>
                          <TableCell className="text-xs text-secondary">{lead.assignedToName || <span className="text-muted">—</span>}</TableCell>
                          <TableCell className="text-xs">
                            {nxt ? <p className={cn("flex items-center gap-1 font-medium", nxt.cls)}><Clock className="h-2.5 w-2.5" />{nxt.text}</p> : <span className="text-muted">—</span>}
                            {lead.lastActionType && <span className={cn("mt-0.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-medium", ACTION_COLORS[lead.lastActionType])}>{lead.lastActionType}</span>}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-0.5">{[1,2,3,4,5].map(s => <span key={s} className={cn("text-xs leading-none", s <= avgStars ? "text-warning-500" : "text-muted/40")}>★</span>)}</div>
                          </TableCell>
                          <TableCell className="text-xs text-muted">{fmtDateGB(lead.createdAt?.slice(0, 10) || lead.leadDate)}</TableCell>
                          {hasPermission(identity.employeeRole, "manage_all_leads") && !readOnly && (
                            <TableCell className="w-10" onClick={e => e.stopPropagation()}>
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <button className="rounded-lg p-1.5 text-muted opacity-0 group-hover:opacity-100 hover:bg-surface-raised hover:text-primary transition"><MoreVertical className="h-4 w-4" /></button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem onClick={() => openDetail(lead)}>View Detail</DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => setEditLead(lead)}><Pencil className="h-3.5 w-3.5" /> Edit Lead</DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem onClick={() => setDeleteId(lead.id)} className="text-danger-700 focus:text-danger-700"><Trash2 className="h-3.5 w-3.5" /> Delete</DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                              {deleteId === lead.id && (
                                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => setDeleteId(null)}>
                                  <div className="rounded-xl bg-surface-card p-6 shadow-xl" onClick={e => e.stopPropagation()}>
                                    <p className="mb-4 text-sm font-semibold text-primary">Delete &quot;{lead.clientName}&quot;?</p>
                                    <div className="flex justify-end gap-2">
                                      <Button variant="outline" size="sm" onClick={() => setDeleteId(null)}>Cancel</Button>
                                      <Button size="sm" variant="destructive" onClick={() => { deleteLead(lead.id); refresh(); setDeleteId(null); }}>Delete</Button>
                                    </div>
                                  </div>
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

              {/* Mobile cards */}
              <div className="sm:hidden flex flex-col gap-2">
                {visible.map(lead => {
                  const isNew    = isNewlyAssigned(lead);
                  const isLocked = blockingLeads.length > 0 && !isNew && identity.isSales;
                  const nxt      = nextActionLabel(lead.nextActionDate);
                  return (
                    <div key={lead.id} onClick={isLocked ? undefined : () => openDetail(lead)}
                      className={cn("rounded-2xl border bg-surface-card p-4 transition", isLocked ? "cursor-not-allowed opacity-40" : "cursor-pointer active:scale-[0.99]",
                        isNew ? "border-warning-500/40 bg-warning-50/50 dark:bg-warning-500/5" : isOverdue(lead) && !isLocked ? "border-danger-500/20 bg-danger-50/20 dark:bg-danger-500/5" : "border-border hover:border-brand-300")}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="font-semibold text-primary truncate">{lead.clientName || "Unknown"}</p>
                            {isNew && <span className="shrink-0 rounded-full bg-warning-500 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white leading-none">New</span>}
                          </div>
                          {nxt && <p className={cn("mt-0.5 flex items-center gap-1 text-[11px] font-medium", nxt.cls)}><Clock className="h-2.5 w-2.5" />{nxt.text}</p>}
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
