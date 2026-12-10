"use client";

import { useState } from "react";
import { Check, UserPlus, X, CheckCircle2 } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { WAIcon } from "@/components/ui/wa-icon";
import { PrototypeLinkNote } from "@/components/prototype-link-note";
import { loadEmployees, addEmployee, generateEmployeeCode, generateWelcomeToken, ROLES_LIST, DEPARTMENTS_LIST, STATUS_LIST } from "@/lib/employees-store";
import { getAppBaseUrl } from "@/lib/app-base-url";
import { buildWelcomeMessage } from "@/lib/welcome-message";
import { prefillDocsFromApplication, requestDoc, loadEmployeeDocs } from "@/lib/employee-documents-store";
import { addDaysISO, addMonthsISO, todayISO } from "@/lib/format";
import { logCandidateComm, setLinkedEmployee } from "@/lib/job-applications-store";
import type { JobApplication } from "@/lib/job-applications-store";

// ── Onboard Employee modal ───────────────────────────────────────────────────

export function OnboardEmployeeModal({ app, onClose }: { app: JobApplication; onClose: () => void }) {
  const { employeeName: hrName } = useIdentity();
  const employees = loadEmployees();
  const [name, setName] = useState(app.fullName);
  const [email, setEmail] = useState(app.email);
  const [phone, setPhone] = useState(app.phone);
  const [address, setAddress] = useState(app.address);
  const [birthDate, setBirthDate] = useState(app.birthDate);
  const [title, setTitle] = useState(app.jobTitle);
  const [role, setRole] = useState<string>(ROLES_LIST[3]); // "Broker" — sensible default
  const [department, setDepartment] = useState<string>(DEPARTMENTS_LIST[2]); // "Sales"
  const [manager, setManager] = useState("");
  const [joined, setJoined] = useState(() => app.startDate ?? todayISO());
  const [probationEndDate, setProbationEndDate] = useState(() => addMonthsISO(3, app.startDate || undefined));
  const [employeeCode, setEmployeeCode] = useState(() => generateEmployeeCode());
  const [salary, setSalary] = useState(app.agreedSalary ? String(app.agreedSalary) : "");
  const [showSalary, setShowSalary] = useState(false);
  const [error, setError] = useState("");
  // Success state — set after employee is created
  const [created, setCreated] = useState<{ empId: string; empName: string; empCode?: string } | null>(null);
  const [docsAction, setDocsAction] = useState<"pending" | "requested" | "manual">("pending");

  function handleCreate() {
    if (!name.trim()) { setError("Name is required."); return; }
    if (!role) { setError("Role is required."); return; }
    if (!department) { setError("Department is required."); return; }
    try {
      const emp = addEmployee({
        name: name.trim(),
        role,
        department,
        status: STATUS_LIST[0],
        email: email.trim(),
        location: "",
        joined,
        title: title.trim() || undefined,
        employeeCode: employeeCode.trim() || undefined,
        salary: salary ? Number(salary) : undefined,
        showSalaryToEmployee: showSalary,
        phone: phone.trim() || undefined,
        address: address.trim() || undefined,
        manager: manager.trim() || undefined,
        birthDate: birthDate || undefined,
        probationEndDate: probationEndDate || undefined,
        photoData: app.photoData,
        idFrontData: app.idFrontData,
        idBackData: app.idBackData,
      });
      setLinkedEmployee(app.id, emp.id, emp.employeeCode, hrName);
      prefillDocsFromApplication(emp.id, hrName, {
        idFrontData: app.idFrontData,
        idBackData: app.idBackData,
        photoData: app.photoData,
        cvData: app.cvData,
        cvFileName: app.cvFileName,
      });
      setCreated({ empId: emp.id, empName: emp.name, empCode: emp.employeeCode });
    } catch {
      setError("Could not create the employee. Please check the fields and try again.");
    }
  }

  function handleSendWelcome() {
    if (!created) return;
    const token = generateWelcomeToken(created.empId);
    if (!token) return;
    const link = `${getAppBaseUrl()}/welcome/${token}`;
    const firstName = created.empName.split(" ")[0];
    const msg = buildWelcomeMessage({ firstName, jobTitle: title.trim() || undefined, welcomeLink: link });
    const waNum = (phone || "").replace(/\D/g, "");
    const intl = waNum.startsWith("0") ? `20${waNum.slice(1)}` : waNum;
    const url = `https://api.whatsapp.com/send?${intl ? `phone=${intl}&` : ""}text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    logCandidateComm(app.id, { type: "welcome", label: "Welcome link sent — account setup", sentAt: new Date().toISOString(), sentByName: hrName });
  }

  // ── Success screen ───────────────────────────────────────────────────────────
  if (created) {
    const prefilledDocs = [
      app.idFrontData && "National ID (front)",
      app.idBackData && "National ID (back)",
      app.photoData && "Personal photo",
      app.cvData && "CV / Resume",
    ].filter(Boolean) as string[];
    const expiry = (() => {
      const emps = loadEmployees();
      const emp = emps.find(e => e.id === created.empId);
      if (!emp?.welcomeTokenCreatedAt) return null;
      const d = new Date(emp.welcomeTokenCreatedAt);
      d.setDate(d.getDate() + 7);
      return d;
    })();
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
        <div className="w-full max-w-md rounded-2xl bg-white shadow-2xl dark:bg-brand-950">
          <div className="p-7">
            <div className="mb-5 text-center">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/30">
                <CheckCircle2 className="h-7 w-7 text-emerald-600 dark:text-emerald-400" />
              </div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Profile created!</h3>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                {created.empName}{created.empCode ? ` · ${created.empCode}` : ""} is now in the system.
              </p>
            </div>

            {/* Doc summary */}
            {prefilledDocs.length > 0 && (
              <div className="mb-3 rounded-xl border border-brand-100 bg-brand-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Attached from application</p>
                <ul className="space-y-1">
                  {prefilledDocs.map(d => (
                    <li key={d} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" /> {d}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Remaining docs — HR decides */}
            <div className="mb-4 rounded-xl border border-brand-100 bg-brand-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">Still needed</p>
              <ul className="mb-3 space-y-1">
                {["Educational Certificates", "Employment Contract", "Social Insurance Form 1"].map(d => (
                  <li key={d} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200">
                    {docsAction === "requested"
                      ? <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      : <div className="h-3.5 w-3.5 shrink-0 rounded-full border border-slate-300 dark:border-slate-600" />
                    }
                    {d}
                  </li>
                ))}
              </ul>
              {docsAction === "pending" && (
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      try {
                        const docs = loadEmployeeDocs(created.empId);
                        const NEEDED = ["Educational Certificates", "Employment Contract", "Social Insurance Form 1"];
                        for (const docName of NEEDED) {
                          const doc = docs.find(d => d.name === docName);
                          if (doc && doc.status === "pending") requestDoc(created.empId, doc.id, hrName);
                        }
                      } catch { /* storage unavailable */ }
                      setDocsAction("requested");
                    }}
                    className="flex-1 rounded-xl bg-brand-700 py-2 text-xs font-bold text-white hover:bg-brand-800 transition"
                  >
                    Request from employee
                  </button>
                  <button
                    onClick={() => setDocsAction("manual")}
                    className="flex-1 rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 transition"
                  >
                    I&apos;ll upload them
                  </button>
                </div>
              )}
              {docsAction === "requested" && (
                <p className="text-[11px] text-emerald-600 dark:text-emerald-400">Requests sent — employee will see them in their profile.</p>
              )}
              {docsAction === "manual" && (
                <p className="text-[11px] text-slate-400 dark:text-slate-500">Upload from their profile → HR Documents section.</p>
              )}
            </div>

            {/* Welcome link */}
            <p className="mb-3 text-[13px] text-slate-600 dark:text-slate-300">
              Send {created.empName.split(" ")[0]} their personal welcome link to set their password and log in for the first time.
            </p>
            <div className="space-y-2">
              <button
                onClick={handleSendWelcome}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] py-2.5 text-sm font-bold text-white hover:bg-[#1ebe5d] transition"
              >
                <WAIcon className="h-4 w-4" /> Send welcome link on WhatsApp
              </button>
              <PrototypeLinkNote className="justify-center" />
              {expiry && (
                <p className="text-center text-[11px] text-slate-400">Link valid until {expiry.toLocaleDateString("en", { month: "short", day: "numeric" })} · 7-day expiry</p>
              )}
              <button
                onClick={onClose}
                className="w-full rounded-xl border border-slate-200 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 transition"
              >
                Done — I&apos;ll send it later
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Form ─────────────────────────────────────────────────────────────────────
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl dark:bg-brand-950">
        <div className="flex items-center justify-between border-b border-slate-200 p-5 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-700/10 text-brand-700"><UserPlus className="h-5 w-5" /></div>
            <div>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Create Employee Profile</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Onboarding {app.fullName} — fields are prefilled from the application.</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-5 w-5 text-slate-400" /></button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto p-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <OnboardField label="Full name *" value={name} onChange={setName} />
            <OnboardField label="Employee code" value={employeeCode} onChange={setEmployeeCode} />
            <OnboardField label="Email" type="email" value={email} onChange={setEmail} />
            <OnboardField label="Phone" value={phone} onChange={setPhone} />
            <OnboardField label="Job title" value={title} onChange={setTitle} />
            <OnboardSelect label="Role *" value={role} onChange={setRole} options={ROLES_LIST as unknown as string[]} />
            <OnboardSelect label="Department *" value={department} onChange={setDepartment} options={DEPARTMENTS_LIST as unknown as string[]} />
            <OnboardSelect label="Manager" value={manager} onChange={setManager} options={["", ...employees.map(e => e.name)]} />
            <OnboardField label="Joined" type="date" value={joined} onChange={v => { setJoined(v); setProbationEndDate(addDaysISO(90, v || undefined)); }} />
            <OnboardField label="Probation ends" type="date" value={probationEndDate} onChange={setProbationEndDate} />
            <OnboardField label="Date of birth" type="date" value={birthDate} onChange={setBirthDate} />
            <div className="sm:col-span-2">
              <OnboardField label="Address" value={address} onChange={setAddress} />
            </div>
            <OnboardField label="Monthly salary (EGP)" type="number" value={salary} onChange={setSalary} />
            <label className="flex items-center gap-2 pt-6 text-sm text-slate-700 dark:text-slate-200">
              <input type="checkbox" checked={showSalary} onChange={e => setShowSalary(e.target.checked)} className="h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-700" />
              Show salary on employee&apos;s own profile
            </label>
          </div>
          {error && <p className="mt-3 text-sm font-medium text-rose-600">{error}</p>}
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-200 p-5 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            After saving, you&apos;ll be able to send the welcome link directly from here.
          </p>
          <div className="flex items-center justify-end gap-2">
            <button onClick={onClose} className="rounded-xl px-4 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">Cancel</button>
            <button onClick={handleCreate} className="flex items-center gap-2 rounded-xl bg-brand-700 px-5 py-2 text-xs font-bold text-white hover:bg-brand-700/90">
              <UserPlus className="h-3.5 w-3.5" /> Create Employee Profile
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function OnboardField({ label, value, onChange, type = "text" }: { label: string; value: string; onChange: (v: string) => void; type?: string }) {
  return (
    <div>
      <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">{label}</label>
      <input type={type} value={value} onChange={e => onChange(e.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-transparent dark:text-slate-100" />
    </div>
  );
}

export function OnboardSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: string[] }) {
  return (
    <div>
      <label className="mb-1 block text-xs font-semibold text-slate-600 dark:text-slate-400">{label}</label>
      <select value={value} onChange={e => onChange(e.target.value)} className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-transparent dark:text-slate-100">
        {options.map(o => <option key={o} value={o}>{o || "— none —"}</option>)}
      </select>
    </div>
  );
}
