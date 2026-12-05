"use client";

import { useEffect, useRef, useState } from "react";
import { WAIcon } from "@/components/ui/wa-icon";

import {
  ArrowLeftRight, ChevronDown, ChevronLeft, Download, FileUp, Handshake,
  MessageSquare, MoreVertical, Pencil, Phone, PhoneOff,
  Plus, Star, Trash2, Upload, UserCircle2, Users, X, Check,
  Eye, UserPlus, Clock, Search, CalendarDays, RefreshCw, Tag,
  Megaphone, CheckCircle2, XCircle, Loader2,
} from "lucide-react";
import { CreateDealFromLead } from "@/components/deals-workspace";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { employees } from "@/lib/mock-data";
import { addCRMRequest, loadCRMRequests, type CRMRequest } from "@/lib/crm-store";
import { addVisit, loadRequests, type VisitRequest } from "@/lib/requests-store";
import {
  Lead, LeadTeam, LeadStatus, LeadSource, LeadInterestType,
  LeadAction, LeadActionType, ActionReply, LeadNote,
  LeadsIdentity,
  LEAD_SOURCES, LEAD_INTEREST_TYPES, LEAD_STATUSES, LEAD_ACTION_TYPES,
  STATUS_COLORS, ACTION_COLORS, CSV_HEADERS,
  addLead, loadLeads, updateLead, updateLeadStatus, assignLead, setStarRating, deleteLead, importLeads, clearLeadActions,
  getVisibleLeads, getLeadActions, addAction, addReply, leadStats,
  loadLeadNotes, loadAllLeadNotes, addLeadNote, deleteLeadNote,
  loadStageChanges, checkDuplicatePhone,
  saveLeadsIdentity,
  isFullAccessRole, isManagerRole, isMarketingRole, isSalesRole,
  type StageChange,
} from "@/lib/leads-store";
import { hasPermission } from "@/lib/permissions-store";
import { useIdentity } from "@/components/identity-context";
import { addDaysISO, maskPhone, todayISO, toWhatsAppNumber } from "@/lib/format";
import { canExportLeads, canSeeFullLeadPhone, ROLE } from "@/lib/access";
import { downloadCsv, toCsv } from "@/lib/csv";
import { dealsAccessFor } from "@/lib/deals-access";

/** Lead phone as the given role may see it (Finance sees a masked number). */
function shownPhone(role: string, phone: string): string {
  return canSeeFullLeadPhone(role) ? phone : maskPhone(phone);
}
import {
  addLeadAsk, closeLeadAsk, getActiveAsk, onLeadAsksChanged,
  type LeadAsk as LeadAskType,
} from "@/lib/lead-ask-store";
import { loadEmployees } from "@/lib/employees-store";

// ── helpers ───────────────────────────────────────────────────────────────────
const todayStr = todayISO;
const uid = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

function fmtDate(d: string) {
  if (!d) return "—";
  try {
    const dt = new Date(d);
    return dt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  } catch { return d; }
}
function fmtDateTime(d: string) {
  if (!d) return "—";
  try {
    const dt = new Date(d);
    return `${dt.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })} - ${dt.toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit", hour12: true })}`;
  } catch { return d; }
}

function downloadCsvTemplate() {
  const row = CSV_HEADERS.join(",");
  const example = `"Mohammed Al-Rashidy","+20 101 234 5678","Residential","Looking for 3-bed in New Capital","3,500,000 EGP","Facebook Ad","${todayStr()}","Interested in compound"`;
  const blob = new Blob([row + "\n" + example], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "leads-template.csv";
  a.click();
}

function parseCsv(text: string): Record<string, string>[] {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map(h => h.replace(/"/g, "").trim());
  return lines.slice(1).map(line => {
    const values: string[] = [];
    let cur = "", inQ = false;
    for (const ch of line) {
      if (ch === '"') inQ = !inQ;
      else if (ch === "," && !inQ) { values.push(cur.trim()); cur = ""; }
      else cur += ch;
    }
    values.push(cur.trim());
    return Object.fromEntries(headers.map((h, i) => [h, values[i] ?? ""]));
  });
}

// ── star rating ───────────────────────────────────────────────────────────────
function StarRating({ value, onChange, size = 16 }: { value: number; onChange?: (v: number) => void; size?: number }) {
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map(i => (
        <button
          key={i}
          onClick={() => onChange?.(value === i ? 0 : i)}
          className={cn("transition", onChange ? "cursor-pointer hover:scale-110" : "cursor-default")}
        >
          <Star
            style={{ width: size, height: size }}
            className={cn(i <= value ? "fill-amber-400 text-amber-400" : "text-slate-300 dark:text-slate-600")}
          />
        </button>
      ))}
    </div>
  );
}

// ── identity gate ─────────────────────────────────────────────────────────────
function IdentityGate({ onSet }: { onSet: (id: LeadsIdentity) => void }) {
  const [empId, setEmpId] = useState("");
  const [team, setTeam]   = useState<LeadTeam | "">("");
  const [error, setError] = useState("");
  const emp = employees.find(e => e.id === empId);
  const fullAccess = emp ? isFullAccessRole(emp.role) : false;
  const manager    = emp ? isManagerRole(emp.role) : false;
  const marketing  = emp ? isMarketingRole(emp.role) : false;
  const sales      = emp ? isSalesRole(emp.role) : false;

  function confirm() {
    if (!empId) { setError("Please select your name."); return; }
    if (marketing && !team) { setError("Please select your team."); return; }
    const id: LeadsIdentity = {
      employeeId: empId, employeeName: emp!.name, employeeRole: emp!.role,
      team: (team || "Marketing Organic") as LeadTeam,
      isFullAccess: fullAccess, isManager: manager, isMarketing: marketing, isSales: sales,
    };
    saveLeadsIdentity(id);
    onSet(id);
  }

  return (
    <div className="flex min-h-[70vh] items-center justify-center">
      <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-[#DCE9E6] bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
        {/* brand header */}
        <div className="bg-gradient-to-br from-[#0B4F4B] to-[#093E3B] px-6 py-8 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 backdrop-blur">
            <UserCircle2 className="h-7 w-7 text-white" />
          </div>
          <h2 className="text-xl font-bold text-white">Leads CRM</h2>
          <p className="mt-1 text-sm text-white/60">Select your profile to continue</p>
        </div>
        <div className="p-6">
          <div className="flex flex-col gap-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Your name</label>
              <select value={empId} onChange={e => { setEmpId(e.target.value); setError(""); }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                <option value="">Select employee…</option>
                {employees.filter(e => e.status !== "Inactive").map(e => (
                  <option key={e.id} value={e.id}>{e.name} — {e.role}</option>
                ))}
              </select>
            </div>
            {marketing && empId && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Your team</label>
                <div className="flex gap-2">
                  {(["Marketing Organic", "Marketing Campaigns"] as LeadTeam[]).map(t => (
                    <button key={t} onClick={() => { setTeam(t); setError(""); }}
                      className={cn("flex-1 rounded-xl border px-3 py-2.5 text-sm font-medium transition",
                        team === t ? "border-[#0B4F4B] bg-[#0B4F4B] text-white" : "border-slate-200 bg-white text-slate-600 hover:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      )}>{t}</button>
                  ))}
                </div>
              </div>
            )}
            {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-600 dark:bg-rose-900/20 dark:text-rose-400">{error}</p>}
            <Button onClick={confirm} className="w-full bg-[#0B4F4B] hover:bg-[#093E3B] py-2.5 text-sm font-semibold text-white">Continue</Button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── lead form modal (add + edit) ──────────────────────────────────────────────
const EMPTY_FORM = { clientName: "", clientNumber: "", interestType: "" as LeadInterestType | "", interestDetails: "", budget: "", source: "" as LeadSource | "", leadDate: todayStr(), notes: "", project: "", unitType: "" };
type FormState = typeof EMPTY_FORM;

function LeadForm({ identity, editLead, onSave, onClose }: { identity: LeadsIdentity; editLead?: Lead; onSave: () => void; onClose: () => void }) {
  const isEdit = !!editLead;
  const [form, setForm] = useState<FormState>(
    isEdit
      ? { clientName: editLead.clientName, clientNumber: editLead.clientNumber, interestType: editLead.interestType, interestDetails: editLead.interestDetails, budget: editLead.budget, source: editLead.source, leadDate: editLead.leadDate || todayStr(), notes: editLead.notes, project: editLead.project || "", unitType: editLead.unitType || "" }
      : { ...EMPTY_FORM, leadDate: todayStr() }
  );
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({});
  const [dupLead, setDupLead] = useState<Lead | null>(null);
  function set(k: keyof FormState, v: string) {
    setForm(p => ({ ...p, [k]: v }));
    setErrors(p => ({ ...p, [k]: undefined }));
    if (k === "clientNumber") setDupLead(checkDuplicatePhone(v, editLead?.id));
  }
  function validate() {
    const e: typeof errors = {};
    if (!form.clientName.trim()) e.clientName = "Required";
    if (!form.clientNumber.trim()) e.clientNumber = "Required";
    if (!form.interestType) e.interestType = "Required";
    if (!form.budget.trim()) e.budget = "Required";
    return e;
  }
  function save() {
    const e = validate();
    if (Object.keys(e).length) { setErrors(e); return; }
    if (isEdit) {
      updateLead(editLead.id, {
        clientName: form.clientName.trim(), clientNumber: form.clientNumber.trim(),
        interestType: form.interestType as LeadInterestType, interestDetails: form.interestDetails.trim(),
        budget: form.budget.trim(), source: form.source as LeadSource,
        notes: form.notes.trim(), leadDate: form.leadDate || todayStr(),
        project: form.project.trim(), unitType: form.unitType.trim(),
      });
    } else {
      addLead({
        clientName: form.clientName.trim(), clientNumber: form.clientNumber.trim(),
        interestType: form.interestType as LeadInterestType, interestDetails: form.interestDetails.trim(),
        budget: form.budget.trim(), source: form.source as LeadSource,
        notes: form.notes.trim(), channel: identity.team,
        submittedById: identity.employeeId, submittedByName: identity.employeeName,
        leadDate: form.leadDate || todayStr(),
        project: form.project.trim(), unitType: form.unitType.trim(),
      });
    }
    onSave();
  }

  const inp = (label: string, key: keyof FormState, required?: boolean, type = "text") => (
    <div>
      <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
        {label}{required && <span className="ml-0.5 text-rose-500">*</span>}
      </label>
      <input type={type} value={form[key] as string} onChange={e => set(key, e.target.value)}
        className={cn("w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B] dark:bg-slate-800 dark:text-slate-100",
          errors[key] ? "border-rose-400" : "border-slate-200 dark:border-slate-700")} />
      {errors[key] && <p className="mt-0.5 text-xs text-rose-500">{errors[key]}</p>}
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="relative w-full max-w-lg rounded-2xl bg-white shadow-xl dark:bg-slate-900 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 p-5 dark:border-slate-700">
          <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">{isEdit ? "Edit Lead" : "Add Lead"}</h2>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-700"><X className="h-4 w-4 text-slate-500" /></button>
        </div>
        <div className="grid grid-cols-2 gap-4 p-5">
          {inp("Client Name", "clientName", true)}
          <div>
            {inp("Client Number", "clientNumber", true)}
            {dupLead && (
              <div className="mt-1.5 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 dark:border-amber-900/40 dark:bg-amber-900/20">
                <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">Duplicate:</span>
                <span className="text-xs text-amber-700 dark:text-amber-400">{dupLead.clientName} · {dupLead.status}</span>
              </div>
            )}
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Interest Type<span className="ml-0.5 text-rose-500">*</span></label>
            <select value={form.interestType} onChange={e => set("interestType", e.target.value)}
              className={cn("w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B] dark:bg-slate-800 dark:text-slate-100", errors.interestType ? "border-rose-400" : "border-slate-200 dark:border-slate-700")}>
              <option value="">Select…</option>
              {LEAD_INTEREST_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            {errors.interestType && <p className="mt-0.5 text-xs text-rose-500">{errors.interestType}</p>}
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Source</label>
            <select value={form.source} onChange={e => set("source", e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
              <option value="">Select…</option>
              {LEAD_SOURCES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Interest Details</label>
            <textarea rows={2} value={form.interestDetails} onChange={e => set("interestDetails", e.target.value)}
              className="w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
          </div>
          {inp("Project", "project")}
          {inp("Unit Type", "unitType")}
          {inp("Budget", "budget", true)}
          {inp("Lead Date", "leadDate", false, "date")}
          <div className="col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Notes</label>
            <textarea rows={2} value={form.notes} onChange={e => set("notes", e.target.value)}
              className="w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
          </div>
        </div>
        {!isEdit && (
          <div className="border-t border-slate-100 px-5 py-3 dark:border-slate-700">
            <p className="text-xs text-slate-400">
              Submitting as <span className="font-medium text-slate-600 dark:text-slate-300">{identity.employeeName}</span>
              {" · "}<span className="font-medium text-[#0B4F4B] dark:text-[#8FD4C6]">{identity.team}</span>
            </p>
          </div>
        )}
        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4 dark:border-slate-700">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} className="bg-[#0B4F4B] hover:bg-[#093E3B] text-white">{isEdit ? "Save Changes" : "Save Lead"}</Button>
        </div>
      </div>
    </div>
  );
}

// ── CSV import modal ──────────────────────────────────────────────────────────
type CsvImportResult = {
  imported: number;
  failedRows: { rowNum: number; missing: string[] }[];
  duplicateRows: { rowNum: number; existingName: string }[];
};

function CsvImportModal({ identity, onDone, onClose }: { identity: LeadsIdentity; onDone: () => void; onClose: () => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [result, setResult] = useState<CsvImportResult | null>(null);
  const [err, setErr] = useState("");
  function handleFile(file: File) {
    setErr(""); setRows([]); setResult(null);
    const reader = new FileReader();
    reader.onload = e => {
      const parsed = parseCsv(e.target?.result as string);
      if (!parsed.length) { setErr("No valid rows found."); return; }
      setRows(parsed);
    };
    reader.readAsText(file);
  }
  function confirmImport() {
    const leads = rows.map(r => ({
      clientName: (r["Client Name"] || "").trim(), clientNumber: (r["Client Number"] || "").trim(),
      interestType: (r["Interest Type"] || "Not Specified") as LeadInterestType,
      interestDetails: (r["Interest Details"] || "").trim(), budget: (r["Budget"] || "").trim(),
      source: (r["Source"] || "Other") as LeadSource, notes: (r["Notes"] || "").trim(),
      leadDate: r["Lead Date"] || todayStr(), channel: identity.team,
      submittedById: identity.employeeId, submittedByName: identity.employeeName,
    }));
    const failedRows: CsvImportResult["failedRows"] = [];
    const valid = leads.filter((l, i) => {
      const missing: string[] = [];
      if (!l.clientName) missing.push("Client Name");
      if (!l.clientNumber) missing.push("Client Number");
      if (missing.length > 0) { failedRows.push({ rowNum: i + 2, missing }); return false; }
      return true;
    });
    const { imported, duplicates } = importLeads(valid);
    setResult({ imported, failedRows, duplicateRows: duplicates });
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="relative w-full max-w-2xl rounded-2xl bg-white shadow-xl dark:bg-slate-900 max-h-[90vh] overflow-hidden flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 p-5 dark:border-slate-700">
          <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100">Import Leads from CSV</h2>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-700"><X className="h-4 w-4 text-slate-500" /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-5">
          {result ? (
            <div className="flex flex-col items-center gap-4 py-8">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100">
                <Check className="h-7 w-7 text-emerald-600" />
              </div>
              <p className="text-center text-slate-700 dark:text-slate-200">
                <span className="text-xl font-bold text-emerald-600">{result.imported}</span> imported
                {(result.failedRows.length + result.duplicateRows.length) > 0 && (
                  <> · <span className="text-rose-500">{result.failedRows.length + result.duplicateRows.length} skipped</span></>
                )}
              </p>
              {result.failedRows.length > 0 && (
                <div className="w-full rounded-xl border border-rose-100 bg-rose-50 p-3 dark:border-rose-900/30 dark:bg-rose-900/10">
                  <p className="mb-2 text-xs font-semibold text-rose-600 dark:text-rose-400">Skipped — missing required fields:</p>
                  <div className="space-y-1">
                    {result.failedRows.map(fr => (
                      <p key={fr.rowNum} className="text-xs text-rose-600 dark:text-rose-400">
                        Row {fr.rowNum}: missing {fr.missing.join(", ")}
                      </p>
                    ))}
                  </div>
                </div>
              )}
              {result.duplicateRows.length > 0 && (
                <div className="w-full rounded-xl border border-amber-100 bg-amber-50 p-3 dark:border-amber-900/30 dark:bg-amber-900/10">
                  <p className="mb-2 text-xs font-semibold text-amber-700 dark:text-amber-400">Skipped — duplicate phone numbers:</p>
                  <div className="space-y-1">
                    {result.duplicateRows.map(dr => (
                      <p key={dr.rowNum} className="text-xs text-amber-700 dark:text-amber-400">
                        Row {dr.rowNum}: number already exists as &quot;{dr.existingName}&quot;
                      </p>
                    ))}
                  </div>
                </div>
              )}
              <Button onClick={() => { onDone(); onClose(); }} className="bg-[#0B4F4B] hover:bg-[#093E3B] text-white">Done</Button>
            </div>
          ) : (
            <>
              <div className="mb-4 flex items-center gap-3">
                <button onClick={downloadCsvTemplate} className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300">
                  <Download className="h-4 w-4" /> Download template
                </button>
                <button onClick={() => fileRef.current?.click()} className="flex items-center gap-1.5 rounded-lg bg-[#0B4F4B] px-3 py-2 text-sm text-white hover:bg-[#093E3B]">
                  <Upload className="h-4 w-4" /> Choose CSV file
                </button>
                <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
              </div>
              {err && <p className="mb-3 text-sm text-rose-500">{err}</p>}
              {rows.length > 0 && (
                <>
                  <p className="mb-2 text-sm text-slate-500">{rows.length} row{rows.length !== 1 && "s"} found:</p>
                  <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-700">
                    <table className="min-w-full text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800">
                        <tr>{["Client Name","Client Number","Interest Type","Budget","Source"].map(h => <th key={h} className="px-3 py-2 text-left font-medium text-slate-500 whitespace-nowrap">{h}</th>)}</tr>
                      </thead>
                      <tbody>{rows.slice(0, 10).map((r, i) => {
                        const missing = !r["Client Name"] || !r["Client Number"];
                        return (<tr key={i} className={cn("border-t border-slate-100 dark:border-slate-700", missing && "bg-rose-50 dark:bg-rose-900/20")}>
                          <td className="px-3 py-1.5">{r["Client Name"] || <span className="text-rose-400">missing</span>}</td>
                          <td className="px-3 py-1.5">{r["Client Number"] || <span className="text-rose-400">missing</span>}</td>
                          <td className="px-3 py-1.5">{r["Interest Type"] || "—"}</td>
                          <td className="px-3 py-1.5">{r["Budget"] || "—"}</td>
                          <td className="px-3 py-1.5">{r["Source"] || "—"}</td>
                        </tr>);
                      })}</tbody>
                    </table>
                  </div>
                </>
              )}
            </>
          )}
        </div>
        {!result && rows.length > 0 && (
          <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4 dark:border-slate-700">
            <Button variant="outline" onClick={onClose}>Cancel</Button>
            <Button onClick={confirmImport} className="bg-[#0B4F4B] hover:bg-[#093E3B] text-white">Import {rows.length} leads</Button>
          </div>
        )}
      </div>
    </div>
  );
}

// ── assign modal ──────────────────────────────────────────────────────────────
function avatarColor(name: string) {
  const palette = ["bg-teal-600","bg-sky-600","bg-violet-600","bg-amber-600","bg-rose-600","bg-emerald-600","bg-cyan-600","bg-indigo-600"];
  return palette[(name.charCodeAt(0) + (name.charCodeAt(1) || 0)) % palette.length];
}
function initials(name: string) {
  return name.split(" ").map(p => p[0]).join("").slice(0, 2).toUpperCase();
}

function AssignModal({ lead, identity, onDone, onClose }: { lead: Lead; identity: LeadsIdentity; onDone: () => void; onClose: () => void }) {
  const [toId, setToId]           = useState("");
  const [roleFilter, setRoleFilter] = useState("All");
  const [searchQ, setSearchQ]     = useState("");
  const [assignMode, setAssignMode] = useState<"fresh" | "same">("fresh");
  const [doClearHistory, setDoClearHistory] = useState(false);

  const isReassign = !!lead.assignedToId;
  const roles = ["All", ...Array.from(new Set(employees.filter(e => e.status !== "Inactive").map(e => e.role))).sort()];
  const pool = employees
    .filter(e => e.status !== "Inactive")
    .filter(e => roleFilter === "All" || e.role === roleFilter)
    .filter(e => !searchQ || e.name.toLowerCase().includes(searchQ.toLowerCase()) || e.role.toLowerCase().includes(searchQ.toLowerCase()));

  function handleAssign() {
    const emp = employees.find(e => e.id === toId);
    if (!emp) return;
    assignLead(lead.id, emp.id, emp.name, identity.employeeId, identity.employeeName);
    if (assignMode === "fresh") updateLead(lead.id, { status: "Fresh" });
    if (doClearHistory) clearLeadActions(lead.id);
    onDone(); onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="flex w-full max-w-lg flex-col rounded-2xl bg-white shadow-2xl dark:bg-slate-900 max-h-[90vh] overflow-hidden" onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-700">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F5F8F7] dark:bg-[#0B2927]">
            <UserPlus className="h-4 w-4 text-[#0B4F4B] dark:text-[#8FD4C6]" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{isReassign ? "Re-Assign Lead" : "Assign Lead"}</p>
            <p className="text-xs text-slate-400 truncate">{lead.clientName} · {shownPhone(identity.employeeRole, lead.clientNumber)}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-700">
            <X className="h-4 w-4 text-slate-400" />
          </button>
        </div>

        {/* Filters */}
        <div className="grid grid-cols-2 gap-3 border-b border-slate-100 p-4 dark:border-slate-700">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">Filter By Role</label>
            <select value={roleFilter} onChange={e => setRoleFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/30">
              {roles.map(r => <option key={r}>{r}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-500 dark:text-slate-400">Assign To</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input value={searchQ} onChange={e => setSearchQ(e.target.value)}
                placeholder="Search in team members"
                className="w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-700 placeholder-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/30" />
            </div>
          </div>
        </div>

        {/* Employee list */}
        <div className="flex-1 overflow-y-auto px-2 py-2">
          {pool.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-400">No team members found</p>
          ) : pool.map(emp => (
            <button key={emp.id} onClick={() => setToId(emp.id)}
              className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
                toId === emp.id ? "bg-[#F5F8F7] dark:bg-[#0B2927]/50" : "hover:bg-slate-50 dark:hover:bg-slate-800/50")}>
              <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white", avatarColor(emp.name))}>
                {initials(emp.name)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{emp.name}</p>
                <p className="text-xs font-medium text-[#0B4F4B] dark:text-[#8FD4C6]">{emp.role}</p>
              </div>
              <div className={cn("h-4 w-4 shrink-0 rounded-full border-2 transition-all",
                toId === emp.id ? "border-[#0B4F4B] bg-[#0B4F4B] dark:border-[#8FD4C6] dark:bg-[#8FD4C6]" : "border-slate-200 dark:border-slate-600")} />
            </button>
          ))}
        </div>

        {/* Assign mode + actions */}
        <div className="border-t border-slate-100 p-4 space-y-3 dark:border-slate-700">
          <div>
            <p className="mb-2 text-xs font-semibold text-slate-500 dark:text-slate-400">Assign With</p>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setAssignMode("fresh")}
                className={cn("rounded-xl px-4 py-2 text-sm font-semibold transition", assignMode === "fresh" ? "bg-[#0B4F4B] text-white shadow-sm" : "border border-slate-200 text-slate-500 hover:border-[#0B4F4B] hover:text-[#0B4F4B] dark:border-slate-700 dark:text-slate-400")}>
                Fresh
              </button>
              <button onClick={() => setAssignMode("same")}
                className={cn("rounded-xl px-4 py-2 text-sm font-semibold transition", assignMode === "same" ? "bg-[#0B4F4B] text-white shadow-sm" : "border border-slate-200 text-slate-500 hover:border-[#0B4F4B] hover:text-[#0B4F4B] dark:border-slate-700 dark:text-slate-400")}>
                Same Stage
              </button>
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
            <input type="checkbox" checked={doClearHistory} onChange={e => setDoClearHistory(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-[#0B4F4B]" />
            Clear History
          </label>
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
            <Button size="sm" disabled={!toId} onClick={handleAssign} className="bg-[#0B4F4B] hover:bg-[#093E3B] text-white">
              {isReassign ? "Re-Assign" : "Assign"}
            </Button>
          </div>
        </div>

      </div>
    </div>
  );
}

// ── bulk assign modal ─────────────────────────────────────────────────────────
function BulkAssignModal({ leadIds, identity, onDone, onClose }: { leadIds: string[]; identity: LeadsIdentity; onDone: () => void; onClose: () => void }) {
  const [toId, setToId] = useState("");
  const assignable = employees.filter(e => e.status !== "Inactive");
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
        <h3 className="mb-1 text-sm font-semibold text-slate-800 dark:text-slate-100">Bulk Assign</h3>
        <p className="mb-1 text-xs text-slate-500">Assigning {leadIds.length} lead{leadIds.length !== 1 ? "s" : ""} to a single employee</p>
        <p className="mb-4 text-xs text-amber-600 dark:text-amber-400">Fresh leads will advance to New. All other statuses (Contacted, Qualified, Won) are preserved.</p>
        <select value={toId} onChange={e => setToId(e.target.value)}
          className="mb-4 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
          <option value="">Select employee…</option>
          {assignable.map(e => <option key={e.id} value={e.id}>{e.name} — {e.role}</option>)}
        </select>
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" disabled={!toId} onClick={() => {
            const emp = employees.find(e => e.id === toId);
            if (emp) {
              leadIds.forEach(id => assignLead(id, emp.id, emp.name, identity.employeeId, identity.employeeName));
              onDone();
              onClose();
            }
          }} className="bg-[#0B4F4B] hover:bg-[#093E3B] text-white">
            Assign {leadIds.length} lead{leadIds.length !== 1 ? "s" : ""}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── add action modal ──────────────────────────────────────────────────────────
const ACTION_TYPE_META: Record<LeadActionType, { Icon: React.ElementType; desc: string; autoAnswered: boolean }> = {
  "No Answer":            { Icon: PhoneOff,     desc: "Client didn't pick up",          autoAnswered: false },
  "No Answer At All":     { Icon: PhoneOff,     desc: "No response on any channel",     autoAnswered: false },
  "Follow up":            { Icon: Phone,        desc: "Called — client responded",      autoAnswered: true  },
  "Follow up to meeting": { Icon: CalendarDays, desc: "Client confirmed meeting",       autoAnswered: true  },
  "Rotation Fresh Leads": { Icon: RefreshCw,    desc: "Rotate to new leads pool",       autoAnswered: false },
  "Meeting":              { Icon: Users,        desc: "Held client meeting",            autoAnswered: true  },
};

function AddActionModal({ lead, identity, onDone, onClose, onFirstAction }: { lead: Lead; identity: LeadsIdentity; onDone: () => void; onClose: () => void; onFirstAction?: () => void }) {
  const [actionType, setActionType] = useState<LeadActionType | "">("");
  const [answered, setAnswered]     = useState(false);
  const [stageDate, setStageDate]   = useState("");
  const [comment, setComment]       = useState("");
  const [errors, setErrors]         = useState<Record<string, string>>({});

  // Meeting-specific fields (shown when actionType === "Meeting")
  const [mtgDate, setMtgDate]         = useState(todayISO());
  const [mtgTime, setMtgTime]         = useState("10:00");
  const [mtgZone, setMtgZone]         = useState("");
  const [mtgLocation, setMtgLocation] = useState("");
  const [mtgProject, setMtgProject]   = useState(lead.project || "");

  // Rotation-specific: which rep to hand the lead off to
  const [rotateToId, setRotateToId] = useState("");

  const isMeeting  = actionType === "Meeting";
  const isRotation = actionType === "Rotation Fresh Leads";

  // Eligible rotation targets: active Brokers/Sales Managers other than the current holder
  const rotationTargets = employees.filter(e =>
    e.status !== "Inactive" &&
    (e.role === "Broker" || e.role === "Sales Manager") &&
    e.id !== lead.assignedToId &&
    e.id !== identity.employeeId,
  );

  function pickType(t: LeadActionType) {
    setActionType(t);
    setAnswered(ACTION_TYPE_META[t].autoAnswered);
    setErrors(p => ({ ...p, actionType: "" }));
  }

  function quickDate(offsetH: number, atNine?: boolean) {
    const now = new Date();
    if (atNine) { now.setDate(now.getDate() + offsetH); now.setHours(9, 0, 0, 0); }
    else now.setHours(now.getHours() + offsetH);
    setStageDate(now.toISOString().slice(0, 16));
    setErrors(p => ({ ...p, stageDate: "" }));
  }

  function save() {
    const e: Record<string, string> = {};
    if (!actionType) e.actionType = "Select an action type";
    if (isMeeting) {
      if (!mtgDate)             e.mtgDate     = "Set a meeting date";
      if (!mtgZone.trim())      e.mtgZone     = "Enter zone / area";
      if (!mtgLocation.trim())  e.mtgLocation = "Enter meeting location";
    } else if (isRotation) {
      if (!rotateToId) e.rotateTo = "Select a team member to rotate the lead to";
    } else {
      if (!stageDate)      e.stageDate = "Set a next-action date";
    }
    if (!comment.trim()) e.comment = "Add a comment";
    if (Object.keys(e).length) { setErrors(e); return; }

    const actionStageDate = isMeeting
      ? new Date(`${mtgDate}T${mtgTime}`).toISOString()
      : isRotation
        ? new Date().toISOString()
        : new Date(stageDate).toISOString();

    if (isMeeting) {
      addVisit({
        employeeName: identity.employeeName, employeeRole: identity.employeeRole,
        clientName: lead.clientName, clientNumber: lead.clientNumber,
        date: mtgDate, time: mtgTime, zone: mtgZone,
        projectName: mtgProject, meetingLocation: mtgLocation,
        notes: comment.trim(), leadId: lead.id,
      });
    }

    const isFirst = getLeadActions(lead.id).length === 0;

    addAction({
      leadId: lead.id, actionType: actionType as LeadActionType,
      stageDate: actionStageDate, answered, comment: comment.trim(),
      createdById: identity.employeeId, createdByName: identity.employeeName,
    });
    // Clear urgent highlight once broker records their first action
    if (lead.assignmentUrgent) updateLead(lead.id, { assignmentUrgent: undefined, assignmentViewed: undefined });

    if (isRotation) {
      const target = rotationTargets.find(r => r.id === rotateToId);
      if (target) {
        assignLead(lead.id, target.id, target.name, identity.employeeId, identity.employeeName);
      }
    }

    onDone();
    if (isFirst) onFirstAction?.();
    onClose();
  }

  const selectedMeta = actionType ? ACTION_TYPE_META[actionType] : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="flex w-full max-w-lg flex-col rounded-2xl bg-white shadow-2xl dark:bg-slate-900 max-h-[90vh] overflow-hidden" onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-700">
          <div>
            <h3 className="text-base font-semibold text-slate-800 dark:text-slate-100">
              {isMeeting ? "Log Meeting" : "Log Action"}
            </h3>
            <p className="mt-0.5 text-xs text-slate-400">{lead.clientName} · {shownPhone(identity.employeeRole, lead.clientNumber)}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-700">
            <X className="h-4 w-4 text-slate-400" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="flex flex-col gap-5 p-5">

            {/* Action type grid */}
            <div>
              <label className="mb-2 block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                Action Type <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(Object.entries(ACTION_TYPE_META) as [LeadActionType, typeof ACTION_TYPE_META[LeadActionType]][]).map(([type, meta]) => {
                  const sel = actionType === type;
                  return (
                    <button key={type} onClick={() => pickType(type)}
                      className={cn(
                        "flex items-center gap-3 rounded-xl border p-3 text-left transition-all",
                        sel
                          ? "border-[#0B4F4B] bg-[#F5F8F7] shadow-sm dark:border-[#8FD4C6] dark:bg-[#0B2927]/50"
                          : "border-slate-200 hover:border-[#DCE9E6] hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                      )}>
                      <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors",
                        sel ? "bg-[#0B4F4B] dark:bg-[#8FD4C6]" : "bg-slate-100 dark:bg-slate-700")}>
                        <meta.Icon className={cn("h-4 w-4", sel ? "text-white dark:text-[#0B2927]" : "text-slate-500 dark:text-slate-300")} />
                      </div>
                      <div className="min-w-0">
                        <p className={cn("text-xs font-semibold leading-tight", sel ? "text-[#0B4F4B] dark:text-[#8FD4C6]" : "text-slate-700 dark:text-slate-200")}>{type}</p>
                        <p className="mt-0.5 text-[10px] text-slate-400 leading-tight">{meta.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
              {errors.actionType && <p className="mt-1.5 text-xs text-rose-500">{errors.actionType}</p>}
            </div>

            {/* Answered — hidden for Meeting (always answered) */}
            {actionType && !isMeeting && (
              <div className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
                <div>
                  <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">Client answered?</p>
                  <p className="text-[10px] text-slate-400">{answered ? "Yes — client responded" : "No — no response received"}</p>
                </div>
                <button onClick={() => setAnswered(!answered)}
                  className={cn("relative h-6 w-11 rounded-full transition-colors", answered ? "bg-[#0B4F4B]" : "bg-slate-300 dark:bg-slate-600")}>
                  <span className={cn("absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform", answered && "translate-x-5")} />
                </button>
              </div>
            )}

            {/* Meeting fields — shown only when Meeting is selected */}
            {isMeeting && (
              <div className="flex flex-col gap-4 rounded-xl border border-[#DCE9E6] bg-[#F5F8F7] p-4 dark:border-slate-700 dark:bg-slate-800/50">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#0B4F4B] dark:text-[#8FD4C6]">Meeting Details</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Date <span className="text-rose-500">*</span></label>
                    <input type="date" value={mtgDate} onChange={e => { setMtgDate(e.target.value); setErrors(p => ({ ...p, mtgDate: "" })); }}
                      className={cn("w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/30 dark:bg-slate-800 dark:text-slate-100",
                        errors.mtgDate ? "border-rose-400" : "border-slate-200 dark:border-slate-700")} />
                    {errors.mtgDate && <p className="mt-1 text-[11px] text-rose-500">{errors.mtgDate}</p>}
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Time</label>
                    <input type="time" value={mtgTime} onChange={e => setMtgTime(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Zone / Area <span className="text-rose-500">*</span></label>
                  <input value={mtgZone} onChange={e => { setMtgZone(e.target.value); setErrors(p => ({ ...p, mtgZone: "" })); }}
                    placeholder="e.g. New Cairo, 6th of October"
                    className={cn("w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/30 dark:bg-slate-800 dark:text-slate-100",
                      errors.mtgZone ? "border-rose-400" : "border-slate-200 dark:border-slate-700")} />
                  {errors.mtgZone && <p className="mt-1 text-[11px] text-rose-500">{errors.mtgZone}</p>}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Meeting Location <span className="text-rose-500">*</span></label>
                  <input value={mtgLocation} onChange={e => { setMtgLocation(e.target.value); setErrors(p => ({ ...p, mtgLocation: "" })); }}
                    placeholder="Exact address or landmark"
                    className={cn("w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/30 dark:bg-slate-800 dark:text-slate-100",
                      errors.mtgLocation ? "border-rose-400" : "border-slate-200 dark:border-slate-700")} />
                  {errors.mtgLocation && <p className="mt-1 text-[11px] text-rose-500">{errors.mtgLocation}</p>}
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Project</label>
                  <input value={mtgProject} onChange={e => setMtgProject(e.target.value)}
                    placeholder="Project shown to client"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
                </div>
              </div>
            )}

            {/* Rotation target — shown when Rotation Fresh Leads is selected */}
            {isRotation && (
              <div className="flex flex-col gap-3 rounded-xl border border-[#DCE9E6] bg-[#F5F8F7] p-4 dark:border-slate-700 dark:bg-slate-800/50">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#0B4F4B] dark:text-[#8FD4C6]">Rotate To</p>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500 dark:text-slate-400">Team member <span className="text-rose-500">*</span></label>
                  <select value={rotateToId}
                    onChange={e => { setRotateToId(e.target.value); setErrors(p => ({ ...p, rotateTo: "" })); }}
                    className={cn("w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/30 dark:bg-slate-800 dark:text-slate-100",
                      errors.rotateTo ? "border-rose-400" : "border-slate-200 dark:border-slate-700")}>
                    <option value="">Select team member…</option>
                    {rotationTargets.map(r => (
                      <option key={r.id} value={r.id}>{r.name} — {r.role}</option>
                    ))}
                  </select>
                  {errors.rotateTo && <p className="mt-1 text-[11px] text-rose-500">{errors.rotateTo}</p>}
                  {rotationTargets.length === 0 && (
                    <p className="mt-1 text-[11px] text-slate-400">No eligible team members to rotate to.</p>
                  )}
                </div>
                <p className="text-[11px] text-slate-400 dark:text-slate-500">
                  The lead will be reassigned to this team member immediately.
                </p>
              </div>
            )}

            {/* Next action date — only for non-meeting, non-rotation actions */}
            {!isMeeting && !isRotation && actionType && (
              <div>
                <label className="mb-2 block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                  Next Action Date <span className="text-rose-500">*</span>
                </label>
                <input type="datetime-local" value={stageDate}
                  onChange={e => { setStageDate(e.target.value); setErrors(p => ({ ...p, stageDate: "" })); }}
                  className={cn("w-full rounded-xl border px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/30 dark:bg-slate-800 dark:text-slate-100",
                    errors.stageDate ? "border-rose-400" : "border-slate-200 dark:border-slate-700")} />
                {errors.stageDate && <p className="mt-1 text-xs text-rose-500">{errors.stageDate}</p>}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {([["In 1 hour", 1, false], ["In 2 hours", 2, false], ["Tomorrow 9am", 1, true], ["Next week", 7, true]] as [string, number, boolean][]).map(([l, h, nine]) => (
                    <button key={l} onClick={() => quickDate(h, nine)}
                      className="rounded-full border border-[#DCE9E6] bg-[#F5F8F7] px-3 py-1 text-xs font-medium text-[#0B4F4B] hover:bg-[#E8F3F1] dark:border-slate-700 dark:bg-slate-800 dark:text-[#8FD4C6] dark:hover:bg-slate-700">{l}</button>
                  ))}
                </div>
              </div>
            )}

            {/* Comment / Outcome */}
            {actionType && (
              <div>
                <label className="mb-2 block text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                  {isMeeting ? "Outcome / Notes" : "Comment"} <span className="text-rose-500">*</span>
                </label>
                <textarea rows={3} value={comment}
                  onChange={e => { setComment(e.target.value); setErrors(p => ({ ...p, comment: "" })); }}
                  placeholder={isMeeting ? "e.g. client interested, showed unit A3, follow-up call scheduled…" : (selectedMeta ? `e.g. ${selectedMeta.desc.toLowerCase()}…` : "Write your comment…")}
                  className={cn("w-full resize-none rounded-xl border px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/30 dark:bg-slate-800 dark:text-slate-100 dark:placeholder-slate-500",
                    errors.comment ? "border-rose-400" : "border-slate-200 dark:border-slate-700")} />
                {errors.comment && <p className="mt-1 text-xs text-rose-500">{errors.comment}</p>}
              </div>
            )}

          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4 dark:border-slate-700">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} className="bg-[#0B4F4B] hover:bg-[#093E3B] text-white">
            {actionType ? `Log ${actionType}` : "Save Action"}
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── log request modal (from lead) ────────────────────────────────────────────
function LogRequestModal({ lead, identity, onDone, onClose }: { lead: Lead; identity: LeadsIdentity; onDone: () => void; onClose: () => void }) {
  const [form, setForm] = useState({ leadSource: "", budget: lead.budget || "", feedback: "" });
  function set(k: keyof typeof form, v: string) { setForm(p => ({ ...p, [k]: v })); }
  const canSubmit = form.leadSource.trim() && form.budget.trim() && form.feedback.trim();
  function save() {
    if (!canSubmit) return;
    addCRMRequest({
      employeeId: identity.employeeId, employeeName: identity.employeeName,
      date: todayISO(), clientName: lead.clientName, clientNumber: lead.clientNumber,
      leadSource: form.leadSource, budget: form.budget, feedback: form.feedback,
      leadId: lead.id,
    });
    onDone(); onClose();
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-sm rounded-2xl bg-white shadow-xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 p-5 dark:border-slate-700">
          <div>
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Log Client Request</h3>
            <p className="mt-0.5 text-xs text-slate-500">{lead.clientName} · {shownPhone(identity.employeeRole, lead.clientNumber)}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-700"><X className="h-4 w-4 text-slate-400" /></button>
        </div>
        <div className="flex flex-col gap-3 p-5">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Lead Source *</label>
            <input value={form.leadSource} onChange={e => set("leadSource", e.target.value)} placeholder="e.g. Facebook Ad"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Budget *</label>
            <input value={form.budget} onChange={e => set("budget", e.target.value)} placeholder="e.g. 3,500,000 EGP"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Feedback / Notes *</label>
            <textarea rows={3} value={form.feedback} onChange={e => set("feedback", e.target.value)} placeholder="Client requirements, unit preferences…"
              className="w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4 dark:border-slate-700">
          <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" disabled={!canSubmit} onClick={save} className="bg-[#0B4F4B] hover:bg-[#093E3B] text-white">Log Request</Button>
        </div>
      </div>
    </div>
  );
}

// ── log meeting modal (from lead) ─────────────────────────────────────────────
function LogMeetingModal({ lead, identity, onDone, onClose }: { lead: Lead; identity: LeadsIdentity; onDone: () => void; onClose: () => void }) {
  const [form, setForm] = useState({ date: todayISO(), time: "10:00", zone: "", projectName: lead.project || "", meetingLocation: "", notes: "" });
  function set(k: keyof typeof form, v: string) { setForm(p => ({ ...p, [k]: v })); }
  const canSubmit = form.date && form.zone.trim() && form.meetingLocation.trim();
  function save() {
    if (!canSubmit) return;
    addVisit({
      employeeName: identity.employeeName, employeeRole: identity.employeeRole,
      clientName: lead.clientName, clientNumber: lead.clientNumber,
      date: form.date, time: form.time, zone: form.zone,
      projectName: form.projectName, meetingLocation: form.meetingLocation,
      notes: form.notes, leadId: lead.id,
    });
    onDone(); onClose();
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-sm rounded-2xl bg-white shadow-xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 p-5 dark:border-slate-700">
          <div>
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Schedule Meeting</h3>
            <p className="mt-0.5 text-xs text-slate-500">{lead.clientName} · {shownPhone(identity.employeeRole, lead.clientNumber)}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-700"><X className="h-4 w-4 text-slate-400" /></button>
        </div>
        <div className="flex flex-col gap-3 p-5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Date *</label>
              <input type="date" value={form.date} onChange={e => set("date", e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Time</label>
              <input type="time" value={form.time} onChange={e => set("time", e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Zone / Area *</label>
            <input value={form.zone} onChange={e => set("zone", e.target.value)} placeholder="e.g. New Cairo, 6th of October"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Meeting Location *</label>
            <input value={form.meetingLocation} onChange={e => set("meetingLocation", e.target.value)} placeholder="Exact address or landmark"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Project</label>
            <input value={form.projectName} onChange={e => set("projectName", e.target.value)} placeholder="Project name"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">Notes</label>
            <textarea rows={2} value={form.notes} onChange={e => set("notes", e.target.value)}
              className="w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-4 dark:border-slate-700">
          <Button variant="outline" size="sm" onClick={onClose}>Cancel</Button>
          <Button size="sm" disabled={!canSubmit} onClick={save} className="bg-[#0B4F4B] hover:bg-[#093E3B] text-white">Schedule</Button>
        </div>
      </div>
    </div>
  );
}

// ── lead rating note helpers ──────────────────────────────────────────────────
function isLRNote(c: string) { return c.startsWith("[LR]") || c.startsWith("[LR:"); }
function parseLRNote(c: string): { stars: number; text: string } {
  const m = c.match(/^\[LR:(\d)\]([\s\S]*)/);
  if (m) return { stars: parseInt(m[1]), text: m[2] };
  return { stars: 0, text: c.replace(/^\[LR\]/, "") }; // legacy format
}

// ── lead detail panel ─────────────────────────────────────────────────────────
type DetailTab = "info" | "comments" | "timeline" | "feedback" | "linked";

function LeadDetail({ lead, identity, onBack, onRefresh }: {
  lead: Lead; identity: LeadsIdentity; onBack: () => void; onRefresh: () => void;
}) {
  const [tab, setTab]         = useState<DetailTab>(identity.isMarketing ? "feedback" : "info");
  const [actions, setActions]           = useState<LeadAction[]>([]);
  const [stageChanges, setStageChanges] = useState<StageChange[]>([]);
  const [linkedReqs, setLinkedReqs] = useState<CRMRequest[]>([]);
  const [linkedMtgs, setLinkedMtgs] = useState<VisitRequest[]>([]);
  const [showAction, setShowAction]       = useState(false);
  const [showAssign, setShowAssign]       = useState(false);
  const [showEdit, setShowEdit]           = useState(false);
  const [showLogRequest, setShowLogRequest]     = useState(false);
  const [showLogMeeting, setShowLogMeeting]     = useState(false);
  const [showCreateDeal, setShowCreateDeal]     = useState(false);
  const [replyTo, setReplyTo]       = useState<string | null>(null);
  const [replyText, setReplyText]   = useState("");
  const [noteText, setNoteText]     = useState("");
  const [notes, setNotes]           = useState<LeadNote[]>([]);
  const [menuOpen, setMenuOpen]     = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [ratingStars, setRatingStars] = useState(0);
  const [ratingNote, setRatingNote]   = useState("");
  const [ratingError, setRatingError] = useState("");

  useEffect(() => {
    setActions(getLeadActions(lead.id));
    setStageChanges(loadStageChanges(lead.id));
    setNotes(loadLeadNotes(lead.id));
    setLinkedReqs(loadCRMRequests().filter(r => r.leadId === lead.id));
    setLinkedMtgs(loadRequests().visits.filter(v => v.leadId === lead.id));
  }, [lead.id]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (showAction) { setShowAction(false); return; }
      if (showAssign) { setShowAssign(false); return; }
      if (showEdit) { setShowEdit(false); return; }
      if (showLogRequest) { setShowLogRequest(false); return; }
      if (showLogMeeting) { setShowLogMeeting(false); return; }
      if (showCreateDeal) { setShowCreateDeal(false); return; }
      if (replyTo) { setReplyTo(null); return; }
      if (menuOpen) { setMenuOpen(false); return; }
      if (statusOpen) { setStatusOpen(false); return; }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [showAction, showAssign, showEdit, showLogRequest, showLogMeeting, showCreateDeal, replyTo, menuOpen, statusOpen]);

  function refresh() {
    setActions(getLeadActions(lead.id));
    setStageChanges(loadStageChanges(lead.id));
    setNotes(loadLeadNotes(lead.id));
    setLinkedReqs(loadCRMRequests().filter(r => r.leadId === lead.id));
    setLinkedMtgs(loadRequests().visits.filter(v => v.leadId === lead.id));
    onRefresh();
  }

  function submitReply(actionId: string) {
    if (!replyText.trim()) return;
    addReply(actionId, { comment: replyText.trim(), createdById: identity.employeeId, createdByName: identity.employeeName });
    setReplyText(""); setReplyTo(null); refresh();
  }

  function submitNote() {
    if (!noteText.trim()) return;
    addLeadNote({ leadId: lead.id, comment: noteText.trim(), createdById: identity.employeeId, createdByName: identity.employeeName });
    if (lead.assignmentUrgent) updateLead(lead.id, { assignmentUrgent: undefined, assignmentViewed: undefined });
    setNoteText(""); refresh();
  }

  const linkedCount = linkedReqs.length + linkedMtgs.length;

  const myRatingNote = notes.find(n => isLRNote(n.comment) && n.createdById === identity.employeeId);
  const hasCurrentUserRated = !!myRatingNote;

  // Pre-fill rating form from existing note when notes load
  const myRatingNoteId = myRatingNote?.id ?? null;
  useEffect(() => {
    if (myRatingNote) {
      const { stars, text } = parseLRNote(myRatingNote.comment);
      if (stars > 0) setRatingStars(stars);
      if (text) setRatingNote(text);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myRatingNoteId]);

  // Aggregate star display: average of all [LR:N] notes (read-only header display)
  const lrStarNotes = notes.filter(n => isLRNote(n.comment) && parseLRNote(n.comment).stars > 0);
  const avgDisplayStars = lrStarNotes.length > 0
    ? Math.round(lrStarNotes.reduce((s, n) => s + parseLRNote(n.comment).stars, 0) / lrStarNotes.length)
    : (lead.starRating || 0);

  const canSeeLeadControl = !identity.isMarketing;
  const canSeeRating      = hasPermission(identity.employeeRole, "view_lead_rating");
  const canSeeTimeline    = hasPermission(identity.employeeRole, "view_lead_timeline");

  const allTabs = [
    { key: "info"     as DetailTab, label: "Lead Info",          alert: false, hidden: !canSeeLeadControl },
    { key: "comments" as DetailTab, label: "Comments",           alert: false, hidden: !canSeeLeadControl },
    { key: "linked"   as DetailTab, label: `Requests & Meetings${linkedCount > 0 ? ` (${linkedCount})` : ""}`, alert: false, hidden: !canSeeLeadControl },
    { key: "feedback" as DetailTab, label: "Lead Rating",        alert: canSeeRating && actions.length > 0 && !hasCurrentUserRated, hidden: !canSeeRating },
    { key: "timeline" as DetailTab, label: "Timeline Log",       alert: false, hidden: !canSeeTimeline },
  ];
  const tabs = allTabs.filter(t => !t.hidden);

  return (
    <div>
      {/* header */}
      <div className="mb-4 rounded-2xl border border-[#DCE9E6] bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
        {/* top row: back + client info + status + three-dots */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <button onClick={onBack} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700">
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">{lead.clientName || "Unknown"}</h2>
                {canSeeFullLeadPhone(identity.employeeRole) ? (<>
                <a href={`tel:${lead.clientNumber}`} onClick={e => e.stopPropagation()}
                  className="flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 hover:bg-[#E8F5F0] hover:text-[#0B4F4B] dark:bg-slate-700 dark:text-slate-300">
                  <Phone className="h-3 w-3" />{lead.clientNumber}
                </a>
                <a href={`https://wa.me/${toWhatsAppNumber(lead.clientNumber) ?? ""}`} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()}
                  aria-label="Open WhatsApp chat"
                  className="grid h-6 w-6 place-items-center rounded-full bg-emerald-50 text-emerald-600 transition hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-400">
                  <WAIcon />
                </a>
                </>) : (
                  <span className="flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                    <Phone className="h-3 w-3" />{maskPhone(lead.clientNumber)}
                  </span>
                )}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                {/* status dropdown */}
                <div className="relative">
                  <button onClick={() => setStatusOpen(!statusOpen)}
                    className={cn("flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold", STATUS_COLORS[lead.status])}>
                    {lead.status} <ChevronDown className="h-3 w-3" />
                  </button>
                  {statusOpen && (
                    <>
                      <div className="fixed inset-0 z-10" onClick={() => setStatusOpen(false)} />
                      <div className="absolute left-0 top-full z-20 mt-1 w-36 rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-800">
                        {LEAD_STATUSES.map(s => (
                          <button key={s} onClick={() => { updateLeadStatus(lead.id, s, identity.employeeId, identity.employeeName); onRefresh(); setStatusOpen(false); }}
                            className={cn("w-full px-3 py-2 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-700", s === lead.status && "font-semibold text-[#0B4F4B] dark:text-[#8FD4C6]")}>
                            {s}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
                {lead.project && <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-medium text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">{lead.project}</span>}
                {lead.assignedToName && (
                  <span className="flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                    <UserCircle2 className="h-3 w-3" />{lead.assignedToName}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* top-right: action buttons + three dots */}
          <div className="flex items-center gap-2">
            {!identity.isMarketing && (
              <>
                <button onClick={() => setShowAssign(true)}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">
                  <UserPlus className="h-4 w-4" /> Assign
                </button>
                {lead.status === "Won" && dealsAccessFor(identity.employeeRole).canManage && (
                  <button onClick={() => setShowCreateDeal(true)}
                    className="flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400 dark:hover:bg-emerald-900/50">
                    <Handshake className="h-4 w-4" /> Create Deal
                  </button>
                )}
                <button onClick={() => setShowAction(true)}
                  className="flex items-center gap-1.5 rounded-lg bg-[#0B4F4B] px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-[#093E3B]">
                  <Plus className="h-4 w-4" /> Add Action
                </button>
              </>
            )}

          {/* three dots menu */}
          <div className="relative">
            <button onClick={() => setMenuOpen(!menuOpen)}
              className={cn("rounded-lg p-2 transition", menuOpen ? "bg-[#0B4F4B] text-white" : "text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700")}>
              <MoreVertical className="h-4 w-4" />
            </button>
            {menuOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                <div className="absolute right-0 top-full z-20 mt-1 w-44 rounded-xl border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-800">
                  {hasPermission(identity.employeeRole, "manage_all_leads") && (
                  <button onClick={() => { setShowEdit(true); setMenuOpen(false); }}
                    className="w-full px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700">
                    Edit Lead
                  </button>
                  )}
                  <button onClick={() => { setTab("info"); setMenuOpen(false); }}
                    className="w-full px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700">
                    Lead Info
                  </button>
                  <button onClick={() => { setShowLogRequest(true); setMenuOpen(false); }}
                    className="w-full px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700">
                    Log Request
                  </button>
                  <button onClick={() => { setShowLogMeeting(true); setMenuOpen(false); }}
                    className="w-full px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700">
                    Log Meeting
                  </button>
                  <button onClick={() => { setTab("feedback"); setMenuOpen(false); }}
                    className="w-full px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700">
                    Sales Feedback
                  </button>
                  <button onClick={() => { setTab("timeline"); setMenuOpen(false); }}
                    className="w-full px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-700">
                    Timeline Log
                  </button>
                </div>
              </>
            )}
          </div>
          </div>{/* end top-right flex */}
        </div>

        {/* star rating + meta row */}
        <div className="mt-4 flex items-center gap-3 border-t border-slate-100 pt-4 dark:border-slate-700/60">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Lead Rating</p>
          <StarRating value={avgDisplayStars} />
          {avgDisplayStars > 0 && (
            <span className="text-xs text-slate-400 dark:text-slate-500">{["","Poor","Fair","Good","Very Good","Excellent"][avgDisplayStars]}</span>
          )}
          {avgDisplayStars === 0 && <span className="text-xs text-slate-300 dark:text-slate-600 italic">Not rated yet</span>}
        </div>

        {/* structured field grid */}
        <div className="mt-3 grid grid-cols-3 gap-x-6 gap-y-3 sm:grid-cols-6">
          {[
            ...(identity.isFullAccess || identity.isMarketing ? [{ label: "Created", value: fmtDate(lead.createdAt?.slice(0, 10) || lead.leadDate), clickable: false }] : []),
            { label: "Interest",        value: lead.interestType || "—", clickable: false },
            { label: "Unit Type",       value: lead.unitType || "—", clickable: false },
            { label: "Channel",         value: lead.channel || "—", clickable: false },
            { label: "Last Action",     value: lead.lastActionType || "—", clickable: !hasCurrentUserRated && actions.length > 0 },
            { label: "Marketing Agent", value: lead.marketingTeamMember || lead.submittedByName || "—", clickable: false },
          ].map(f => (
            <div key={f.label} onClick={f.clickable ? () => setTab("feedback") : undefined}
              className={f.clickable ? "cursor-pointer group" : ""}>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{f.label}</p>
              <p className={cn("mt-0.5 truncate text-xs font-medium text-slate-700 dark:text-slate-200", f.clickable && "group-hover:text-[#0B4F4B] group-hover:underline dark:group-hover:text-[#8FD4C6]")}>
                {f.value}
                {f.clickable && <span className="ml-1 text-amber-500">·</span>}
              </p>
            </div>
          ))}
        </div>

        {/* rating nudge — shown when actions exist and current user hasn't rated */}
        {actions.length > 0 && !hasCurrentUserRated && (
          <button onClick={() => setTab("feedback")}
            className="mt-3 flex w-full items-center justify-between rounded-lg border border-[#DCE9E6] bg-[#F5F8F7] px-4 py-2.5 text-left transition hover:border-[#0B4F4B]/40 hover:bg-[#EAF4F1] dark:border-slate-700 dark:bg-slate-800/50 dark:hover:bg-slate-800">
            <span className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Star className="h-3.5 w-3.5 text-amber-400" />
              Your rating helps marketing improve lead quality — one rating per salesperson
            </span>
            <span className="text-xs font-semibold text-[#0B4F4B] dark:text-[#8FD4C6]">Rate now →</span>
          </button>
        )}

      </div>

      {/* tabs */}
      <div className="mb-4 flex gap-0.5 overflow-x-auto border-b border-slate-200 dark:border-slate-700 [scrollbar-width:none]">
        {tabs.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={cn("relative shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium transition",
              tab === t.key
                ? "border-[#0B4F4B] text-[#0B4F4B] dark:border-[#8FD4C6] dark:text-[#8FD4C6]"
                : "border-transparent text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-300")}>
            {t.label}
            {t.alert && <span className="absolute right-1.5 top-2 h-1.5 w-1.5 rounded-full bg-amber-400" />}
          </button>
        ))}
      </div>

      {/* tab content */}
      {tab === "info" && (
        <div className="rounded-2xl border border-[#DCE9E6] bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          <h3 className="mb-4 text-sm font-semibold text-slate-800 dark:text-slate-100">Lead Details</h3>
          {/* Assignment banner — shown whenever lead has been assigned */}
          {lead.assignedToName && lead.assignedAt && (
            <div className="mb-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-700/50 dark:bg-amber-900/15">
              <div className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-amber-400">
                <UserPlus className="h-3.5 w-3.5 text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-400">Lead Assigned</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                  {lead.assignedToName}
                  <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                    by {lead.assignedByName || "—"}
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-amber-600 dark:text-amber-400">{fmtDateTime(lead.assignedAt)}</p>
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-x-8 gap-y-4 text-sm">
            {([
              ["Lead Name", lead.clientName || "Unknown"],
              ["Mobile", shownPhone(identity.employeeRole, lead.clientNumber)],
              ["Channel", lead.channel],
              ["Status", lead.status],
              ...(identity.isFullAccess || identity.isMarketing ? [["Creation Date", fmtDateTime(lead.createdAt)] as [string, string]] : []),
              ["Interest", lead.interestType],
              ["Unit Type", lead.unitType || "—"],
              ["Budget", lead.budget || "—"],
              ["Project", lead.project || "—"],
              ["Marketing Agent", lead.submittedByName],
              ["Source", lead.source || "—"],
              ["Interest Details", lead.interestDetails || "—"],
            ] as [string, string][]).map(([label, value]) => (
              <div key={label}>
                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{label}</span>
                <p className="mt-0.5 text-sm text-slate-700 dark:text-slate-200">{value}</p>
              </div>
            ))}
          </div>
          {lead.notes && (
            <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-700">
              <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Notes</span>
              <p className="mt-0.5 text-sm text-slate-700 dark:text-slate-200">{lead.notes}</p>
            </div>
          )}
        </div>
      )}

      {/* ── Lead Rating tab ─────────────────────────────────────────────── */}
      {tab === "feedback" && (() => {
        const ratingNotes = notes.filter(n => isLRNote(n.comment));
        function submitRating() {
          if (ratingStars === 0) { setRatingError("Please select a star rating"); return; }
          if (!ratingNote.trim()) { setRatingError("Please add a note explaining the lead quality"); return; }
          if (myRatingNote) deleteLeadNote(myRatingNote.id);
          addLeadNote({ leadId: lead.id, comment: `[LR:${ratingStars}]${ratingNote.trim()}`, createdById: identity.employeeId, createdByName: identity.employeeName });
          setRatingError(""); refresh(); onRefresh();
        }
        return (
          <div className="space-y-4">
            <div className="rounded-2xl border border-[#DCE9E6] bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
              {hasCurrentUserRated && (
                <div className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 dark:border-emerald-700/50 dark:bg-emerald-900/20">
                  <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                  <p className="text-xs text-emerald-700 dark:text-emerald-300">Your rating is submitted. Update it below if needed.</p>
                </div>
              )}
              <h3 className="mb-1 text-sm font-semibold text-slate-800 dark:text-slate-100">Lead Quality Rating</h3>
              <p className="mb-4 text-xs text-slate-400">Help marketing improve by rating the quality of this lead. One rating per salesperson.</p>
              {/* star picker */}
              <div className="mb-4">
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wide text-slate-400">Quality Score</p>
                <div className="flex gap-1">
                  {[1,2,3,4,5].map(s => (
                    <button key={s} onClick={() => setRatingStars(s)}
                      className={cn("text-2xl transition-transform hover:scale-110", s <= ratingStars ? "text-amber-400" : "text-slate-200 dark:text-slate-700")}>
                      ★
                    </button>
                  ))}
                  {ratingStars > 0 && (
                    <span className="ml-2 self-center text-xs text-slate-400">
                      {["","Poor","Fair","Good","Very Good","Excellent"][ratingStars]}
                    </span>
                  )}
                </div>
              </div>
              {/* notes */}
              <div>
                <label className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Notes for Marketing <span className="text-rose-500">*</span>
                </label>
                <textarea rows={3} value={ratingNote}
                  onChange={e => { setRatingNote(e.target.value); setRatingError(""); }}
                  placeholder="e.g. Lead had incorrect budget, real requirement was different from initial info…"
                  className={cn("w-full resize-none rounded-xl border px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/30 dark:bg-slate-800 dark:text-slate-100 dark:placeholder-slate-500",
                    ratingError ? "border-rose-400" : "border-slate-200 dark:border-slate-700")} />
                {ratingError && <p className="mt-1 text-xs text-rose-500">{ratingError}</p>}
              </div>
              <div className="mt-3 flex justify-end">
                <button onClick={submitRating}
                  className="rounded-xl bg-[#0B4F4B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#093E3B]">
                  {hasCurrentUserRated ? "Update Rating" : "Submit Rating"}
                </button>
              </div>
            </div>
            {/* past ratings */}
            {ratingNotes.length > 0 && (
              <div className="rounded-2xl border border-[#DCE9E6] bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
                <h3 className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-100">Rating History</h3>
                <div className="flex flex-col gap-3">
                  {ratingNotes.map(note => (
                    <div key={note.id} className="group flex items-start gap-3 rounded-xl bg-[#F5F8F7] p-4 dark:bg-slate-800/50">
                      <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white", avatarColor(note.createdByName))}>
                        {initials(note.createdByName)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-slate-800 dark:text-slate-100">{note.createdByName}</span>
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">Lead Rating</span>
                        </div>
                        {(() => { const { stars, text } = parseLRNote(note.comment); return (<>
                          {stars > 0 && <div className="mt-1 flex gap-0.5">{[1,2,3,4,5].map(s => <span key={s} className={cn("text-sm", s <= stars ? "text-amber-400" : "text-slate-200 dark:text-slate-700")}>★</span>)}</div>}
                          <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{text}</p>
                        </>); })()}
                        <p className="mt-1.5 text-[11px] text-slate-400">{fmtDateTime(note.createdAt)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {tab === "comments" && (
        <div className="rounded-2xl border border-[#DCE9E6] bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          <h3 className="mb-4 text-sm font-semibold text-slate-800 dark:text-slate-100">
            {`${actions.length + notes.filter(n => !isLRNote(n.comment)).length} ${actions.length + notes.filter(n => !isLRNote(n.comment)).length === 1 ? "entry" : "entries"}`}
          </h3>

          {/* Quick comment box — only on comments tab */}
          {tab === "comments" && (
            <div className="mb-5 flex items-start gap-3">
              <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white mt-0.5", avatarColor(identity.employeeName))}>
                {initials(identity.employeeName)}
              </div>
              <div className="flex-1">
                <textarea
                  value={noteText}
                  onChange={e => setNoteText(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submitNote(); }}
                  rows={2}
                  placeholder="Add a comment… (Ctrl+Enter to post)"
                  className="w-full resize-none rounded-xl border border-[#DCE9E6] bg-[#F5F8F7] px-3 py-2 text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0B4F4B]/30 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:placeholder-slate-500"
                />
                {noteText.trim() && (
                  <div className="mt-1.5 flex justify-end gap-2">
                    <button onClick={() => setNoteText("")} className="rounded-lg px-3 py-1 text-xs text-slate-400 hover:text-slate-600">Cancel</button>
                    <Button size="sm" onClick={submitNote} className="bg-[#0B4F4B] hover:bg-[#093E3B] text-white">Post</Button>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Notes (standalone comments — exclude [LR] rating notes) */}
          {tab === "comments" && notes.filter(n => !isLRNote(n.comment)).length > 0 && (
            <div className="mb-4 flex flex-col gap-3">
              {notes.filter(n => !isLRNote(n.comment)).map(note => (
                <div key={note.id} className="group flex items-start gap-3 rounded-xl border border-[#DCE9E6] bg-white p-4 transition-colors hover:bg-[#F5F8F7] dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800/50">
                  <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white", avatarColor(note.createdByName))}>
                    {initials(note.createdByName)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-slate-800 dark:text-slate-100">{note.createdByName}</span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-500 dark:bg-slate-700 dark:text-slate-400">Note</span>
                    </div>
                    <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300">{note.comment}</p>
                    <p className="mt-1.5 text-[11px] text-slate-400">{fmtDateTime(note.createdAt)}</p>
                  </div>
                  {note.createdById === identity.employeeId && (
                    <button onClick={() => { deleteLeadNote(note.id); refresh(); }}
                      className="shrink-0 rounded p-1 text-slate-200 opacity-0 group-hover:opacity-100 hover:text-rose-400 transition-all dark:text-slate-700">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Divider between notes and action entries */}
          {tab === "comments" && notes.filter(n => !isLRNote(n.comment)).length > 0 && actions.length > 0 && (
            <div className="mb-4 flex items-center gap-3">
              <div className="flex-1 border-t border-[#DCE9E6] dark:border-slate-700" />
              <span className="text-[11px] font-medium text-slate-400">Actions</span>
              <div className="flex-1 border-t border-[#DCE9E6] dark:border-slate-700" />
            </div>
          )}

          {actions.length === 0 && notes.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">No comments or actions yet.</p>
          ) : actions.length === 0 && tab === "comments" ? null : (
            <div className="flex flex-col gap-3">
              {actions.map(action => (
                <div key={action.id} className="rounded-xl border border-[#DCE9E6] bg-white p-4 transition-colors hover:bg-[#F5F8F7] dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800/50">
                  <div className="flex items-start gap-3">
                    <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white", avatarColor(action.createdByName))}>
                      {initials(action.createdByName)}
                    </div>
                    <div className="flex-1 min-w-0">
                      {/* row 1 — name + project tag */}
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-slate-800 dark:text-slate-100">{action.createdByName}</span>
                        {lead.project && <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", "bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300")}>{lead.project}</span>}
                      </div>
                      {/* row 2 — action badge + answered status */}
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", ACTION_COLORS[action.actionType])}>{action.actionType}</span>
                        <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", action.answered ? "bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400" : "bg-rose-50 text-rose-500 dark:bg-rose-900/30 dark:text-rose-400")}>
                          {action.answered ? "✓ Answered" : "No Response"}
                        </span>
                      </div>
                      {action.comment && (
                        <div className="mt-2 rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800/60">
                          <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500 mb-0.5">Comment</p>
                          <p className="text-sm text-slate-700 dark:text-slate-300">{action.comment}</p>
                        </div>
                      )}
                      <p className="mt-2 text-[11px] text-slate-400">
                        Next action: <span className="text-slate-500 dark:text-slate-400">{fmtDateTime(action.stageDate)}</span>
                        <span className="mx-1.5">·</span>
                        Logged: <span className="text-slate-500 dark:text-slate-400">{fmtDateTime(action.createdAt)}</span>
                      </p>
                    </div>
                    <button onClick={() => { setReplyTo(replyTo === action.id ? null : action.id); setReplyText(""); }}
                      className="flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
                      ↩ Reply
                    </button>
                  </div>

                  {/* replies */}
                  {action.replies.length > 0 && (
                    <div className="ml-12 mt-3 flex flex-col gap-2 border-l-2 border-[#DCE9E6] pl-4 dark:border-slate-700">
                      {action.replies.map(r => (
                        <div key={r.id} className="flex items-start gap-2.5 rounded-xl bg-[#F5F8F7] p-3 dark:bg-slate-800/50">
                          <div className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white", avatarColor(r.createdByName))}>
                            {initials(r.createdByName)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">{r.createdByName}</span>
                              {lead.project && <span className="rounded-full bg-sky-100 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">{lead.project}</span>}
                              <span className="ml-auto text-[10px] text-slate-400">{fmtDateTime(r.createdAt)}</span>
                            </div>
                            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{r.comment}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* reply input */}
                  {replyTo === action.id && (
                    <div className="ml-12 mt-3 flex gap-2">
                      <input value={replyText} onChange={e => setReplyText(e.target.value)}
                        placeholder="Write a reply…" onKeyDown={e => { if (e.key === "Enter") submitReply(action.id); }}
                        className="flex-1 rounded-xl border border-[#DCE9E6] bg-[#F5F8F7] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
                      <Button size="sm" onClick={() => submitReply(action.id)} className="bg-[#0B4F4B] hover:bg-[#093E3B] text-white">Reply</Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "timeline" && (() => {
        // Build unified sorted timeline events
        type TEvent =
          | { kind: "created"; ts: string }
          | { kind: "assigned"; ts: string }
          | { kind: "stage"; ts: string; sc: StageChange }
          | { kind: "action"; ts: string; a: LeadAction };
        const events: TEvent[] = ([
          { kind: "created" as const, ts: lead.createdAt },
          ...(lead.assignedAt ? [{ kind: "assigned" as const, ts: lead.assignedAt }] : []),
          ...stageChanges.map(sc => ({ kind: "stage" as const, ts: sc.changedAt, sc })),
          ...actions.map(a => ({ kind: "action" as const, ts: a.createdAt, a })),
        ] as TEvent[]).sort((x, y) => x.ts.localeCompare(y.ts));

        return (
          <div className="rounded-2xl border border-[#DCE9E6] bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
            <h3 className="mb-4 text-sm font-semibold text-slate-800 dark:text-slate-100">Timeline Log · {events.length} events</h3>
            <div className="relative border-l-2 border-slate-200 pl-6 dark:border-slate-700">
              {events.map((ev, idx) => {
                if (ev.kind === "created") return (
                  <TimelineItem key={`cr-${idx}`} date={ev.ts} label="Lead created"
                    desc={`by ${lead.submittedByName} · ${lead.channel}`} color="bg-indigo-500" />
                );
                if (ev.kind === "assigned") return (
                  <TimelineItem key={`as-${idx}`} date={ev.ts} label="Lead assigned"
                    desc={`to ${lead.assignedToName ?? "—"} by ${lead.assignedByName ?? "—"}`} color="bg-amber-500" />
                );
                if (ev.kind === "stage") return (
                  <TimelineItem key={ev.sc.id} date={ev.ts}
                    label={`Status: ${ev.sc.fromStatus} → ${ev.sc.toStatus}`}
                    desc={`changed by ${ev.sc.changedByName}`} color="bg-violet-500" />
                );
                return (
                  <TimelineItem key={ev.a.id} date={ev.ts} label={ev.a.actionType}
                    desc={`${ev.a.createdByName}: "${ev.a.comment.slice(0, 70)}${ev.a.comment.length > 70 ? "…" : ""}"`}
                    color={ev.a.answered ? "bg-emerald-500" : "bg-rose-400"} />
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* requests & meetings tab */}
      {tab === "linked" && (
        <div className="rounded-2xl border border-[#DCE9E6] bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
          {/* Client Requests */}
          <div className="mb-6">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Client Requests ({linkedReqs.length})</h3>
              <button onClick={() => setShowLogRequest(true)}
                className="flex items-center gap-1 rounded-lg bg-[#0B4F4B] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#093E3B]">
                <Plus className="h-3.5 w-3.5" /> Log Request
              </button>
            </div>
            {linkedReqs.length === 0 ? (
              <p className="rounded-xl bg-slate-50 py-6 text-center text-sm text-slate-400 dark:bg-slate-800/40">No requests logged for this lead yet.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {linkedReqs.map(r => (
                  <div key={r.id} className="rounded-xl border border-slate-100 p-4 dark:border-slate-700">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{r.clientName}</p>
                        <p className="text-xs text-slate-400">{r.date} · by {r.employeeName}</p>
                      </div>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-700 dark:text-slate-300">{r.leadSource}</span>
                    </div>
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">Budget: <span className="font-medium">{r.budget}</span></p>
                    {r.feedback && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{r.feedback}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Meetings */}
          <div>
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Meetings ({linkedMtgs.length})</h3>
              <button onClick={() => setShowLogMeeting(true)}
                className="flex items-center gap-1 rounded-lg bg-[#0B4F4B] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#093E3B]">
                <Plus className="h-3.5 w-3.5" /> Schedule Meeting
              </button>
            </div>
            {linkedMtgs.length === 0 ? (
              <p className="rounded-xl bg-slate-50 py-6 text-center text-sm text-slate-400 dark:bg-slate-800/40">No meetings scheduled for this lead yet.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {linkedMtgs.map(v => (
                  <div key={v.id} className="rounded-xl border border-slate-100 p-4 dark:border-slate-700">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{v.projectName || v.clientName}</p>
                        <p className="text-xs text-slate-400">{v.date}{v.time ? ` · ${v.time}` : ""} · {v.zone}</p>
                      </div>
                      <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium",
                        v.status === "approved" ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                        : v.status === "rejected" ? "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400"
                        : "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400")}>
                        {v.status}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{v.meetingLocation}</p>
                    {v.notes && <p className="mt-1 text-xs text-slate-400 italic">{v.notes}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {showAction      && <AddActionModal lead={lead} identity={identity} onDone={refresh} onClose={() => setShowAction(false)} onFirstAction={() => setTab("feedback")} />}
      {showAssign      && <AssignModal lead={lead} identity={identity} onDone={refresh} onClose={() => setShowAssign(false)} />}
      {showEdit        && <LeadForm identity={identity} editLead={lead} onSave={() => { refresh(); setShowEdit(false); }} onClose={() => setShowEdit(false)} />}
      {showLogRequest  && <LogRequestModal lead={lead} identity={identity} onDone={refresh} onClose={() => setShowLogRequest(false)} />}
      {showLogMeeting  && <LogMeetingModal lead={lead} identity={identity} onDone={refresh} onClose={() => setShowLogMeeting(false)} />}
      {showCreateDeal  && <CreateDealFromLead lead={lead} onSave={() => { refresh(); onRefresh(); setShowCreateDeal(false); }} onClose={() => setShowCreateDeal(false)} />}
    </div>
  );
}

function TimelineItem({ date, label, desc, color }: { date: string; label: string; desc: string; color: string }) {
  return (
    <div className="relative mb-6 last:mb-0">
      <div className={cn("absolute -left-[31px] top-1 h-3 w-3 rounded-full ring-2 ring-white dark:ring-slate-900", color)} />
      <p className="text-xs text-slate-400">{fmtDateTime(date)}</p>
      <p className="mt-0.5 text-sm font-medium text-slate-800 dark:text-slate-100">{label}</p>
      <p className="text-xs text-slate-500">{desc}</p>
    </div>
  );
}

// ── stat tile ─────────────────────────────────────────────────────────────────
function StatTile({ label, value, sub, accent }: { label: string; value: string | number; sub?: string; accent?: "emerald" | "amber" | "rose" | "sky" }) {
  const bar: Record<string, string> = {
    emerald: "bg-emerald-500", amber: "bg-amber-400", rose: "bg-rose-400", sky: "bg-sky-400",
  };
  return (
    <div className="rounded-2xl border border-[#DCE9E6] bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
      {accent && <div className={cn("mb-3 h-1 w-8 rounded-full", bar[accent])} />}
      <p className="text-xs font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">{label}</p>
      <p className="mt-1.5 text-3xl font-bold text-slate-800 dark:text-slate-100">{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-400">{sub}</p>}
    </div>
  );
}

// ── helpers ───────────────────────────────────────────────────────────────────
function deriveLeadsIdentity(empId: string, empName: string, empRole: string): LeadsIdentity {
  const emp = employees.find(e => e.id === empId);
  const role = emp?.role ?? empRole;
  const isMarketing = isMarketingRole(role);
  // Try to keep saved team preference for this employee, otherwise default
  let savedTeam: LeadTeam = "Marketing Organic";
  try {
    const raw = localStorage.getItem("opshub_leads_identity");
    if (raw) {
      const cached = JSON.parse(raw) as LeadsIdentity;
      if (cached.employeeId === empId && cached.team) savedTeam = cached.team;
    }
  } catch { /* ignore */ }
  return {
    employeeId: empId,
    employeeName: empName,
    employeeRole: role,
    team: isMarketing ? savedTeam : "Marketing Organic",
    isFullAccess: isFullAccessRole(role),
    isManager: isManagerRole(role),
    isMarketing,
    isSales: isSalesRole(role),
  };
}

// ── main workspace ────────────────────────────────────────────────────────────
export function LeadsWorkspace() {
  const globalIdentity = useIdentity();
  const [identity, setIdentity] = useState<LeadsIdentity | null>(null);
  const [leads, setLeads]       = useState<Lead[]>([]);
  const [view, setView]         = useState<"dashboard" | "list" | "detail">("list");
  const [selectedLead, setSelectedLead] = useState<Lead | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [showImport, setShowImport] = useState(false);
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
  const repDropRef                      = useRef<HTMLDivElement>(null);

  // ── Quick Assign state ──
  const [showQuickAssign,       setShowQuickAssign]       = useState(false);
  const [qaMode,                setQaMode]                = useState<"assign"|"reassign">("assign");
  const [qaAgentId,             setQaAgentId]             = useState("");
  const [qaSelectedLeadIds,     setQaSelectedLeadIds]     = useState<Set<string>>(new Set());
  const [qaLeadSearch,          setQaLeadSearch]          = useState("");
  // Ask sub-panel search/filter
  const [askLeadSearch,         setAskLeadSearch]         = useState("");
  const [askLeadFilter,         setAskLeadFilter]         = useState<"all"|"unassigned">("unassigned");

  // ── Lead Ask state ──
  const [showAskDialog,    setShowAskDialog]    = useState(false);
  const [askMessage,       setAskMessage]       = useState("");
  const [askTargetMode,    setAskTargetMode]    = useState<"all" | "select">("all");
  const [askSelectedIds,   setAskSelectedIds]   = useState<Set<string>>(new Set());
  const [activeAsk,        setActiveAsk]        = useState<LeadAskType | null>(null);
  const [showAskResponses, setShowAskResponses] = useState(false);
  const [askAssignAgent,   setAskAssignAgent]   = useState<{ id: string; name: string } | null>(null);
  const [askAssignLeadIds, setAskAssignLeadIds] = useState<Set<string>>(new Set());

  // Close management dialogs immediately when identity switches to a non-manager
  useEffect(() => {
    if (!identity?.isManager && !identity?.isFullAccess) {
      setShowAskResponses(false);
      setShowAskDialog(false);
      setShowQuickAssign(false);
    }
  }, [identity?.employeeId]);

  // Sync activeAsk from store; auto-open responses panel when a new reply arrives (managers only)
  const prevResponseCountRef = useRef(0);
  useEffect(() => {
    const check = () => {
      const ask = getActiveAsk();
      setActiveAsk(ask);
      if (ask) {
        const count = ask.responses.length;
        const canManage = identity?.isManager || identity?.isFullAccess;
        if (count > prevResponseCountRef.current && canManage) {
          setShowAskResponses(true);
        }
        prevResponseCountRef.current = count;
      } else {
        prevResponseCountRef.current = 0;
      }
    };
    check();
    return onLeadAsksChanged(check);
  }, [identity]);

  // Auto-derive leads identity from global identity so user switcher propagates here
  useEffect(() => {
    const derived = deriveLeadsIdentity(globalIdentity.employeeId, globalIdentity.employeeName, globalIdentity.employeeRole);
    saveLeadsIdentity(derived);
    setIdentity(derived);
    setLeads(getVisibleLeads(derived));
    setView(derived.isFullAccess || derived.isManager ? "dashboard" : "list");
  }, [globalIdentity.employeeId]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (repDropRef.current && !repDropRef.current.contains(e.target as Node)) {
        setShowRepDrop(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Reset to list when the sidebar "Leads" nav link is clicked while already on this page
  useEffect(() => {
    const handler = () => {
      setView(identity?.isFullAccess || identity?.isManager ? "dashboard" : "list");
      setSelectedLead(null);
    };
    window.addEventListener("workspace:reset:/leads", handler);
    return () => window.removeEventListener("workspace:reset:/leads", handler);
  }, [identity]);

  // Open responses panel when manager clicks "Assign →" from the app-shell banner
  useEffect(() => {
    const handler = () => {
      if (identity?.isManager || identity?.isFullAccess) setShowAskResponses(true);
    };
    window.addEventListener("leads:open-responses", handler);
    return () => window.removeEventListener("leads:open-responses", handler);
  }, [identity]);

  // Close modals on Escape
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
    if (lead.assignmentUrgent && !lead.assignmentViewed) {
      updateLead(lead.id, { assignmentViewed: true });
      refresh();
    }
    setSelectedLead(lead);
    setView("detail");
  }

  if (!identity) return <IdentityGate onSet={id => { setIdentity(id); refresh(id); }} />;

  // filters
  const visible = leads.filter(l => {
    // Scope: full-access roles (incl. Ops Admin and Finance) and roles with
    // manage_all_leads see the whole pipeline; everyone else sees their own leads.
    if (!identity.isFullAccess && !hasPermission(identity.employeeRole, "manage_all_leads")) {
      if (l.assignedToId !== identity.employeeId && l.submittedById !== identity.employeeId) return false;
    }
    if (filterTeam   !== "All" && l.channel !== filterTeam) return false;
    if (filterStatus !== "All" && l.status  !== filterStatus) return false;
    if (filterRep    !== "All" && l.assignedToId !== filterRep && l.submittedById !== filterRep) return false;
    if (filterOverdue && !isOverdue(l)) return false;
    if (searchQ) {
      const haystack = [
        l.clientName, canSeeFullLeadPhone(identity.employeeRole) ? l.clientNumber : "", l.project, l.interestType,
        l.interestDetails, l.unitType, l.status, l.source,
        l.assignedToName, l.submittedByName, l.channel, l.notes,
      ].filter(Boolean).join(" ").toLowerCase();
      // All words must appear somewhere in the haystack (order-independent)
      const words = searchQ.toLowerCase().trim().split(/\s+/);
      if (!words.every(w => haystack.includes(w))) return false;
    }
    return true;
  }).sort((a, b) => {
    // Urgently assigned (Lead Ask) always float to the top
    const aUrgent = !!a.assignmentUrgent, bUrgent = !!b.assignmentUrgent;
    if (aUrgent !== bUrgent) return aUrgent ? -1 : 1;

    if (sortBy === "nextActionDate") {
      // overdue first (nulls last), then soonest
      const aOver = isOverdue(a), bOver = isOverdue(b);
      if (aOver !== bOver) return aOver ? -1 : 1;
      const aD = a.nextActionDate ?? "9999", bD = b.nextActionDate ?? "9999";
      return aD.localeCompare(bD);
    }
    if (sortBy === "starRating") return (b.starRating ?? 0) - (a.starRating ?? 0);
    return b.createdAt.localeCompare(a.createdAt); // default: newest first
  });

  // rep filter applies to stat tiles on dashboard (Fix #4)
  const repFilteredLeads = filterRep === "All"
    ? leads
    : leads.filter(l => l.assignedToId === filterRep || l.submittedById === filterRep);
  const stats = leadStats(repFilteredLeads);

  // delay list data
  const allActions = typeof window !== "undefined" ? (() => { try { return JSON.parse(localStorage.getItem("opshub_lead_actions") || "[]") as LeadAction[]; } catch { return []; } })() : [];

  // rating map: leadId → sorted [LR:N] notes
  const allLeadNotes = typeof window !== "undefined" ? loadAllLeadNotes() : [];
  const ratingMap = new Map<string, { stars: number; text: string }[]>();
  allLeadNotes.filter(n => isLRNote(n.comment)).forEach(n => {
    const parsed = parseLRNote(n.comment);
    ratingMap.set(n.leadId, [...(ratingMap.get(n.leadId) || []), parsed]);
  });
  const overdue = leads.filter(l => l.nextActionDate && new Date(l.nextActionDate) <= new Date());
  const delayFollowUp      = overdue.filter(l => l.lastActionType === "Follow up");
  const delayMeeting       = overdue.filter(l => l.lastActionType === "Follow up to meeting");
  const delayNoAnswer      = overdue.filter(l => l.lastActionType === "No Answer");
  const delayNoAnswerAtAll = overdue.filter(l => l.lastActionType === "No Answer At All");
  const delayMap: Record<string, Lead[]> = {
    "Follow up": delayFollowUp,
    "Follow up to meeting": delayMeeting,
    "No Answer": delayNoAnswer,
    "No Answer At All": delayNoAnswerAtAll,
  };

  // leaderboard: count actions per user (filtered by period)
  const bestStart = (() => {
    const now = new Date();
    if (bestPeriod === "Today") return new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    if (bestPeriod === "Weekly") { const d = new Date(now); d.setDate(d.getDate() - 7); return d.toISOString(); }
    if (bestPeriod === "Monthly") { const d = new Date(now); d.setMonth(d.getMonth() - 1); return d.toISOString(); }
    return "";
  })();
  const filteredActions = bestStart ? allActions.filter(a => a.createdAt >= bestStart) : allActions;
  const actionCounts = new Map<string, { name: string; count: number }>();
  filteredActions.forEach(a => {
    const prev = actionCounts.get(a.createdById);
    actionCounts.set(a.createdById, { name: a.createdByName, count: (prev?.count || 0) + 1 });
  });
  const leaderboard = [...actionCounts.entries()]
    .map(([, v]) => v)
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  // activity: date tabs (last 5 days)
  const activityDates = Array.from({ length: 5 }, (_, i) => {
    return addDaysISO(-i);
  });
  const activityActionsForDate = allActions.filter(a => a.createdAt.slice(0, 10) === activityDate);
  const actNoAnswer = activityActionsForDate.filter(a => a.actionType === "No Answer" || a.actionType === "No Answer At All");
  const actFollowUp = activityActionsForDate.filter(a => a.actionType === "Follow up");
  const actMeeting  = activityActionsForDate.filter(a => a.actionType === "Follow up to meeting");
  const actMap: Record<string, LeadAction[]> = { "No Answer": actNoAnswer, "Follow up": actFollowUp, "Follow up to meeting": actMeeting };

  // last comments: most recent actions across all leads
  const lastComments = [...allActions].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()).slice(0, 20);

  // feedback counts per lead (for marketing view)
  const feedbackCounts = new Map<string, number>();
  allActions.forEach(a => feedbackCounts.set(a.leadId, (feedbackCounts.get(a.leadId) || 0) + 1));

  // overdue helper
  const isOverdue = (l: Lead) => !!l.nextActionDate && new Date(l.nextActionDate) < new Date();

  // next action label helper
  function nextActionLabel(d: string | undefined): { text: string; cls: string } | null {
    if (!d) return null;
    const diff = Math.round((new Date(d).getTime() - Date.now()) / 86400000);
    if (diff < -1)  return { text: `${Math.abs(diff)}d overdue`, cls: "text-rose-500 dark:text-rose-400" };
    if (diff === -1) return { text: "Yesterday", cls: "text-rose-500 dark:text-rose-400" };
    if (diff === 0)  return { text: "Today", cls: "text-amber-500 dark:text-amber-400" };
    if (diff === 1)  return { text: "Tomorrow", cls: "text-emerald-600 dark:text-emerald-400" };
    return { text: `${new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`, cls: "text-slate-400" };
  }

  // All active employees for the rep picker (always populated, even with 0 leads)
  const allRepOptions: [string, string][] = employees
    .filter(e => e.status !== "Inactive")
    .map(e => [e.id, e.name]);
  const filteredRepOptions = repSearch.trim()
    ? allRepOptions.filter(([, name]) => name.toLowerCase().includes(repSearch.toLowerCase()))
    : allRepOptions;
  const selectedRepName = filterRep === "All" ? "All Users" : (allRepOptions.find(([id]) => id === filterRep)?.[1] ?? filterRep);

  const canSeeDashboard = identity.isFullAccess || identity.isManager;
  // Finance opens Leads for oversight (decision 3): masked phones, no import, no new leads.
  const isFinance = identity.employeeRole === ROLE.FINANCE;
  const canImport = !isFinance && (identity.isMarketing || identity.isFullAccess || identity.isManager);
  const canAddLead = !isFinance && (identity.isMarketing || identity.isFullAccess || identity.isManager);
  const canExport = canExportLeads(identity.employeeRole);

  /** Exports the leads currently shown (after filters). Columns start with the import template's. */
  function exportLeadsCsv() {
    const headers = [...CSV_HEADERS, "Status", "Channel", "Assigned To", "Submitted By", "Project"];
    const rows = visible.map(l => [
      l.clientName, l.clientNumber, l.interestType, l.interestDetails, l.budget, l.source, l.leadDate, l.notes,
      l.status, l.channel, l.assignedToName ?? "", l.submittedByName, l.project ?? "",
    ]);
    downloadCsv(`leads-${todayISO()}.csv`, toCsv(headers, rows));
  }

  // Urgently assigned leads: flagged via Lead Ask flow, assigned to current broker
  const isNewlyAssigned = (l: Lead) =>
    identity.isSales &&
    l.assignedToId === identity.employeeId &&
    !!l.assignmentUrgent;
  const newlyAssignedLeads = visible.filter(isNewlyAssigned);
  // Block other rows only until broker has opened the urgent lead (viewed flag lifts the block)
  const blockingLeads = newlyAssignedLeads.filter(l => !l.assignmentViewed);

  // ── detail view ─────
  if (view === "detail" && selectedLead) {
    return (
      <div className="min-h-screen bg-[#F5F8F7] p-6 dark:bg-slate-950">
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
    <div className="min-h-screen bg-[#F5F8F7] dark:bg-slate-950">
      {/* header — management gets full dashboard banner, others get a simple header */}
      {canSeeDashboard ? (
        <div className="bg-gradient-to-r from-[#0B4F4B] to-[#0A3D3A] px-6 py-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm text-white/50">Welcome back,</p>
              <h1 className="text-xl font-bold text-white">{identity.employeeName}</h1>
              <p className="mt-0.5 text-xs text-white/40">{identity.employeeRole} · Leads CRM</p>
            </div>
            {(identity.isFullAccess || identity.isManager) && (
              <div className="flex items-end gap-3">
              {/* Assign button */}
              <div className="flex flex-col gap-0.5">
                <label className="text-[10px] text-white/50">Assign</label>
                <button
                  onClick={() => { setQaMode("assign"); setShowQuickAssign(true); setQaAgentId(""); setQaSelectedLeadIds(new Set()); setQaLeadSearch(""); }}
                  className="flex items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-sm text-white backdrop-blur focus:outline-none hover:bg-white/20 transition"
                >
                  <UserPlus className="h-3.5 w-3.5 shrink-0 text-white/60" />
                  {(() => { const n = leads.filter(l => !l.assignedToId).length; return n > 0 ? <span className="flex items-center gap-1.5">Assign <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-white leading-none">{n}</span></span> : "Assign"; })()}
                </button>
              </div>
              {/* Reassign button */}
              <div className="flex flex-col gap-0.5">
                <label className="text-[10px] text-white/50">Reassign</label>
                <button
                  onClick={() => { setQaMode("reassign"); setShowQuickAssign(true); setQaAgentId(""); setQaSelectedLeadIds(new Set()); setQaLeadSearch(""); }}
                  className="flex items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-sm text-white backdrop-blur focus:outline-none hover:bg-white/20 transition"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5 shrink-0 text-white/60" />
                  {(() => { const n = leads.filter(l => !!l.assignedToId).length; return n > 0 ? <span className="flex items-center gap-1.5">Reassign <span className="rounded-full bg-sky-400 px-1.5 py-0.5 text-[10px] font-bold text-white leading-none">{n}</span></span> : "Reassign"; })()}
                </button>
              </div>
              {/* Ask Sales button */}
              <div className="flex flex-col gap-0.5">
                <label className="text-[10px] text-white/50">Lead Ask</label>
                <button
                  onClick={() => activeAsk ? setShowAskResponses(true) : setShowAskDialog(true)}
                  className="flex items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-3 py-1.5 text-sm text-white backdrop-blur focus:outline-none hover:bg-white/20 transition"
                >
                  <Megaphone className="h-3.5 w-3.5 shrink-0 text-white/60" />
                  {activeAsk ? (
                    <span className="flex items-center gap-1.5">
                      Responses
                      <span className="rounded-full bg-emerald-400 px-1.5 py-0.5 text-[10px] font-bold text-white leading-none">
                        {activeAsk.responses.length}
                      </span>
                    </span>
                  ) : "Ask Sales"}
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
                          className={cn("flex w-full items-center gap-2 px-3 py-2 text-sm transition hover:bg-slate-50 dark:hover:bg-slate-800",
                            filterRep === "All" ? "font-semibold text-[#0B4F4B] dark:text-[#8FD4C6]" : "text-slate-700 dark:text-slate-200")}>
                          {filterRep === "All" && <Check className="h-3.5 w-3.5" />}
                          {filterRep !== "All" && <span className="h-3.5 w-3.5" />}
                          All Users
                        </button>
                      )}
                      {filteredRepOptions.map(([id, name]) => (
                        <button key={id} onClick={() => { setFilterRep(id); setShowRepDrop(false); setRepSearch(""); }}
                          className={cn("flex w-full items-center gap-2 px-3 py-2 text-sm transition hover:bg-slate-50 dark:hover:bg-slate-800",
                            filterRep === id ? "font-semibold text-[#0B4F4B] dark:text-[#8FD4C6]" : "text-slate-700 dark:text-slate-200")}>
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
        <div className="border-b border-[#DCE9E6] bg-white px-6 py-4 dark:border-slate-700 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-lg font-bold text-slate-800 dark:text-slate-100">
                {identity.isMarketing ? "My Leads" : identity.isSales ? "My Assigned Leads" : "Leads"}
              </h1>
              <p className="mt-0.5 text-sm text-slate-500">
                {identity.employeeName}
                {identity.isMarketing && <> · <span className="font-medium text-[#0B4F4B] dark:text-[#8FD4C6]">{identity.team}</span></>}
              </p>
            </div>
            <div className="flex gap-2">
              {canImport && (
                <button onClick={() => setShowImport(true)}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300">
                  <FileUp className="h-4 w-4" /> Import CSV
                </button>
              )}
              {canAddLead && (
                <Button onClick={() => setShowForm(true)} className="flex items-center gap-1.5 bg-[#0B4F4B] hover:bg-[#093E3B] text-white">
                  <Plus className="h-4 w-4" /> Add Lead
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="p-6">
        {/* stat tiles — everyone sees their own stats */}
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile
            label={identity.isMarketing ? "My Imported" : "All Leads"}
            value={stats.total}
            sub={stats.unassigned > 0 ? `${stats.unassigned} unassigned` : "All caught up"}
            accent="sky"
          />
          <StatTile
            label="Fresh"
            value={stats.fresh}
            sub={stats.total ? `${Math.round(stats.fresh / stats.total * 100)}% of total` : "No leads yet"}
            accent="amber"
          />
          <StatTile
            label="Contacted"
            value={stats.contacted}
            sub={stats.overdue > 0 ? `${stats.overdue} overdue` : "On track"}
            accent="emerald"
          />
          <StatTile
            label={identity.isSales ? "Won" : "Qualified"}
            value={identity.isSales ? stats.won : stats.qualified}
            sub={stats.total ? `${Math.round((identity.isSales ? stats.won : stats.qualified) / stats.total * 100)}% of total` : undefined}
            accent="rose"
          />
        </div>

        {/* view toggle + action buttons — only management sees Dashboard toggle */}
        <div className="mb-6 flex flex-wrap items-center gap-2">
          {canSeeDashboard && (
            <div className="flex gap-1 rounded-lg border border-slate-200 p-0.5 dark:border-slate-700">
              <button onClick={() => setView("dashboard")}
                className={cn("rounded-md px-3 py-1.5 text-sm font-medium transition",
                  view === "dashboard" ? "bg-[#0B4F4B] text-white" : "text-slate-500 hover:text-slate-700")}>Dashboard</button>
              <button onClick={() => setView("list")}
                className={cn("rounded-md px-3 py-1.5 text-sm font-medium transition",
                  view === "list" ? "bg-[#0B4F4B] text-white" : "text-slate-500 hover:text-slate-700")}>All Leads</button>
            </div>
          )}
          {canSeeDashboard && (
            <div className="ml-auto flex gap-2">
              {canExport && (
                <button onClick={exportLeadsCsv} disabled={visible.length === 0}
                  title={visible.length ? `Download the ${visible.length} leads shown` : "No leads to export"}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-white disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-300">
                  <Download className="h-4 w-4" /> Export CSV
                </button>
              )}
              {canImport && (
                <button onClick={() => setShowImport(true)}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-white dark:border-slate-700 dark:text-slate-300">
                  <FileUp className="h-4 w-4" /> Import CSV
                </button>
              )}
              {canAddLead && (
                <Button onClick={() => setShowForm(true)} className="flex items-center gap-1.5 bg-[#0B4F4B] hover:bg-[#093E3B] text-white">
                  <Plus className="h-4 w-4" /> Add Lead
                </Button>
              )}
            </div>
          )}
        </div>

        {/* ── New assignment banner (broker only) ── */}
        {identity.isSales && newlyAssignedLeads.length > 0 && (
          <div className="mb-4 flex items-center gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-3.5 dark:border-amber-700/50 dark:bg-amber-900/15">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-amber-400">
              <UserPlus className="h-4 w-4 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-amber-800 dark:text-amber-300">
                {newlyAssignedLeads.length} new lead{newlyAssignedLeads.length !== 1 ? "s" : ""} urgently assigned to you
              </p>
              <p className="text-xs text-amber-600 dark:text-amber-400">
                By {[...new Set(newlyAssignedLeads.map(l => l.assignedByName).filter(Boolean))].join(", ") || "manager"} — highlighted below. Record an action to dismiss.
              </p>
            </div>
          </div>
        )}

        {view === "dashboard" ? (
          /* ── dashboard view ── */
          <div className="flex flex-col gap-6">
            {/* row 1: Activity + The Best */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* activity */}
              <div className="lg:col-span-2 rounded-2xl border border-[#DCE9E6] bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
                <h3 className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-100">Activity</h3>
                {/* date tabs — horizontally scrollable, no wrapping */}
                <div className="mb-3 flex gap-2 overflow-x-auto border-b border-slate-100 pb-3 dark:border-slate-700 [scrollbar-width:none] [-webkit-overflow-scrolling:touch]">
                  <button onClick={() => setActivityDate("")}
                    className={cn("shrink-0 rounded-full px-3 py-1 text-xs font-medium transition",
                      activityDate === "" ? "bg-[#0B4F4B] text-white" : "text-slate-400 hover:text-slate-600")}>
                    Fresh Leads <span className="ml-1 opacity-70">{stats.fresh}</span>
                  </button>
                  {activityDates.map(d => {
                    const count = allActions.filter(a => a.createdAt.slice(0, 10) === d).length;
                    const isToday = d === todayStr();
                    return (
                      <button key={d} onClick={() => setActivityDate(d)}
                        className={cn("shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition",
                          activityDate === d ? "bg-[#0B4F4B] text-white" : isToday ? "font-semibold text-[#0B4F4B]" : "text-slate-400 hover:text-slate-600")}>
                        {new Date(d + "T12:00").toLocaleDateString("en-GB", { weekday: "short", month: "short", day: "numeric" })}
                        {" "}<span className={cn("ml-0.5 rounded-full px-1.5 py-0.5 text-[10px]",
                          activityDate === d ? "bg-white/20" : "bg-slate-100 dark:bg-slate-700")}>{count}</span>
                      </button>
                    );
                  })}
                </div>
                {/* action sub-tabs */}
                {activityDate && (
                  <>
                    <div className="mb-3 flex gap-3">
                      {([
                        ["No Answer", actNoAnswer.length],
                        ["Follow up", actFollowUp.length],
                        ["Follow up to meeting", actMeeting.length],
                      ] as [string, number][]).map(([label, count]) => (
                        <button key={label} onClick={() => setActivityActionTab(label as typeof activityActionTab)}
                          className={cn("border-b-2 pb-1.5 text-xs font-medium transition",
                            activityActionTab === label ? "border-[#0B4F4B] text-[#0B4F4B]" : "border-transparent text-slate-400 hover:text-slate-600")}>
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
                                <td className="py-2 text-slate-500">{fmtDate(a.stageDate)}</td>
                                <td className="py-2 text-slate-500 max-w-[200px] truncate">{a.actionType} {a.comment.slice(0, 30)}…</td>
                                <td className="py-2">
                                  {lead && <button onClick={() => openDetail(lead)}
                                    className="rounded-lg border border-[#0B4F4B] px-2.5 py-0.5 text-xs font-medium text-[#0B4F4B] hover:bg-[#0B4F4B] hover:text-white transition">Preview</button>}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </>
                )}
                {!activityDate && (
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
                            <td className="py-2 text-slate-400">{fmtDate(l.leadDate)}</td>
                            <td className="py-2">
                              <button onClick={() => openDetail(l)}
                                className="rounded-lg border border-[#0B4F4B] px-2.5 py-0.5 text-xs font-medium text-[#0B4F4B] hover:bg-[#0B4F4B] hover:text-white transition">
                                Contact
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )
                )}
              </div>

              {/* the best */}
              <div className="rounded-2xl border border-[#DCE9E6] bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">The Best</h3>
                  <select value={bestPeriod} onChange={e => setBestPeriod(e.target.value as typeof bestPeriod)}
                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    <option value="All">All</option>
                    <option value="Today">Today</option>
                    <option value="Weekly">Weekly</option>
                    <option value="Monthly">Monthly</option>
                  </select>
                </div>
                {leaderboard.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-400">No actions logged yet.</p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {leaderboard.map((entry, i) => (
                      <div key={i}
                        className={cn("flex items-center gap-3 rounded-lg px-3 py-2",
                          i === 0 ? "bg-amber-50 dark:bg-amber-900/20" : "")}>
                        <span className={cn("w-5 text-center text-sm font-bold",
                          i === 0 ? "text-amber-600" : "text-slate-400")}>{i + 1}</span>
                        <div className={cn("flex h-8 w-8 items-center justify-center rounded-full text-[10px] font-bold text-white", avatarColor(entry.name))}>
                          {initials(entry.name)}
                        </div>
                        <span className="flex-1 text-sm font-medium text-slate-700 dark:text-slate-200">{entry.name}</span>
                        {i === 0 && <Star className="h-4 w-4 fill-amber-400 text-amber-400" />}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* row 2: Delay List + Last Comments */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
              {/* delay list */}
              <div className="lg:col-span-2 rounded-2xl border border-[#DCE9E6] bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
                <h3 className="mb-3 text-sm font-semibold text-slate-800 dark:text-slate-100">Delay List</h3>
                <div className="mb-3 flex gap-3 overflow-x-auto border-b border-slate-100 dark:border-slate-700 [scrollbar-width:none]">
                  {([
                    ["Follow up", delayFollowUp.length],
                    ["Follow up to meeting", delayMeeting.length],
                    ["No Answer", delayNoAnswer.length],
                    ["No Answer At All", delayNoAnswerAtAll.length],
                  ] as [string, number][]).map(([label, count]) => (
                    <button key={label} onClick={() => setDelayTab(label as typeof delayTab)}
                      className={cn("shrink-0 whitespace-nowrap border-b-2 pb-2 text-xs font-medium transition",
                        delayTab === label ? "border-[#0B4F4B] text-[#0B4F4B]" : "border-transparent text-slate-400 hover:text-slate-600")}>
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
                            <td className="py-2 text-slate-500">{fmtDate(l.nextActionDate || "")}</td>
                            <td className="py-2 text-slate-500 max-w-[200px] truncate">{lastAct ? `${lastAct.actionType} ${lastAct.comment.slice(0, 30)}…` : "—"}</td>
                            <td className="py-2">
                              <button onClick={() => openDetail(l)}
                                className="rounded-lg border border-[#0B4F4B] px-2.5 py-0.5 text-xs font-medium text-[#0B4F4B] hover:bg-[#0B4F4B] hover:text-white transition">Preview</button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>

              {/* last comments */}
              <div className="rounded-2xl border border-[#DCE9E6] bg-white p-5 dark:border-slate-700 dark:bg-slate-900">
                <h3 className="mb-4 text-sm font-semibold text-slate-800 dark:text-slate-100">Last Comments</h3>
                {lastComments.length === 0 ? (
                  <p className="py-6 text-center text-sm text-slate-400">No comments yet.</p>
                ) : (
                  <div className="flex flex-col gap-4 max-h-[400px] overflow-y-auto pr-1">
                    {lastComments.map(a => {
                      const lead = leads.find(l => l.id === a.leadId);
                      return (
                        <button
                          key={a.id}
                          onClick={() => lead && openDetail(lead)}
                          disabled={!lead}
                          className="w-full border-b border-slate-50 pb-3 text-left transition last:border-0 enabled:cursor-pointer enabled:hover:bg-slate-50/60 enabled:rounded-lg enabled:-mx-1 enabled:px-1 dark:border-slate-700/50 dark:enabled:hover:bg-slate-800/40"
                        >
                          <div className="flex items-start gap-3">
                            <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white", avatarColor(a.createdByName))}>
                              {initials(a.createdByName)}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{a.createdByName}</p>
                              <p className="text-xs font-medium text-[#0B4F4B] dark:text-[#8FD4C6]">{lead?.clientName || "Unknown"}</p>
                              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                                <span className={cn("font-medium", a.answered ? "text-emerald-500" : "text-rose-500")}>
                                  {a.answered ? "Answered" : "No Answer"}
                                </span>
                                {" "}{a.comment.slice(0, 60)}{a.comment.length > 60 ? "…" : ""}
                              </p>
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                {lead?.project && <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-medium text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">{lead.project}</span>}
                                <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium", ACTION_COLORS[a.actionType])}>{a.actionType}</span>
                                <span className={cn("text-[10px] font-medium", a.answered ? "text-emerald-500" : "text-rose-500")}>
                                  {a.answered ? "✓ Answered" : "Not Answered"} - {new Date(a.createdAt).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit", hour12: false })}
                                </span>
                              </div>
                              <p className="mt-1 text-[10px] text-slate-400">
                                {new Date(a.createdAt).toLocaleDateString("en-GB", { weekday: "long" })} - {fmtDateTime(a.createdAt).split(" - ")[1]}
                              </p>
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
            {/* filters */}
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <div className="relative flex-1 max-w-xs">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input value={searchQ} onChange={e => setSearchQ(e.target.value)} placeholder="Search by name or number…"
                  className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B4F4B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100" />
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
                    filterOverdue
                      ? "border-rose-400 bg-rose-50 text-rose-700 dark:border-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
                      : "border-slate-200 bg-white text-slate-500 hover:border-rose-300 hover:text-rose-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400")}>
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                  Overdue {stats.overdue}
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
              <div className="rounded-2xl border border-[#DCE9E6] bg-white dark:border-slate-700 dark:bg-slate-900 overflow-hidden">
                <div>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/50">
                        {(identity.isFullAccess || identity.isManager) && (
                          <th className="pl-4 pr-1 py-3" onClick={e => e.stopPropagation()}>
                            <input type="checkbox"
                              checked={visible.length > 0 && visible.every(l => selectedIds.has(l.id))}
                              onChange={e => {
                                if (e.target.checked) setSelectedIds(new Set(visible.map(l => l.id)));
                                else setSelectedIds(new Set());
                              }}
                              className="h-4 w-4 rounded border-slate-300 accent-[#0B4F4B] cursor-pointer"
                            />
                          </th>
                        )}
                        <th className="px-3 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">Client</th>
                        <th className="px-2 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">Interest</th>
                        <th className="px-2 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">Status</th>
                        <th className="px-2 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">Assigned</th>
                        <th className="px-2 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">Activity</th>
                        <th className="px-2 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">Source</th>
                        <th className="px-2 py-3 text-left text-xs font-semibold text-slate-500 uppercase tracking-wide">Rating</th>
                        {hasPermission(identity.employeeRole, "manage_all_leads") && (
                          <th className="px-2 py-3 text-right text-xs font-semibold text-slate-500 uppercase tracking-wide">Actions</th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {visible.map((lead, i) => {
                        const overdue = isOverdue(lead);
                        const isSelected = selectedIds.has(lead.id);
                        const isNew = isNewlyAssigned(lead);
                        const isLocked = blockingLeads.length > 0 && !isNew && identity.isSales;
                        return (
                          <tr key={lead.id}
                            onClick={isLocked ? undefined : () => openDetail(lead)}
                            title={isLocked ? "Open your urgently assigned lead first" : undefined}
                            className={cn("group border-b transition-colors",
                              isLocked
                                ? "cursor-not-allowed opacity-40 select-none"
                                : "cursor-pointer",
                              isSelected
                                ? "bg-[#F5F8F7] dark:bg-[#0B2927]/30"
                                : isNew
                                ? "border-amber-200 bg-amber-50/60 hover:bg-amber-50 dark:border-amber-700/30 dark:bg-amber-900/10 dark:hover:bg-amber-900/20"
                                : overdue && !isLocked
                                ? "border-rose-100 bg-rose-50/30 hover:bg-rose-50/60 dark:border-rose-900/20 dark:bg-rose-900/5 dark:hover:bg-rose-900/10"
                                : !isLocked
                                ? "border-slate-50 dark:border-slate-700/50 hover:bg-slate-50 dark:hover:bg-slate-800/30"
                                : "border-slate-50 dark:border-slate-700/50",
                              i === visible.length - 1 && "border-0")}>
                            {(identity.isFullAccess || identity.isManager) && (
                              <td className="pl-4 pr-1 py-3" onClick={e => e.stopPropagation()}>
                                <input type="checkbox"
                                  checked={isSelected}
                                  onChange={e => {
                                    const next = new Set(selectedIds);
                                    if (e.target.checked) next.add(lead.id); else next.delete(lead.id);
                                    setSelectedIds(next);
                                  }}
                                  className="h-4 w-4 rounded border-slate-300 accent-[#0B4F4B] cursor-pointer"
                                />
                              </td>
                            )}
                            {/* Client */}
                            <td className="px-3 py-3">
                              <div className="flex items-center gap-1.5">
                                <p className="font-semibold text-slate-800 dark:text-slate-100">{lead.clientName || "Unknown"}</p>
                                {isNew && (
                                  <span className="shrink-0 rounded-full bg-amber-400 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white leading-none">New</span>
                                )}
                              </div>
                              {lead.clientNumber && (
                                <div className="mt-0.5 flex items-center gap-1" onClick={e => e.stopPropagation()}>
                                  <span className="text-xs text-slate-400">{shownPhone(identity.employeeRole, lead.clientNumber)}</span>
                                  {canSeeFullLeadPhone(identity.employeeRole) && (<>
                                  <a href={`tel:${lead.clientNumber}`} aria-label="Call"
                                    className="grid h-5 w-5 place-items-center rounded-full bg-[#E8F3F1] text-[#0B4F4B] transition hover:bg-[#DCE9E6] dark:bg-[#133E3C] dark:text-[#8FD4C6]">
                                    <Phone className="h-2.5 w-2.5" />
                                  </a>
                                  <a href={`https://wa.me/${toWhatsAppNumber(lead.clientNumber) ?? ""}`} target="_blank" rel="noreferrer" aria-label="Open WhatsApp chat"
                                    className="grid h-5 w-5 place-items-center rounded-full bg-emerald-50 text-emerald-600 transition hover:bg-emerald-100 dark:bg-emerald-950/30 dark:text-emerald-400">
                                    <WAIcon />
                                  </a>
                                  </>)}
                                </div>
                              )}
                              {(() => { const nxt = nextActionLabel(lead.nextActionDate); return nxt ? (
                                <p className={cn("mt-0.5 flex items-center gap-1 text-[11px] font-medium", nxt.cls)}>
                                  <Clock className="h-2.5 w-2.5" /> {nxt.text}
                                </p>
                              ) : null; })()}
                            </td>
                            {/* Interest (merged: interest + unit type + project) */}
                            <td className="px-2 py-3 text-xs">
                              <p className="font-medium text-slate-700 dark:text-slate-200">{lead.interestType || "—"}</p>
                              {lead.unitType && <p className="text-slate-500 dark:text-slate-400">{lead.unitType}</p>}
                              {lead.project && <p className="text-[10px] text-slate-400">{lead.project}</p>}
                            </td>
                            {/* Status */}
                            <td className="px-2 py-3">
                              <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", STATUS_COLORS[lead.status])}>{lead.status}</span>
                            </td>
                            {/* Assigned */}
                            <td className="px-2 py-3 text-xs text-slate-600 dark:text-slate-300">
                              {lead.assignedToName || <span className="text-slate-300 dark:text-slate-600">—</span>}
                            </td>
                            {/* Activity (merged: last action + creation date) */}
                            <td className="px-2 py-3 text-xs">
                              {lead.lastActionType
                                ? <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-medium whitespace-nowrap", ACTION_COLORS[lead.lastActionType])}>{lead.lastActionType}</span>
                                : <span className="text-slate-300 dark:text-slate-600">No action</span>}
                              <p className="mt-1 text-[10px] text-slate-400">{fmtDate(lead.createdAt?.slice(0,10) || lead.leadDate)}</p>
                            </td>
                            {/* Source (merged: channel + marketing agent) */}
                            <td className="px-2 py-3 text-xs">
                              <p className="text-slate-700 dark:text-slate-200">{lead.channel || "—"}</p>
                              <p className="text-[10px] text-slate-400">{lead.marketingTeamMember || lead.submittedByName || ""}</p>
                            </td>
                            {/* Lead Rating */}
                            {(() => {
                              const ratings = ratingMap.get(lead.id) || [];
                              const avgStars = ratings.length > 0
                                ? Math.round(ratings.reduce((s, r) => s + r.stars, 0) / ratings.length)
                                : (lead.starRating || 0);
                              const latestNote = ratings[0];
                              return (
                                <td className="px-2 py-3">
                                  <div>
                                    <div className="flex items-center gap-0.5">
                                      {[1,2,3,4,5].map(s => (
                                        <span key={s} className={cn("text-xs leading-none", s <= avgStars ? "text-amber-400" : "text-slate-200 dark:text-slate-700")}>★</span>
                                      ))}
                                      {ratings.length > 1 && <span className="ml-1 text-[10px] text-slate-400">({ratings.length})</span>}
                                    </div>
                                    {latestNote?.text ? (
                                      <p className="mt-0.5 truncate text-[11px] text-slate-400 dark:text-slate-500 max-w-[120px]" title={latestNote.text}>
                                        {latestNote.text}
                                      </p>
                                    ) : avgStars === 0 ? (
                                      <p className="mt-0.5 text-[10px] italic text-slate-300 dark:text-slate-600">Not rated</p>
                                    ) : null}
                                  </div>
                                </td>
                              );
                            })()}
                            {hasPermission(identity.employeeRole, "manage_all_leads") && (
                              <td className="px-2 py-3" onClick={e => e.stopPropagation()}>
                                {deleteId === lead.id ? (
                                  <div className="flex items-center justify-end gap-1">
                                    <button onClick={() => { deleteLead(lead.id); refresh(); setDeleteId(null); }}
                                      className="rounded px-2 py-0.5 text-xs bg-rose-500 text-white hover:bg-rose-600">Delete</button>
                                    <button onClick={() => setDeleteId(null)}
                                      className="rounded px-2 py-0.5 text-xs text-slate-400 hover:text-slate-600">Cancel</button>
                                  </div>
                                ) : (
                                  <div className="flex items-center justify-end gap-0.5">
                                    <button onClick={() => openDetail(lead)}
                                      title="View details"
                                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-[#0B4F4B] dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-[#8FD4C6]"><Eye className="h-3.5 w-3.5" /></button>
                                    <button onClick={() => setEditLead(lead)}
                                      title="Edit"
                                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-[#0B4F4B] dark:text-slate-500 dark:hover:bg-slate-700 dark:hover:text-[#8FD4C6]"><Pencil className="h-3.5 w-3.5" /></button>
                                    <button onClick={() => setDeleteId(lead.id)}
                                      title="Delete"
                                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-500 dark:text-slate-500 dark:hover:bg-rose-900/20"><Trash2 className="h-3.5 w-3.5" /></button>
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
              </div>
            )}
          </>
        )}
      </div>

      {/* ── Quick Assign modal ── */}
      {showQuickAssign && (() => {
        const isReassign = qaMode === "reassign";
        // All Broker agents; ready agents from active ask get a "ready" badge
        const salesAgents = loadEmployees().filter(e => e.role === "Broker" && e.status !== "Inactive");
        const readyAgentIds = new Set(activeAsk ? activeAsk.responses.filter(r => r.answer === "ready").map(r => r.employeeId) : []);
        const sortedAgents = [...salesAgents].sort((a, b) => (readyAgentIds.has(b.id) ? 1 : 0) - (readyAgentIds.has(a.id) ? 1 : 0));
        const selectedAgent = salesAgents.find(e => e.id === qaAgentId);
        // Lead pool based on mode — always exclude leads already owned by selected agent
        const leadPool = isReassign
          ? leads.filter(l => !!l.assignedToId && l.assignedToId !== qaAgentId)
          : leads.filter(l => !l.assignedToId);
        const qaFiltered = leadPool.filter(l =>
          !qaLeadSearch ||
          l.clientName.toLowerCase().includes(qaLeadSearch.toLowerCase()) ||
          l.clientNumber.includes(qaLeadSearch)
        );
        const allSel = qaFiltered.length > 0 && qaFiltered.every(l => qaSelectedLeadIds.has(l.id));
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
              {/* Header */}
              <div className="bg-gradient-to-br from-[#0B4F4B] to-[#063C39] px-6 py-5 flex items-center gap-3 shrink-0">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-white/15">
                  {isReassign ? <ArrowLeftRight className="h-5 w-5 text-white" /> : <UserPlus className="h-5 w-5 text-white" />}
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-[#8FD4C6]">{isReassign ? "Reassign" : "Assign"} Leads</p>
                  <h2 className="text-lg font-bold text-white">
                    {isReassign ? `${leadPool.length} assigned lead${leadPool.length !== 1 ? "s" : ""}` : `${leadPool.length} unassigned lead${leadPool.length !== 1 ? "s" : ""}`}
                  </h2>
                </div>
                <button onClick={() => setShowQuickAssign(false)} className="ml-auto text-white/60 hover:text-white">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-6 space-y-5">
                {/* Agent picker — ready agents sorted first */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {isReassign ? "Reassign to" : "Assign to"}
                    {readyAgentIds.size > 0 && <span className="ml-2 text-emerald-500">{readyAgentIds.size} ready from Lead Ask</span>}
                  </label>
                  <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto pr-1">
                    {sortedAgents.map(e => (
                      <button key={e.id} onClick={() => { setQaAgentId(e.id); setQaSelectedLeadIds(new Set()); }}
                        className={cn("flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition",
                          qaAgentId === e.id
                            ? "border-[#0B4F4B] bg-[#0B4F4B] text-white"
                            : readyAgentIds.has(e.id)
                              ? "border-emerald-400 bg-emerald-50 text-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-300 hover:border-emerald-500"
                              : "border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#0B4F4B]"
                        )}>
                        {qaAgentId === e.id ? <Check className="h-3.5 w-3.5 shrink-0" /> : readyAgentIds.has(e.id) ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" /> : null}
                        <span className="truncate font-medium">{e.name}</span>
                        {readyAgentIds.has(e.id) && qaAgentId !== e.id && <span className="ml-auto shrink-0 text-[10px] font-bold text-emerald-600">READY</span>}
                      </button>
                    ))}
                  </div>
                </div>
                {/* Lead picker with search — in reassign mode, prompt to select agent first */}
                {isReassign && !qaAgentId ? (
                  <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-6 text-center">
                    <ArrowLeftRight className="mx-auto mb-2 h-6 w-6 text-slate-300" />
                    <p className="text-sm text-slate-400">Select an agent above to see their leads</p>
                  </div>
                ) : null}
                {(!isReassign || qaAgentId) && <div>
                  <div className="mb-2 flex items-center gap-2">
                    <div className="flex flex-1 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5">
                      <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <input value={qaLeadSearch} onChange={e => { setQaLeadSearch(e.target.value); setQaSelectedLeadIds(new Set()); }}
                        placeholder="Search by name or phone…"
                        className="flex-1 bg-transparent text-xs text-slate-700 dark:text-slate-200 placeholder:text-slate-400 outline-none" />
                    </div>
                    <span className="text-xs text-slate-400 shrink-0">{qaFiltered.length}</span>
                    <button onClick={() => setQaSelectedLeadIds(allSel ? new Set() : new Set(qaFiltered.map(l => l.id)))}
                      className="text-xs font-semibold text-[#0B4F4B] dark:text-[#8FD4C6] hover:underline whitespace-nowrap">
                      {allSel ? "Deselect all" : "Select all"}
                    </button>
                  </div>
                  {qaFiltered.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-6 text-center text-sm text-slate-400">
                      {leadPool.length === 0
                        ? (isReassign ? "No assigned leads." : "No unassigned leads.")
                        : "No leads match your search."}
                    </p>
                  ) : (
                    <div className="rounded-xl border border-[#DCE9E6] dark:border-slate-700 divide-y divide-[#DCE9E6] dark:divide-slate-700 max-h-56 overflow-y-auto">
                      {qaFiltered.map(l => (
                        <label key={l.id} className="flex items-center gap-3 px-4 py-2.5 cursor-pointer hover:bg-[#E8F3F1] dark:hover:bg-[#133E3C]">
                          <input type="checkbox"
                            checked={qaSelectedLeadIds.has(l.id)}
                            onChange={ev => setQaSelectedLeadIds(prev => {
                              const next = new Set(prev);
                              ev.target.checked ? next.add(l.id) : next.delete(l.id);
                              return next;
                            })}
                            className="accent-[#0B4F4B]"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{l.clientName}</p>
                            <p className="truncate text-xs text-slate-400">
                              {l.status} · {l.interestType}
                              {isReassign && l.assignedToName && <span className="ml-1 text-amber-500">· {l.assignedToName}</span>}
                            </p>
                          </div>
                        </label>
                      ))}
                    </div>
                  )}
                </div>}
              </div>
              <div className="border-t border-[#DCE9E6] dark:border-slate-800 px-6 py-4 flex justify-between items-center shrink-0">
                <p className="text-xs text-slate-400">{qaSelectedLeadIds.size} lead{qaSelectedLeadIds.size !== 1 ? "s" : ""} selected</p>
                <div className="flex gap-2">
                  <button onClick={() => setShowQuickAssign(false)}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">
                    Cancel
                  </button>
                  <button
                    disabled={!qaAgentId || qaSelectedLeadIds.size === 0}
                    onClick={() => {
                      qaSelectedLeadIds.forEach(leadId => {
                        assignLead(leadId, qaAgentId, selectedAgent!.name, identity.employeeId, identity.employeeName, readyAgentIds.has(qaAgentId));
                      });
                      refresh();
                      setShowQuickAssign(false);
                    }}
                    className="flex items-center gap-2 rounded-xl bg-[#0B4F4B] px-5 py-2 text-sm font-semibold text-white hover:bg-[#063C39] disabled:opacity-50 disabled:cursor-not-allowed transition"
                  >
                    {isReassign ? <ArrowLeftRight className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                    {isReassign ? "Reassign" : "Assign"} {qaSelectedLeadIds.size > 0 ? qaSelectedLeadIds.size : ""} lead{qaSelectedLeadIds.size !== 1 ? "s" : ""}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {showForm  && <LeadForm identity={identity} onSave={() => { refresh(); setShowForm(false); }} onClose={() => setShowForm(false)} />}
      {editLead  && <LeadForm identity={identity} editLead={editLead} onSave={() => { refresh(); setEditLead(null); }} onClose={() => setEditLead(null)} />}
      {showImport && <CsvImportModal identity={identity} onDone={() => refresh()} onClose={() => setShowImport(false)} />}
      {showBulkAssign && <BulkAssignModal leadIds={Array.from(selectedIds)} identity={identity} onDone={() => { refresh(); setSelectedIds(new Set()); }} onClose={() => setShowBulkAssign(false)} />}

      {/* ── Ask Sales dialog ── */}
      {showAskDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
            <div className="bg-gradient-to-br from-[#0B4F4B] to-[#063C39] px-6 py-6 flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-white/15">
                <Megaphone className="h-5 w-5 text-white" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-[#8FD4C6]">Lead Ask</p>
                <h2 className="text-lg font-bold text-white">Ask Sales Team</h2>
              </div>
              <button onClick={() => setShowAskDialog(false)} className="ml-auto text-white/60 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6 space-y-5">
              {/* Message */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Message to agents
                </label>
                <textarea
                  rows={3}
                  value={askMessage}
                  onChange={e => setAskMessage(e.target.value)}
                  placeholder="e.g. We have 5 urgent fresh leads. Who is ready to take them now?"
                  className="w-full resize-none rounded-xl border border-[#DCE9E6] dark:border-slate-700 bg-transparent px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none transition focus:border-[#0B4F4B] focus:ring-2 focus:ring-[#0B4F4B]/20"
                />
              </div>

              {/* Target */}
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Who to ask
                </label>
                <div className="flex gap-2 mb-3">
                  {(["all", "select"] as const).map(m => (
                    <button key={m} onClick={() => setAskTargetMode(m)}
                      className={cn("flex-1 rounded-xl border py-2 text-sm font-medium transition",
                        askTargetMode === m
                          ? "border-[#0B4F4B] bg-[#0B4F4B] text-white"
                          : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#0B4F4B]"
                      )}>
                      {m === "all" ? "All Sales Agents" : "Select Specific"}
                    </button>
                  ))}
                </div>
                {askTargetMode === "select" && (
                  <div className="rounded-xl border border-[#DCE9E6] dark:border-slate-700 divide-y divide-[#DCE9E6] dark:divide-slate-700 max-h-48 overflow-y-auto">
                    {loadEmployees().filter(e => e.role === "Broker" && e.status !== "Inactive").map(e => (
                      <label key={e.id} className="flex items-center gap-3 px-4 py-2.5 cursor-pointer hover:bg-[#E8F3F1] dark:hover:bg-[#133E3C]">
                        <input type="checkbox"
                          checked={askSelectedIds.has(e.id)}
                          onChange={ev => {
                            setAskSelectedIds(prev => {
                              const next = new Set(prev);
                              ev.target.checked ? next.add(e.id) : next.delete(e.id);
                              return next;
                            });
                          }}
                          className="accent-[#0B4F4B]"
                        />
                        <span className="text-sm text-slate-700 dark:text-slate-200">{e.name}</span>
                        <span className="ml-auto text-xs text-slate-400">{e.role}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-1">
                <button onClick={() => setShowAskDialog(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">
                  Cancel
                </button>
                <button
                  disabled={!askMessage.trim() || (askTargetMode === "select" && askSelectedIds.size === 0)}
                  onClick={() => {
                    addLeadAsk({
                      message: askMessage.trim(),
                      targetIds: askTargetMode === "all" ? "all" : Array.from(askSelectedIds),
                      createdById: identity.employeeId,
                      createdByName: identity.employeeName,
                      createdAt: new Date().toISOString(),
                    });
                    setAskMessage(""); setAskSelectedIds(new Set());
                    setShowAskDialog(false); setShowAskResponses(true);
                  }}
                  className="flex items-center gap-2 rounded-xl bg-[#0B4F4B] px-5 py-2 text-sm font-semibold text-white hover:bg-[#063C39] disabled:opacity-50 disabled:cursor-not-allowed transition"
                >
                  <Megaphone className="h-4 w-4" /> Send Ask
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Ask Responses dialog ── */}
      {showAskResponses && activeAsk && (() => {
        const brokers = loadEmployees().filter(e => e.role === "Broker" && e.status !== "Inactive");
        const targeted = activeAsk.targetIds === "all"
          ? brokers
          : brokers.filter(e => (activeAsk.targetIds as string[]).includes(e.id));
        const readyIds = new Set(activeAsk.responses.filter(r => r.answer === "ready").map(r => r.employeeId));
        const notReadyIds = new Set(activeAsk.responses.filter(r => r.answer === "not_ready").map(r => r.employeeId));
        const freshUnassigned = leads.filter(l => !l.assignedToId);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="w-full max-w-lg rounded-3xl bg-white dark:bg-slate-900 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
              {/* header */}
              <div className="bg-gradient-to-br from-[#0B4F4B] to-[#063C39] px-6 py-5 flex items-start gap-3 shrink-0">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-white/15 shrink-0">
                  <Megaphone className="h-5 w-5 text-white" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-widest text-[#8FD4C6]">Lead Ask · Responses</p>
                  <p className="mt-0.5 text-sm text-white/80 truncate">{activeAsk.message}</p>
                </div>
                <button onClick={() => setShowAskResponses(false)} className="text-white/60 hover:text-white shrink-0">
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* response list */}
              <div className="overflow-y-auto flex-1">
                <div className="divide-y divide-[#DCE9E6] dark:divide-slate-800">
                  {targeted.map(e => {
                    const isReady    = readyIds.has(e.id);
                    const isNotReady = notReadyIds.has(e.id);
                    const waiting    = !isReady && !isNotReady;
                    return (
                      <div key={e.id} className="flex items-center gap-3 px-5 py-3.5">
                        <div className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-bold",
                          isReady ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400"
                          : isNotReady ? "bg-slate-100 text-slate-500 dark:bg-slate-800"
                          : "bg-amber-50 text-amber-600 dark:bg-amber-900/20 dark:text-amber-400"
                        )}>
                          {isReady ? <CheckCircle2 className="h-5 w-5" />
                            : isNotReady ? <XCircle className="h-5 w-5" />
                            : <Loader2 className="h-4 w-4 animate-spin" />}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">{e.name}</p>
                          <p className={cn("text-xs font-medium",
                            isReady ? "text-emerald-600 dark:text-emerald-400"
                            : isNotReady ? "text-slate-400"
                            : "text-amber-500 dark:text-amber-400"
                          )}>
                            {isReady ? "Ready — waiting for leads" : isNotReady ? "Not ready right now" : "Waiting for response…"}
                          </p>
                        </div>
                        {isReady && (
                          <button
                            onClick={() => { setAskAssignAgent({ id: e.id, name: e.name }); setAskAssignLeadIds(new Set()); }}
                            className="flex items-center gap-1.5 rounded-xl bg-[#0B4F4B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#063C39] transition shrink-0"
                          >
                            <UserPlus className="h-3.5 w-3.5" /> Assign leads
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* footer */}
              <div className="border-t border-[#DCE9E6] dark:border-slate-800 px-5 py-3.5 flex justify-between items-center shrink-0">
                <p className="text-xs text-slate-400">
                  {readyIds.size} ready · {notReadyIds.size} not ready · {targeted.length - readyIds.size - notReadyIds.size} waiting
                </p>
                <button
                  onClick={() => { closeLeadAsk(activeAsk.id); setShowAskResponses(false); }}
                  className="rounded-xl border border-rose-200 dark:border-rose-800 px-3 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/20 transition"
                >
                  Close ask
                </button>
              </div>

              {/* quick assign sub-panel */}
              {askAssignAgent && (() => {
                const allLeads = leads;
                const askLeadPool = askLeadFilter === "unassigned"
                  ? allLeads.filter(l => !l.assignedToId)
                  : allLeads;
                const askFiltered = askLeadPool.filter(l =>
                  !askLeadSearch ||
                  l.clientName.toLowerCase().includes(askLeadSearch.toLowerCase()) ||
                  l.clientNumber.includes(askLeadSearch)
                );
                const unassignedCount = allLeads.filter(l => !l.assignedToId).length;
                const allSel = askFiltered.length > 0 && askFiltered.every(l => askAssignLeadIds.has(l.id));
                return (
                  <div className="border-t border-[#DCE9E6] dark:border-slate-800 bg-[#F5F8F7] dark:bg-slate-950 p-5">
                    <div className="mb-3 flex items-center justify-between">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        Assign leads → <span className="text-[#0B4F4B] dark:text-[#8FD4C6]">{askAssignAgent.name}</span>
                      </p>
                      <button onClick={() => { setAskAssignAgent(null); setAskAssignLeadIds(new Set()); setAskLeadSearch(""); }} className="text-slate-400 hover:text-slate-600"><X className="h-4 w-4" /></button>
                    </div>
                    {/* Toggle pills */}
                    <div className="mb-2 flex gap-1.5">
                      <button onClick={() => { setAskLeadFilter("all"); setAskAssignLeadIds(new Set()); }}
                        className={cn("rounded-full px-3 py-1 text-[11px] font-semibold transition", askLeadFilter === "all" ? "bg-[#0B4F4B] text-white" : "bg-white text-slate-500 border border-slate-200 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400")}>
                        All leads ({allLeads.length})
                      </button>
                      <button onClick={() => { setAskLeadFilter("unassigned"); setAskAssignLeadIds(new Set()); }}
                        className={cn("rounded-full px-3 py-1 text-[11px] font-semibold transition", askLeadFilter === "unassigned" ? "bg-emerald-500 text-white" : "bg-white text-slate-500 border border-slate-200 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-400")}>
                        Unassigned ({unassignedCount})
                      </button>
                    </div>
                    {/* Search row */}
                    <div className="mb-2 flex items-center gap-2">
                      <div className="flex flex-1 items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5">
                        <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <input value={askLeadSearch} onChange={e => { setAskLeadSearch(e.target.value); setAskAssignLeadIds(new Set()); }}
                          placeholder="Search by name or phone…"
                          className="flex-1 bg-transparent text-xs text-slate-700 dark:text-slate-200 placeholder:text-slate-400 outline-none" />
                      </div>
                      <button onClick={() => setAskAssignLeadIds(allSel ? new Set() : new Set(askFiltered.map(l => l.id)))}
                        className="text-xs font-semibold text-[#0B4F4B] dark:text-[#8FD4C6] hover:underline whitespace-nowrap">
                        {allSel ? "Deselect all" : "Select all"}
                      </button>
                    </div>
                    {askFiltered.length === 0 ? (
                      <p className="text-xs text-slate-400 py-2 text-center">No leads match.</p>
                    ) : (
                      <div className="rounded-xl border border-[#DCE9E6] dark:border-slate-700 divide-y divide-[#DCE9E6] dark:divide-slate-700 max-h-44 overflow-y-auto bg-white dark:bg-slate-900">
                        {askFiltered.map(l => (
                          <label key={l.id} className="flex items-center gap-3 px-4 py-2.5 cursor-pointer hover:bg-[#E8F3F1] dark:hover:bg-[#133E3C]">
                            <input type="checkbox"
                              checked={askAssignLeadIds.has(l.id)}
                              onChange={ev => {
                                setAskAssignLeadIds(prev => {
                                  const next = new Set(prev);
                                  ev.target.checked ? next.add(l.id) : next.delete(l.id);
                                  return next;
                                });
                              }}
                              className="accent-[#0B4F4B]"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{l.clientName}</p>
                              <p className="truncate text-xs text-slate-400">
                                {l.status} · {l.interestType}
                                {l.assignedToName ? <span className="ml-1 text-amber-500">· {l.assignedToName}</span> : <span className="ml-1 text-emerald-500">· Unassigned</span>}
                              </p>
                            </div>
                          </label>
                        ))}
                      </div>
                    )}
                    <div className="mt-3 flex justify-end">
                      <button
                        disabled={askAssignLeadIds.size === 0}
                        onClick={() => {
                          askAssignLeadIds.forEach(leadId => {
                            assignLead(leadId, askAssignAgent.id, askAssignAgent.name, identity.employeeId, identity.employeeName, true);
                          });
                          refresh();
                          setAskAssignAgent(null);
                          setAskAssignLeadIds(new Set());
                          setAskLeadSearch("");
                        }}
                        className="flex items-center gap-2 rounded-xl bg-[#0B4F4B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#063C39] disabled:opacity-50 disabled:cursor-not-allowed transition"
                      >
                        <UserPlus className="h-4 w-4" />
                        Assign {askAssignLeadIds.size > 0 ? askAssignLeadIds.size : ""} lead{askAssignLeadIds.size !== 1 ? "s" : ""}
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        );
      })()}

      {/* Floating bulk action bar */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-2xl border border-[#DCE9E6] bg-white px-5 py-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
          <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{selectedIds.size} selected</span>
          <Button variant="outline" size="sm" onClick={() => setSelectedIds(new Set())}>Clear</Button>
          <Button size="sm" onClick={() => setShowBulkAssign(true)} className="bg-[#0B4F4B] hover:bg-[#093E3B] text-white">
            <UserPlus className="mr-1.5 h-3.5 w-3.5" /> Assign
          </Button>
        </div>
      )}
    </div>
  );
}
