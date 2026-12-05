"use client";

import { useEffect, useState } from "react";
import {
  AlertTriangle, BadgeCheck, Bell, Briefcase, Building2, CalendarDays,
  Check, CheckCircle2, Download, Eye, FileText, Hash, Home, KeyRound, Lock, Mail, MapPin, Package, Paperclip, Phone, Plus, RefreshCw, RotateCcw, Trash2, User, X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { WAIcon } from "@/components/ui/wa-icon";
import { PrototypeLinkNote } from "@/components/prototype-link-note";
import { useIdentity } from "@/components/identity-context";
import { getAppBaseUrl } from "@/lib/app-base-url";
import { buildWelcomeMessage } from "@/lib/welcome-message";
import Link from "next/link";
import { nameInitials, avatarBg, fmtEGPFull } from "@/lib/format";
import { loadEmployees, updateEmployee, generateEmployeeCode, isWelcomeTokenExpired, resendWelcomeToken, hasLoginCredential, type Employee } from "@/lib/employees-store";
import {
  loadEmployeeDocs, requestDoc, employeeSubmitWithAttachment,
  markDocReceived, resetDoc, attachDocFile, removeDocAttachment,
  addCustomDoc, deleteDoc, onEmployeeDocsChanged,
  type EmployeeDocument, type DocStatus,
} from "@/lib/employee-documents-store";

interface Props {
  employeeId: string;
  /** "admin" can request, receive, edit — "employee" can only submit requested docs */
  viewerRole?: "admin" | "employee";
  viewerName?: string;
  canSeeSalary?: boolean;
}

// ── Status config ─────────────────────────────────────────────────────────────
const STATUS_CFG: Record<DocStatus, { label: string; pill: string; dot: string }> = {
  pending:            { label: "Pending",           pill: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400",        dot: "bg-slate-300"   },
  requested:          { label: "Requested",         pill: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",     dot: "bg-amber-400"   },
  employee_submitted: { label: "Awaiting review",   pill: "bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300",            dot: "bg-sky-400"     },
  received:           { label: "Received",          pill: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300", dot: "bg-emerald-500" },
};

const ROLE_PILL: Record<string, string> = {
  "CEO / Owner":      "bg-amber-100 text-amber-700",
  "Sales Manager":    "bg-violet-100 text-violet-700",
  "Finance":          "bg-blue-100 text-blue-700",
  "Broker":           "bg-sky-100 text-sky-700",
  "Operations Admin": "bg-teal-100 text-teal-700",
  "Marketeer":        "bg-pink-100 text-pink-700",
};

function fmtDate(iso?: string) {
  if (!iso) return null;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** Normalize a local Egyptian phone to the international form wa.me expects. */
function waNumber(phone: string | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return "20" + digits.slice(1);
  if (digits.length === 10 && digits.startsWith("1")) return "20" + digits;
  return digits;
}

/** Opens WhatsApp with the welcome link only. The password is never included. */
function sendWelcomeWhatsApp(emp: Employee) {
  if (!emp.welcomeToken) return;
  const phone = waNumber(emp.phone);
  if (!phone) {
    alert("This employee has no phone number set — add one in Edit profile first.");
    return;
  }
  const base = getAppBaseUrl();
  const link = `${base}/welcome/${emp.welcomeToken}`;
  const msg = buildWelcomeMessage({
    firstName: emp.name,
    jobTitle: emp.title || emp.role,
    welcomeLink: link,
    lang: "en",
  });
  // api.whatsapp.com/send handles 4-byte UTF-8 (emoji) more reliably than wa.me on WhatsApp Desktop.
  window.open(`https://api.whatsapp.com/send?phone=${phone}&text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
}

// ── Equipment store (inline, localStorage) ───────────────────────────────────
type EquipmentItem = {
  id: string;
  employeeId: string;
  name: string;
  serialOrCode?: string;
  assignedAt: string;
  assignedBy: string;
  returnedAt?: string;
};

const EQ_KEY = "opshub_employee_equipment_v1";
const EQ_EVENT = "opshub-employee-equipment-changed";

function loadEquipment(employeeId: string): EquipmentItem[] {
  try {
    const all = JSON.parse(typeof window !== "undefined" ? (localStorage.getItem(EQ_KEY) ?? "[]") : "[]") as EquipmentItem[];
    return all.filter(e => e.employeeId === employeeId && !e.returnedAt);
  } catch { return []; }
}

function addEquipmentItem(item: EquipmentItem) {
  try {
    const all = JSON.parse(localStorage.getItem(EQ_KEY) ?? "[]") as EquipmentItem[];
    localStorage.setItem(EQ_KEY, JSON.stringify([...all, item]));
    window.dispatchEvent(new Event(EQ_EVENT));
  } catch { /* unavailable */ }
}

function markEquipmentReturned(id: string) {
  try {
    const all = JSON.parse(localStorage.getItem(EQ_KEY) ?? "[]") as EquipmentItem[];
    localStorage.setItem(EQ_KEY, JSON.stringify(
      all.map(e => e.id === id ? { ...e, returnedAt: new Date().toISOString() } : e)
    ));
    window.dispatchEvent(new Event(EQ_EVENT));
  } catch { /* unavailable */ }
}

const FULL_ACCESS_ROLES = new Set(["CEO / Owner", "Sales Manager", "Operations Admin", "Finance"]);

export function EmployeeProfile({ employeeId, viewerRole = "employee", viewerName = "Admin", canSeeSalary = false }: Props) {
  const isAdmin = viewerRole === "admin";
  const identity = useIdentity();
  const isFullAccess = FULL_ACCESS_ROLES.has(identity.employeeRole);

  const [emp, setEmp] = useState<Employee | null>(null);
  const [docs, setDocs] = useState<EmployeeDocument[]>([]);
  const [editInfo, setEditInfo] = useState(false);
  const [infoForm, setInfoForm] = useState<Partial<Employee>>({});
  const [addDocModal, setAddDocModal] = useState(false);
  const [newDoc, setNewDoc] = useState({ name: "", nameAr: "", required: false });
  const [equipment, setEquipment] = useState<EquipmentItem[]>([]);
  const [addEquipModal, setAddEquipModal] = useState(false);
  const [newEquip, setNewEquip] = useState({ name: "", serialOrCode: "" });
  const [equipConfirmReturn, setEquipConfirmReturn] = useState<string | null>(null);
  const [confirmDelDoc, setConfirmDelDoc] = useState<string | null>(null);
  const [probationDecision, setProbationDecision] = useState<"Confirmed" | "Extended" | "Let go" | null>(null);
  const [probationNotes, setProbationNotes] = useState("");
  const [receiveModal, setReceiveModal] = useState<EmployeeDocument | null>(null);
  const [receiveForm, setReceiveForm] = useState({ expiresAt: "", notes: "" });
  const [attachingDocId, setAttachingDocId] = useState<string | null>(null);
  const [attachError, setAttachError] = useState<string | null>(null);

  function refresh() {
    const e = loadEmployees().find(x => x.id === employeeId) ?? null;
    setEmp(e);
    if (e) {
      setDocs(loadEmployeeDocs(employeeId));
      setEquipment(loadEquipment(employeeId));
    }
  }

  useEffect(() => {
    refresh();
    const unsub = onEmployeeDocsChanged(refresh);
    const eqHandler = () => setEquipment(loadEquipment(employeeId));
    window.addEventListener(EQ_EVENT, eqHandler);
    return () => { unsub(); window.removeEventListener(EQ_EVENT, eqHandler); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employeeId]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (editInfo) { setEditInfo(false); return; }
      if (receiveModal) { setReceiveModal(null); return; }
      if (addDocModal) { setAddDocModal(false); return; }
      if (confirmDelDoc) { setConfirmDelDoc(null); return; }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [editInfo, receiveModal, addDocModal, confirmDelDoc]);

  if (!emp) return (
    <div className="flex h-40 items-center justify-center text-sm text-slate-400">Employee not found.</div>
  );

  const receivedCount = docs.filter(d => d.status === "received").length;
  const requiredTotal = docs.filter(d => d.required).length;
  const requiredReceived = docs.filter(d => d.required && d.status === "received").length;

  function saveInfo() { updateEmployee(employeeId, infoForm); setEditInfo(false); refresh(); }

  function handleAddDoc() {
    if (!newDoc.name.trim()) return;
    addCustomDoc({ employeeId, name: newDoc.name.trim(), nameAr: newDoc.nameAr.trim(), required: newDoc.required, status: "pending" });
    setNewDoc({ name: "", nameAr: "", required: false });
    setAddDocModal(false);
    refresh();
  }

  function handleMarkReceived() {
    if (!receiveModal) return;
    markDocReceived(employeeId, receiveModal.id, viewerName, {
      expiresAt: receiveForm.expiresAt || undefined,
      notes: receiveForm.notes || undefined,
    });
    setReceiveModal(null);
    setReceiveForm({ expiresAt: "", notes: "" });
    refresh();
  }

  function handleFileAttach(docId: string, file: File) {
    setAttachError(null);
    const MAX_MB = 5;
    if (file.size > MAX_MB * 1024 * 1024) {
      setAttachError(`File too large — max ${MAX_MB} MB.`);
      return;
    }
    setAttachingDocId(docId);
    const reader = new FileReader();
    reader.onload = () => {
      attachDocFile(employeeId, docId, {
        fileName: file.name,
        fileType: file.type,
        fileSizeBytes: file.size,
        dataUrl: reader.result as string,
        attachedAt: new Date().toISOString(),
        attachedBy: viewerName,
      });
      setAttachingDocId(null);
      refresh();
    };
    reader.onerror = () => { setAttachError("Failed to read file."); setAttachingDocId(null); };
    reader.readAsDataURL(file);
  }

  const initials = nameInitials(emp.name);
  const avatarClass = avatarBg(emp.name);

  function openAttachment(dataUrl: string, fileType: string) {
    const parts = dataUrl.split(",");
    const bytes = atob(parts[1]);
    const buf = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) buf[i] = bytes.charCodeAt(i);
    const blob = new Blob([buf], { type: fileType });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank");
    // Revoke after a short delay so the new tab has time to load
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  function downloadAttachment(dataUrl: string, fileType: string, fileName: string) {
    const parts = dataUrl.split(",");
    const bytes = atob(parts[1]);
    const buf = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) buf[i] = bytes.charCodeAt(i);
    const blob = new Blob([buf], { type: fileType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5_000);
  }

  return (
    <div className="space-y-5">

      {/* ── Header card ── */}
      <div className="rounded-3xl border border-[#DCE9E6] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-5 p-6 sm:flex-row sm:items-start sm:gap-6">
          {emp.photoData ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={emp.photoData} alt={emp.name} className="h-20 w-20 shrink-0 rounded-2xl object-cover" />
          ) : (
            <div className={`grid h-20 w-20 shrink-0 place-items-center rounded-2xl text-2xl font-bold ${avatarClass}`}>
              {initials}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-slate-950 dark:text-white">{emp.name}</h2>
              {emp.employeeCode && (
                <span className="flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-mono font-semibold text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                  <Hash className="h-3 w-3" />{emp.employeeCode}
                </span>
              )}
            </div>
            {emp.title && <p className="mt-0.5 text-sm font-medium text-slate-500">{emp.title}</p>}
            <div className="mt-2 flex flex-wrap gap-2">
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${ROLE_PILL[emp.role] ?? "bg-slate-100 text-slate-600"}`}>{emp.role}</span>
              <span className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${["Active","In field"].includes(emp.status) ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${["Active","In field"].includes(emp.status) ? "bg-emerald-500" : "bg-slate-400"}`} />
                {emp.status}
              </span>
              <span className="rounded-full bg-[#E8F3F1] px-2.5 py-0.5 text-xs font-semibold text-[#0B4F4B] dark:bg-[#133E3C] dark:text-[#8FD4C6]">{emp.department}</span>
              {emp.probationEndDate && !emp.probationOutcome && (() => {
                const endMs = new Date(emp.probationEndDate + "T00:00:00").getTime();
                const diffDays = Math.round((endMs - Date.now()) / 86400000);
                const isOver = diffDays < 0;
                const label = isOver
                  ? `Probation ended ${Math.abs(diffDays)}d ago`
                  : diffDays === 0 ? "Probation ends today"
                  : diffDays <= 7 ? `Probation ends in ${diffDays}d`
                  : `On probation until ${new Date(emp.probationEndDate + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;
                return (
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${isOver || diffDays <= 7 ? "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300" : "bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"}`}>
                    ⏳ {label}
                  </span>
                );
              })()}
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {/* No login account yet — full-access users can jump directly to the Users tab and set it up. */}
            {/* Login state is driven by whether a password digest is set (hasLoginCredential). */}
            {!hasLoginCredential(emp) && isFullAccess && (
              <Link
                href={`/admin?tab=users&linkEmployee=${encodeURIComponent(emp.id)}`}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B4F4B] px-3 py-1.5 text-sm font-semibold text-white hover:bg-[#0B4F4B]/90"
                title="Create the login credentials for this employee"
              >
                <KeyRound className="h-4 w-4" /> Create login account
              </Link>
            )}
            {!hasLoginCredential(emp) && !isFullAccess && (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300" title="Only a full-access user can create login credentials">
                <Lock className="h-3.5 w-3.5" /> Login pending — a full-access user will set it up
              </span>
            )}
            {/* Welcome invite — live token: anyone with edit can send. Expired/used/missing: full-access can reissue. */}
            {(() => {
              const live = !!emp.welcomeToken && !emp.welcomeTokenUsedAt && !isWelcomeTokenExpired(emp);
              if (live) {
                return (
                  <span className="inline-flex flex-col gap-1">
                  <button
                    onClick={() => sendWelcomeWhatsApp(emp)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300"
                    title="Send a one-time welcome link to the candidate on WhatsApp — the password is never included in the message"
                  >
                    <WAIcon className="h-4 w-4" /> Send welcome on WhatsApp
                  </button>
                  <PrototypeLinkNote />
                  </span>
                );
              }
              if (hasLoginCredential(emp) && isFullAccess) {
                return (
                  <span className="inline-flex flex-col gap-1">
                  <button
                    onClick={() => {
                      const token = resendWelcomeToken(emp.id);
                      if (token) sendWelcomeWhatsApp({ ...emp, welcomeToken: token, welcomeTokenUsedAt: undefined });
                      refresh();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:border-emerald-200 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    title="Generate a fresh welcome link (the password is not changed) and open WhatsApp to share it"
                  >
                    <WAIcon className="h-4 w-4" /> Send a new welcome link
                  </button>
                  <PrototypeLinkNote />
                  </span>
                );
              }
              return null;
            })()}
            {isAdmin && (
              <Button onClick={() => { setInfoForm({ name: emp.name, title: emp.title, employeeCode: emp.employeeCode, salary: emp.salary, showSalaryToEmployee: emp.showSalaryToEmployee ?? false, phone: emp.phone, address: emp.address ?? "", manager: emp.manager ?? "", email: emp.email, joined: emp.joined }); setEditInfo(true); }}
                variant="outline" className="border-[#DCE9E6] text-sm">
                Edit profile
              </Button>
            )}
          </div>
        </div>

        {/* Info grid */}
        <div className="grid grid-cols-2 gap-px border-t border-[#DCE9E6] bg-[#DCE9E6] dark:border-slate-800 dark:bg-slate-800 sm:grid-cols-3 lg:grid-cols-4">
          {[
            { icon: Hash,         label: "Employee Code",   value: emp.employeeCode || "—" },
            { icon: Briefcase,    label: "Title",           value: emp.title || "—" },
            { icon: Building2,    label: "Department",      value: emp.department || "—" },
            { icon: User,         label: "Direct Manager",  value: emp.manager || "—" },
            { icon: Mail,         label: "Email",           value: emp.email || "—" },
            { icon: Phone,        label: "Phone",           value: emp.phone || "—" },
            { icon: Home,         label: "Address",         value: emp.address || emp.location || "—" },
            { icon: CalendarDays, label: "Hiring Date",     value: emp.joined ? (emp.joined.match(/^\d{4}-\d{2}-\d{2}$/) ? new Date(emp.joined + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : emp.joined) : "—" },
            ...(emp.probationEndDate ? [{
              icon: CalendarDays,
              label: "Probation ends",
              value: (() => {
                const d = new Date(emp.probationEndDate + "T00:00:00");
                const today = new Date(); today.setHours(0,0,0,0);
                const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
                const label = d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
                if (diff < 0) return `${label} (ended)`;
                if (diff === 0) return `${label} (today)`;
                if (diff <= 7) return `${label} (in ${diff}d)`;
                return label;
              })(),
            }] : []),
            ...(canSeeSalary ? [{ icon: BadgeCheck, label: "Monthly Salary", value: emp.salary ? fmtEGPFull(emp.salary) : "—" }] : []),
            ...(isAdmin ? [{
              icon: KeyRound,
              label: "Account Status",
              value: (() => {
                if (hasLoginCredential(emp)) {
                  return emp.mustChangePassword ? "Active — must change password" : "Active";
                }
                if (emp.welcomeToken && emp.welcomeTokenCreatedAt) {
                  const expired = isWelcomeTokenExpired(emp);
                  const ageDays = Math.floor((Date.now() - new Date(emp.welcomeTokenCreatedAt).getTime()) / 86400000);
                  if (expired) return `Link expired (sent ${ageDays}d ago)`;
                  return `Pending — link sent ${ageDays}d ago`;
                }
                return "No account yet";
              })(),
            }] : []),
          ].map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-start gap-3 bg-white px-5 py-4 dark:bg-slate-900">
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#6C807C]" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
                <p className="mt-0.5 truncate text-sm font-medium text-slate-800 dark:text-slate-200">{value}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── Probation outcome ── */}
      {isAdmin && emp.probationEndDate && (() => {
        const endMs = new Date(emp.probationEndDate + "T00:00:00").getTime();
        const isPast = endMs < Date.now();
        if (!isPast) return null;
        if (emp.probationOutcome) {
          return (
            <div className="rounded-3xl border border-[#DCE9E6] bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                <div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Probation outcome recorded</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    <span className={`font-bold ${emp.probationOutcome === "Confirmed" ? "text-emerald-600" : emp.probationOutcome === "Extended" ? "text-amber-600" : "text-rose-600"}`}>{emp.probationOutcome}</span>
                    {emp.probationDecidedBy ? ` · by ${emp.probationDecidedBy}` : ""}
                    {emp.probationDecidedAt ? ` · ${new Date(emp.probationDecidedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}` : ""}
                    {emp.probationNotes ? ` — ${emp.probationNotes}` : ""}
                  </p>
                </div>
              </div>
            </div>
          );
        }
        return (
          <div className="rounded-3xl border border-amber-200 bg-amber-50 p-5 shadow-sm dark:border-amber-800/40 dark:bg-amber-950/20">
            <div className="mb-4 flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <div>
                <p className="text-sm font-semibold text-amber-900 dark:text-amber-100">Probation period has ended</p>
                <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-300">Record the employment decision for {emp.name}.</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 mb-3">
              {(["Confirmed", "Extended", "Let go"] as const).map(opt => (
                <button key={opt} onClick={() => setProbationDecision(probationDecision === opt ? null : opt)}
                  className={`rounded-xl px-4 py-2 text-xs font-bold transition ${probationDecision === opt
                    ? opt === "Confirmed" ? "bg-emerald-500 text-white" : opt === "Extended" ? "bg-amber-500 text-white" : "bg-rose-500 text-white"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"}`}>
                  {opt}
                </button>
              ))}
            </div>
            {probationDecision && (
              <>
                <input
                  type="text"
                  className="mb-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  placeholder="Notes (optional)"
                  value={probationNotes}
                  onChange={e => setProbationNotes(e.target.value)}
                />
                <button
                  onClick={() => {
                    updateEmployee(emp.id, {
                      probationOutcome: probationDecision,
                      probationDecidedAt: new Date().toISOString(),
                      probationDecidedBy: identity.employeeName,
                      probationNotes: probationNotes.trim() || undefined,
                    });
                    setProbationDecision(null);
                    setProbationNotes("");
                    refresh();
                  }}
                  className="w-full rounded-xl bg-[#0B4F4B] py-2.5 text-xs font-bold text-white hover:bg-[#063C39] transition"
                >
                  Record outcome: {probationDecision}
                </button>
              </>
            )}
          </div>
        );
      })()}

      {/* ── Documents ── */}
      <div className="rounded-3xl border border-[#DCE9E6] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-[#DCE9E6] px-6 py-4 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-semibold text-slate-950 dark:text-white">HR Documents</h3>
            <p className="mt-0.5 text-xs text-slate-400">
              {receivedCount}/{docs.length} received · {requiredReceived}/{requiredTotal} required complete
            </p>
          </div>
          {isAdmin && (
            <div className="flex items-center gap-2">
              {docs.some(d => d.status === "pending") && (
                <Button
                  onClick={() => {
                    docs.filter(d => d.status === "pending").forEach(d => requestDoc(employeeId, d.id, viewerName));
                    refresh();
                  }}
                  variant="outline"
                  className="border-amber-200 text-amber-700 hover:bg-amber-50 text-xs dark:border-amber-800 dark:text-amber-300"
                  title="Request all pending documents from this employee at once"
                >
                  <Bell className="h-3.5 w-3.5 mr-1" /> Request all pending
                </Button>
              )}
              <Button onClick={() => setAddDocModal(true)} variant="outline" className="border-[#DCE9E6] text-xs">
                <Plus className="h-3.5 w-3.5 mr-1" /> Add document
              </Button>
            </div>
          )}
        </div>

        {/* Progress */}
        <div className="px-6 pt-4 pb-2 space-y-2">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div className="h-1.5 rounded-full bg-[#0B4F4B] transition-all"
              style={{ width: `${docs.length > 0 ? (receivedCount / docs.length) * 100 : 0}%` }} />
          </div>
          {attachError && (
            <p className="flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
              <X className="h-3.5 w-3.5" />{attachError}
              <button onClick={() => setAttachError(null)} className="ml-1 underline">Dismiss</button>
            </p>
          )}
        </div>

        <div className="divide-y divide-[#DCE9E6] dark:divide-slate-800">
          {docs.map(doc => {
            const cfg = STATUS_CFG[doc.status];
            return (
              <div key={doc.id} className={`flex items-start gap-4 px-6 py-4 ${doc.status === "requested" && !isAdmin ? "bg-amber-50/50 dark:bg-amber-950/10" : ""}`}>
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${cfg.dot}`} />

                {/* Doc info */}
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{doc.name}</p>
                    {doc.required && <span className="rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-500">Required</span>}
                    {doc.nameAr && <span className="text-xs text-slate-400">{doc.nameAr}</span>}
                  </div>
                  {/* Sub-line */}
                  {doc.status === "pending" && (
                    <p className="mt-0.5 text-[11px] text-slate-400">Not yet requested</p>
                  )}
                  {doc.status === "requested" && (
                    <p className="mt-0.5 text-[11px] text-amber-600 dark:text-amber-400">
                      Requested by {doc.requestedBy} · {fmtDate(doc.requestedAt)}
                    </p>
                  )}
                  {doc.status === "employee_submitted" && (
                    <p className="mt-0.5 text-[11px] text-sky-600 dark:text-sky-400">
                      Submitted by employee · {fmtDate(doc.submittedAt)} · awaiting admin review
                    </p>
                  )}
                  {doc.status === "received" && (
                    <p className="mt-0.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                      Received by {doc.receivedBy} · {fmtDate(doc.receivedAt)}
                      {doc.expiresAt && ` · Expires ${fmtDate(doc.expiresAt + "T00:00")}`}
                    </p>
                  )}
                  {doc.notes && <p className="mt-0.5 text-[11px] text-slate-400 italic">{doc.notes}</p>}
                  {/* National ID — inline preview of both sides from the job application / attachment. */}
                  {doc.name === "National ID Copy" && (() => {
                    const frontSrc = emp.idFrontData ?? doc.attachment?.dataUrl;
                    const backSrc  = emp.idBackData;
                    if (!frontSrc && !backSrc) return null;
                    return (
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        {frontSrc && <InlineIdPreview label="Front" src={frontSrc} name={emp.name} />}
                        {backSrc  && <InlineIdPreview label="Back"  src={backSrc}  name={emp.name} />}
                      </div>
                    );
                  })()}
                  {/* Attachment chip */}
                  {doc.attachment && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {/* File name + size */}
                      <span className="flex items-center gap-1.5 rounded-lg border border-[#DCE9E6] bg-[#F5F8F7] px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        <Paperclip className="h-3 w-3 shrink-0 text-slate-400" />
                        <span className="max-w-[180px] truncate">{doc.attachment.fileName}</span>
                        <span className="text-slate-400">({(doc.attachment.fileSizeBytes / 1024).toFixed(0)} KB)</span>
                      </span>
                      {/* View button */}
                      <button
                        onClick={() => openAttachment(doc.attachment!.dataUrl, doc.attachment!.fileType)}
                        className="flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100 transition dark:border-sky-800 dark:bg-sky-950/30 dark:text-sky-300"
                        title="View file in new tab"
                      >
                        <Eye className="h-3 w-3" /> View
                      </button>
                      {/* Download button */}
                      <button
                        onClick={() => downloadAttachment(doc.attachment!.dataUrl, doc.attachment!.fileType, doc.attachment!.fileName)}
                        className="flex items-center gap-1 rounded-lg border border-[#DCE9E6] bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 transition dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                        title="Download file"
                      >
                        <Download className="h-3 w-3" /> Download
                      </button>
                      {/* Remove */}
                      {isAdmin && (
                        <button onClick={() => { removeDocAttachment(employeeId, doc.id); refresh(); }}
                          className="rounded p-1 text-slate-300 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition" title="Remove attachment">
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${cfg.pill}`}>{cfg.label}</span>

                  {/* Admin actions */}
                  {isAdmin && (
                    <>
                      {(doc.status === "pending" || doc.status === "requested") && (
                        <button
                          onClick={() => requestDoc(employeeId, doc.id, viewerName)}
                          title="Request from employee"
                          className="flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300 transition"
                        >
                          <Bell className="h-3 w-3" /> Request
                        </button>
                      )}
                      {doc.status === "employee_submitted" && !doc.attachment && (
                        <button
                          onClick={() => { setReceiveModal(doc); setReceiveForm({ expiresAt: "", notes: "" }); }}
                          title="Mark as received"
                          className="flex items-center gap-1 rounded-xl border border-[#DCE9E6] bg-[#F5F8F7] px-2.5 py-1 text-[11px] font-semibold text-[#0B4F4B] hover:bg-[#E8F3F1] transition dark:border-slate-700 dark:bg-slate-800 dark:text-[#8FD4C6]"
                        >
                          <Check className="h-3 w-3" /> Receive
                        </button>
                      )}
                      {/* Attach file button */}
                      <label
                        title="Attach file"
                        className={`flex cursor-pointer items-center gap-1 rounded-xl border border-[#DCE9E6] bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 transition dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 ${attachingDocId === doc.id ? "opacity-50 pointer-events-none" : ""}`}
                      >
                        <Paperclip className="h-3 w-3" />
                        {attachingDocId === doc.id ? "Attaching…" : "Attach"}
                        <input type="file" className="sr-only"
                          onChange={e => { const f = e.target.files?.[0]; if (f) handleFileAttach(doc.id, f); e.target.value = ""; }} />
                      </label>
                      {doc.status === "received" && (
                        <button
                          onClick={() => resetDoc(employeeId, doc.id)}
                          title="Reset to pending"
                          className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-500 hover:bg-slate-100 transition dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                        >
                          <RotateCcw className="inline h-3 w-3 mr-0.5" />Reset
                        </button>
                      )}
                      {confirmDelDoc === doc.id ? (
                        <div className="flex items-center gap-1">
                          <button onClick={() => { deleteDoc(employeeId, doc.id); setConfirmDelDoc(null); refresh(); }} className="rounded px-2 py-0.5 text-[11px] bg-rose-500 text-white hover:bg-rose-600">Delete</button>
                          <button onClick={() => setConfirmDelDoc(null)} className="text-[11px] text-slate-400 hover:text-slate-600">Cancel</button>
                        </div>
                      ) : (
                        <button onClick={() => setConfirmDelDoc(doc.id)} className="rounded p-1.5 text-slate-300 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </>
                  )}

                  {/* Employee: attach+submit or submit without file when requested */}
                  {!isAdmin && doc.status === "requested" && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {/* Attach file & submit */}
                      <label className={`flex cursor-pointer items-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 transition dark:border-sky-800 dark:bg-sky-950/30 dark:text-sky-300 ${attachingDocId === doc.id ? "opacity-50 pointer-events-none" : ""}`}>
                        <Paperclip className="h-3 w-3" />
                        {attachingDocId === doc.id ? "Attaching…" : "Attach & Submit"}
                        <input type="file" className="sr-only"
                          onChange={e => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            if (f.size > 5 * 1024 * 1024) { setAttachError("File too large — max 5 MB."); return; }
                            setAttachingDocId(doc.id);
                            const reader = new FileReader();
                            reader.onload = () => {
                              employeeSubmitWithAttachment(employeeId, doc.id, {
                                fileName: f.name, fileType: f.type, fileSizeBytes: f.size,
                                dataUrl: reader.result as string,
                                attachedAt: new Date().toISOString(), attachedBy: viewerName,
                              });
                              setAttachingDocId(null); refresh();
                            };
                            reader.onerror = () => { setAttachError("Failed to read file."); setAttachingDocId(null); };
                            reader.readAsDataURL(f);
                            e.target.value = "";
                          }} />
                      </label>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {docs.length === 0 && (
            <div className="px-6 py-10 text-center">
              <FileText className="mx-auto mb-2 h-8 w-8 text-slate-200 dark:text-slate-700" />
              <p className="text-sm text-slate-400">No documents tracked yet.</p>
            </div>
          )}
        </div>
      </div>

      {/* ── Equipment ── */}
      <div className="rounded-3xl border border-[#DCE9E6] bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-[#DCE9E6] px-6 py-4 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-semibold text-slate-950 dark:text-white">Equipment &amp; Assets</h3>
            <p className="mt-0.5 text-xs text-slate-400">
              {equipment.length === 0 ? "No equipment currently assigned." : `${equipment.length} item${equipment.length === 1 ? "" : "s"} assigned`}
            </p>
          </div>
          {isAdmin && (
            <Button onClick={() => setAddEquipModal(true)} variant="outline" className="border-[#DCE9E6] text-xs">
              <Plus className="h-3.5 w-3.5 mr-1" /> Assign item
            </Button>
          )}
        </div>
        {equipment.length === 0 ? (
          <div className="px-6 py-8 text-center">
            <Package className="mx-auto mb-2 h-8 w-8 text-slate-200 dark:text-slate-700" />
            <p className="text-sm text-slate-400">No equipment assigned yet.</p>
          </div>
        ) : (
          <div className="divide-y divide-[#DCE9E6] dark:divide-slate-800">
            {equipment.map(item => (
              <div key={item.id} className="flex items-center justify-between gap-4 px-6 py-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-slate-100 dark:bg-slate-800">
                    <Package className="h-4 w-4 text-slate-500" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{item.name}</p>
                    <p className="text-[11px] text-slate-400">
                      {item.serialOrCode && <span className="font-mono">{item.serialOrCode} · </span>}
                      Assigned {fmtDate(item.assignedAt)} by {item.assignedBy}
                    </p>
                  </div>
                </div>
                {isAdmin && (
                  equipConfirmReturn === item.id ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <button onClick={() => { markEquipmentReturned(item.id); setEquipConfirmReturn(null); }} className="rounded-lg bg-rose-500 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-600">Confirm return</button>
                      <button onClick={() => setEquipConfirmReturn(null)} className="text-xs text-slate-400 hover:text-slate-600">Cancel</button>
                    </div>
                  ) : (
                    <button onClick={() => setEquipConfirmReturn(item.id)} className="shrink-0 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 transition dark:border-slate-700 dark:bg-slate-900">
                      Mark returned
                    </button>
                  )
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Edit info modal ── */}
      {editInfo && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 pt-10" onClick={() => setEditInfo(false)}>
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Edit profile — {emp.name}</h3>
              <button onClick={() => setEditInfo(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-4 w-4" /></button>
            </div>

            <div className="grid grid-cols-2 gap-4">
              {/* Employee Code + generate */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Employee Code</label>
                <div className="flex gap-2">
                  <input value={infoForm.employeeCode ?? ""}
                    onChange={e => setInfoForm(p => ({ ...p, employeeCode: e.target.value }))}
                    placeholder="EMP-001"
                    className="min-w-0 flex-1 rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
                  <button type="button"
                    onClick={() => setInfoForm(p => ({ ...p, employeeCode: generateEmployeeCode() }))}
                    className="shrink-0 rounded-xl border border-[#DCE9E6] px-2.5 py-2 text-slate-500 hover:border-[#0B4F4B] hover:text-[#0B4F4B] transition dark:border-slate-700 dark:hover:border-[#8FD4C6] dark:hover:text-[#8FD4C6]"
                    title="Auto-generate code">
                    <RefreshCw className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Name */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Employee Name</label>
                <input value={infoForm.name ?? emp.name}
                  onChange={e => setInfoForm(p => ({ ...p, name: e.target.value }))}
                  className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>

              {/* Title */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Title</label>
                <input value={infoForm.title ?? ""}
                  onChange={e => setInfoForm(p => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. Senior Broker"
                  className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>

              {/* Direct Manager */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Direct Manager</label>
                <select value={infoForm.manager ?? ""}
                  onChange={e => setInfoForm(p => ({ ...p, manager: e.target.value }))}
                  className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white">
                  <option value="">— None —</option>
                  {loadEmployees().filter(e => e.id !== employeeId).map(e => (
                    <option key={e.id} value={e.name}>{e.name} ({e.role})</option>
                  ))}
                </select>
              </div>

              {/* Email */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Email Address</label>
                <input type="email" value={infoForm.email ?? ""}
                  onChange={e => setInfoForm(p => ({ ...p, email: e.target.value }))}
                  className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>

              {/* Phone */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Phone Number</label>
                <input value={infoForm.phone ?? ""}
                  onChange={e => setInfoForm(p => ({ ...p, phone: e.target.value }))}
                  className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>

              {/* Address — full width */}
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Address</label>
                <input value={infoForm.address ?? ""}
                  onChange={e => setInfoForm(p => ({ ...p, address: e.target.value }))}
                  placeholder="Residential or work address"
                  className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>

              {/* Hiring Date */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Hiring Date</label>
                <DatePicker value={infoForm.joined ?? ""} onChange={v => setInfoForm(p => ({ ...p, joined: v }))} />
              </div>

              {/* Probation End Date */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Probation End Date</label>
                <DatePicker
                  value={infoForm.probationEndDate ?? emp.probationEndDate ?? ""}
                  onChange={v => setInfoForm(p => ({ ...p, probationEndDate: v || undefined }))}
                />
              </div>

              {/* Salary */}
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500">Monthly Salary (EGP)</label>
                <input type="number" value={infoForm.salary ?? ""}
                  onChange={e => setInfoForm(p => ({ ...p, salary: e.target.value ? Number(e.target.value) : undefined }))}
                  className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>

              {/* Salary visibility toggle — full width */}
              <div className="col-span-2">
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#DCE9E6] p-3 dark:border-slate-700">
                  <input type="checkbox"
                    checked={infoForm.showSalaryToEmployee ?? false}
                    onChange={e => setInfoForm(p => ({ ...p, showSalaryToEmployee: e.target.checked }))}
                    className="mt-0.5 accent-[#0B4F4B]" />
                  <div>
                    <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">Show salary to employee</p>
                    <p className="text-xs text-slate-400">When enabled, the employee can see their monthly salary on their own profile page.</p>
                  </div>
                </label>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditInfo(false)}>Cancel</Button>
              <Button onClick={saveInfo} className="bg-[#0B4F4B] text-white hover:bg-[#063C39]">Save changes</Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Mark received modal ── */}
      {receiveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setReceiveModal(null)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Mark as received</h3>
              <button onClick={() => setReceiveModal(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-4 w-4" /></button>
            </div>
            <p className="mb-4 text-sm text-slate-500">Confirming receipt of <b className="text-slate-800 dark:text-slate-200">{receiveModal.name}</b> for {emp.name}.</p>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500 uppercase tracking-wide">Expiry date (optional)</label>
                <input type="date" value={receiveForm.expiresAt}
                  onChange={e => setReceiveForm(p => ({ ...p, expiresAt: e.target.value }))}
                  className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500 uppercase tracking-wide">Notes (optional)</label>
                <input value={receiveForm.notes}
                  onChange={e => setReceiveForm(p => ({ ...p, notes: e.target.value }))}
                  placeholder="e.g. Original + copy on file"
                  className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setReceiveModal(null)}>Cancel</Button>
              <Button onClick={handleMarkReceived} className="bg-[#0B4F4B] text-white hover:bg-[#063C39]">
                <Check className="h-4 w-4 mr-1" /> Confirm received
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Add document modal ── */}
      {addDocModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setAddDocModal(false)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Add document</h3>
              <button onClick={() => setAddDocModal(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500 uppercase tracking-wide">Document name *</label>
                <input value={newDoc.name} onChange={e => setNewDoc(p => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Work Permit"
                  className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500 uppercase tracking-wide">Arabic name</label>
                <input value={newDoc.nameAr} onChange={e => setNewDoc(p => ({ ...p, nameAr: e.target.value }))}
                  placeholder="اسم المستند بالعربية" dir="rtl"
                  className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input type="checkbox" checked={newDoc.required} onChange={e => setNewDoc(p => ({ ...p, required: e.target.checked }))} className="accent-[#0B4F4B]" />
                <span className="text-sm text-slate-700 dark:text-slate-300">Mark as required</span>
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setAddDocModal(false)}>Cancel</Button>
              <Button onClick={handleAddDoc} disabled={!newDoc.name.trim()} className="bg-[#0B4F4B] text-white hover:bg-[#063C39]">Add</Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Assign equipment modal ── */}
      {addEquipModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setAddEquipModal(false)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Assign equipment</h3>
              <button onClick={() => setAddEquipModal(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500 uppercase tracking-wide">Item name *</label>
                <input value={newEquip.name} onChange={e => setNewEquip(p => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. MacBook Pro 14, iPhone 14, Access card"
                  className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500 uppercase tracking-wide">Serial / Code (optional)</label>
                <input value={newEquip.serialOrCode} onChange={e => setNewEquip(p => ({ ...p, serialOrCode: e.target.value }))}
                  placeholder="e.g. SN-12345 or CARD-007"
                  className="w-full rounded-xl border border-[#DCE9E6] px-3 py-2 text-sm outline-none focus:border-[#0B4F4B] dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setAddEquipModal(false)}>Cancel</Button>
              <Button
                onClick={() => {
                  if (!newEquip.name.trim()) return;
                  addEquipmentItem({
                    id: `eq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                    employeeId,
                    name: newEquip.name.trim(),
                    serialOrCode: newEquip.serialOrCode.trim() || undefined,
                    assignedAt: new Date().toISOString(),
                    assignedBy: viewerName,
                  });
                  setNewEquip({ name: "", serialOrCode: "" });
                  setAddEquipModal(false);
                }}
                disabled={!newEquip.name.trim()}
                className="bg-[#0B4F4B] text-white hover:bg-[#063C39]"
              >
                Assign
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function InlineIdPreview({ label, src, name }: { label: string; src: string; name: string }) {
  function download() {
    const a = document.createElement("a");
    a.href = src;
    a.download = `${name.replace(/\s+/g, "_")}-national-id-${label.toLowerCase()}.jpg`;
    a.click();
  }
  return (
    <figure className="overflow-hidden rounded-xl border border-[#DCE9E6] bg-white dark:border-slate-700 dark:bg-slate-900">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={`National ID ${label}`} className="h-28 w-full object-cover" />
      <figcaption className="flex items-center justify-between gap-2 border-t border-[#DCE9E6] bg-[#F5F8F7] px-2 py-1 dark:border-slate-700 dark:bg-slate-800">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</span>
        <div className="flex items-center gap-1">
          <a href={src} target="_blank" rel="noreferrer" className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-sky-700 hover:bg-sky-50 dark:text-sky-300 dark:hover:bg-sky-950/30">View</a>
          <button onClick={download} className="rounded px-1.5 py-0.5 text-[11px] font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">Download</button>
        </div>
      </figcaption>
    </figure>
  );
}

