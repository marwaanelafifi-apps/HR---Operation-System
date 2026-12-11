"use client";

import { useState } from "react";
import { Check, CheckCircle2, Circle } from "lucide-react";
import { useIdentity } from "@/components/identity-context";
import { PrototypeLinkNote } from "@/components/prototype-link-note";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { WAIcon } from "@/components/ui/wa-icon";
import { getAppBaseUrl } from "@/lib/app-base-url";
import { loadEmployeeDocs, requestDoc } from "@/lib/employee-documents-store";
import { generateWelcomeToken, loadEmployees } from "@/lib/employees-store";
import { firstNameOf } from "@/lib/recruitment";
import { waSendUrl } from "@/lib/recruitment-messages";
import { buildWelcomeMessage } from "@/lib/welcome-message";
import { logCandidateComm, type JobApplication } from "@/lib/job-applications-store";
import { WA_BUTTON, openWhatsApp } from "../shared";

export const STILL_NEEDED_DOCS = ["Educational Certificates", "Employment Contract", "Social Insurance Form 1"];

export type CreatedEmployee = { empId: string; empName: string; empCode?: string; phone: string; jobTitle?: string };

/** After the profile exists: what was attached, what is still needed, and the welcome link. */
export function OnboardSuccess({ app, created, onClose }: { app: JobApplication; created: CreatedEmployee; onClose: () => void }) {
  const { employeeName: hrName } = useIdentity();
  const [docsAction, setDocsAction] = useState<"pending" | "requested" | "manual">("pending");
  const [expiry, setExpiry] = useState<Date | null>(null);

  const attached = [
    app.idFrontData && "National ID (front)",
    app.idBackData && "National ID (back)",
    app.photoData && "Personal photo",
    app.cvData && "CV / Resume",
  ].filter(Boolean) as string[];

  function requestDocs() {
    try {
      const docs = loadEmployeeDocs(created.empId);
      for (const name of STILL_NEEDED_DOCS) {
        const doc = docs.find(d => d.name === name);
        if (doc && doc.status === "pending") requestDoc(created.empId, doc.id, hrName);
      }
    } catch { /* storage unavailable */ }
    setDocsAction("requested");
  }

  function sendWelcome() {
    const token = generateWelcomeToken(created.empId);
    if (!token) return;
    const link = `${getAppBaseUrl()}/welcome/${token}`;
    const msg = buildWelcomeMessage({ firstName: firstNameOf(created.empName), jobTitle: created.jobTitle, welcomeLink: link });
    openWhatsApp(waSendUrl(created.phone, msg));
    logCandidateComm(app.id, { type: "welcome", label: "Welcome link sent — account setup", sentAt: new Date().toISOString(), sentByName: hrName });
    const at = loadEmployees().find(e => e.id === created.empId)?.welcomeTokenCreatedAt;
    if (at) { const d = new Date(at); d.setDate(d.getDate() + 7); setExpiry(d); }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2"><CheckCircle2 aria-hidden className="h-5 w-5 text-success-700 dark:text-emerald-300" /> Profile created</DialogTitle>
        <DialogDescription>{created.empName}{created.empCode ? ` · ${created.empCode}` : ""} is now in the system.</DialogDescription>
      </DialogHeader>

      <div className="grid gap-4 sm:grid-cols-2">
        <section aria-labelledby="ob-attached" className="rounded-md border border-border p-3">
          <h3 id="ob-attached" className="text-sm font-semibold text-primary">Attached from the application</h3>
          {attached.length ? (
            <ul className="mt-2 space-y-1">
              {attached.map(d => <li key={d} className="flex items-center gap-2 text-sm text-secondary"><Check aria-hidden className="h-4 w-4 shrink-0 text-success-700 dark:text-emerald-300" /> {d}</li>)}
            </ul>
          ) : <p className="mt-2 text-sm text-muted">Nothing was attached.</p>}
        </section>
        <section aria-labelledby="ob-needed" className="rounded-md border border-border p-3">
          <h3 id="ob-needed" className="text-sm font-semibold text-primary">Still needed</h3>
          <ul className="mt-2 space-y-1">
            {STILL_NEEDED_DOCS.map(d => (
              <li key={d} className="flex items-center gap-2 text-sm text-secondary">
                {docsAction === "requested" ? <Check aria-hidden className="h-4 w-4 shrink-0 text-success-700 dark:text-emerald-300" /> : <Circle aria-hidden className="h-4 w-4 shrink-0 text-muted" />}
                {d}
              </li>
            ))}
          </ul>
          {docsAction === "pending" && (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" onClick={requestDocs}>Request from employee</Button>
              <Button size="sm" variant="outline" onClick={() => setDocsAction("manual")}>I&apos;ll upload them</Button>
            </div>
          )}
          {docsAction === "requested" && <p role="status" className="mt-2 text-xs text-success-700 dark:text-emerald-300">Requests sent — the employee sees them in their profile.</p>}
          {docsAction === "manual" && <p role="status" className="mt-2 text-xs text-muted">Upload them from their profile → HR Documents.</p>}
        </section>
      </div>

      <div className="space-y-1">
        <p className="text-sm text-secondary">Send {firstNameOf(created.empName)} their personal welcome link to set a password and sign in for the first time.</p>
        <PrototypeLinkNote />
        {expiry && <p role="status" className="text-xs text-muted">Link valid until {expiry.toLocaleDateString("en", { month: "short", day: "numeric" })} · 7-day expiry</p>}
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onClose}>{expiry ? "Close" : "Close — I'll send it later"}</Button>
        <Button className={WA_BUTTON} onClick={sendWelcome}><WAIcon className="h-4 w-4" /> {expiry ? "Send again" : "Send welcome link"}</Button>
      </DialogFooter>
    </>
  );
}
