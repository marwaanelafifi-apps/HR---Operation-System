"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { rolePillClass } from "@/lib/category-palette";
import {
  AlertTriangle, BadgeCheck, Briefcase, Building2, CalendarDays, CheckCircle2, Hash, Home, KeyRound, Lock, Mail, Phone, User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { WAIcon } from "@/components/ui/wa-icon";
import { PrototypeLinkNote } from "@/components/prototype-link-note";
import { useIdentity } from "@/components/identity-context";
import { getAppBaseUrl } from "@/lib/app-base-url";
import { buildWelcomeMessage } from "@/lib/welcome-message";
import { nameInitials, avatarBg, fmtEGPFull, toWhatsAppNumber } from "@/lib/format";
import { loadEmployees, updateEmployee, isWelcomeTokenExpired, resendWelcomeToken, hasLoginCredential, type Employee } from "@/lib/employees-store";
import { loadEmployeeDocs, onEmployeeDocsChanged, type EmployeeDocument } from "@/lib/employee-documents-store";
import { DocumentsSection } from "./documents-section";
import { EquipmentSection } from "./equipment-section";
import { EditProfileDialog } from "./edit-profile-dialog";

interface Props {
  employeeId: string;
  /** "admin" can request, receive, edit — "employee" can only submit requested docs */
  viewerRole?: "admin" | "employee";
  viewerName?: string;
  canSeeSalary?: boolean;
}

/** Opens WhatsApp with the welcome link only. The password is never included.
 *  Returns false when the employee has no usable phone number (nothing is opened). */
function sendWelcomeWhatsApp(emp: Employee): boolean {
  if (!emp.welcomeToken) return true;
  const phone = toWhatsAppNumber(emp.phone);
  if (!phone) return false;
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
  return true;
}

const NO_PHONE_NOTICE = "This employee has no phone number set — add one in Edit profile first.";

const FULL_ACCESS_ROLES = new Set(["CEO / Owner", "Sales Manager", "Operations Admin", "Finance"]);

export function EmployeeProfile({ employeeId, viewerRole = "employee", viewerName = "Admin", canSeeSalary = false }: Props) {
  const isAdmin = viewerRole === "admin";
  const identity = useIdentity();
  const isFullAccess = FULL_ACCESS_ROLES.has(identity.employeeRole);

  const [emp, setEmp] = useState<Employee | null>(null);
  const [docs, setDocs] = useState<EmployeeDocument[]>([]);
  const [editInfo, setEditInfo] = useState(false);
  const [noPhone, setNoPhone] = useState(false);
  const [infoForm, setInfoForm] = useState<Partial<Employee>>({});
  const [probationDecision, setProbationDecision] = useState<"Confirmed" | "Extended" | "Let go" | null>(null);
  const [probationNotes, setProbationNotes] = useState("");

  function refresh() {
    const e = loadEmployees().find(x => x.id === employeeId) ?? null;
    setEmp(e);
    if (e) {
      setDocs(loadEmployeeDocs(employeeId));
    }
  }

  useEffect(() => {
    refresh();
    return onEmployeeDocsChanged(refresh);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employeeId]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (editInfo) { setEditInfo(false); return; }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [editInfo]);

  if (!emp) return (
    <div className="flex h-40 items-center justify-center text-sm text-slate-400">Employee not found.</div>
  );

  function saveInfo() { updateEmployee(employeeId, infoForm); setEditInfo(false); refresh(); }

  const initials = nameInitials(emp.name);
  const avatarClass = avatarBg(emp.name);

  return (
    <div className="space-y-5">

      {/* ── Header card ── */}
      <div className="rounded-3xl border border-brand-100 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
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
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${rolePillClass(emp.role)}`}>{emp.role}</span>
              <span className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${["Active","In field"].includes(emp.status) ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${["Active","In field"].includes(emp.status) ? "bg-emerald-500" : "bg-slate-400"}`} />
                {emp.status}
              </span>
              <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700 dark:bg-brand-800 dark:text-brand-300">{emp.department}</span>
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-700/90"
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
                    onClick={() => setNoPhone(!sendWelcomeWhatsApp(emp))}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-sm font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300"
                    title="Send a one-time welcome link to the candidate on WhatsApp — the password is never included in the message"
                  >
                    <WAIcon className="h-4 w-4" /> Send welcome on WhatsApp
                  </button>
                  {noPhone && <p role="alert" className="max-w-xs text-xs font-medium text-amber-700 dark:text-amber-300">{NO_PHONE_NOTICE}</p>}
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
                      if (token) setNoPhone(!sendWelcomeWhatsApp({ ...emp, welcomeToken: token, welcomeTokenUsedAt: undefined }));
                      refresh();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:border-emerald-200 hover:text-emerald-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    title="Generate a fresh welcome link (the password is not changed) and open WhatsApp to share it"
                  >
                    <WAIcon className="h-4 w-4" /> Send a new welcome link
                  </button>
                  {noPhone && <p role="alert" className="max-w-xs text-xs font-medium text-amber-700 dark:text-amber-300">{NO_PHONE_NOTICE}</p>}
                  <PrototypeLinkNote />
                  </span>
                );
              }
              return null;
            })()}
            {isAdmin && (
              <Button onClick={() => { setInfoForm({ name: emp.name, title: emp.title, employeeCode: emp.employeeCode, salary: emp.salary, showSalaryToEmployee: emp.showSalaryToEmployee ?? false, phone: emp.phone, address: emp.address ?? "", manager: emp.manager ?? "", email: emp.email, joined: emp.joined }); setEditInfo(true); }}
                variant="outline" className="border-brand-100 text-sm">
                Edit profile
              </Button>
            )}
          </div>
        </div>

        {/* Info grid */}
        <div className="grid grid-cols-2 gap-px border-t border-brand-100 bg-brand-100 dark:border-slate-800 dark:bg-slate-800 sm:grid-cols-3 lg:grid-cols-4">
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
              <Icon className="mt-0.5 h-4 w-4 shrink-0 text-brand-400" />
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
            <div className="rounded-3xl border border-brand-100 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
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
                  className="mb-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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
                  className="w-full rounded-xl bg-brand-700 py-2.5 text-xs font-bold text-white hover:bg-brand-800 transition"
                >
                  Record outcome: {probationDecision}
                </button>
              </>
            )}
          </div>
        );
      })()}

      <DocumentsSection emp={emp} docs={docs} employeeId={employeeId} isAdmin={isAdmin} viewerName={viewerName} refresh={refresh} />

      <EquipmentSection employeeId={employeeId} isAdmin={isAdmin} viewerName={viewerName} />

      {editInfo && <EditProfileDialog emp={emp} employeeId={employeeId} infoForm={infoForm} setInfoForm={setInfoForm} setEditInfo={setEditInfo} saveInfo={saveInfo} />}
    </div>
  );
}
