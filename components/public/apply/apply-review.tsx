"use client";

import Link from "next/link";
import { Check, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatePanel } from "@/components/public/public-ui";
import { fmtDateGB } from "@/lib/format";
import type { WorkExperience } from "@/lib/job-applications-store";
import { experienceLabel, type ApplyForm, type ApplyStepKey } from "@/lib/apply-form";
import { HRContactLinks } from "@/components/public/support-contact";

type Row = [string, string];

function Section({ title, step, rows, onEdit }: { title: string; step: ApplyStepKey; rows: Row[]; onEdit: (s: ApplyStepKey) => void }) {
  return (
    <section className="rounded-md border border-muted">
      <div className="flex items-center justify-between gap-3 border-b border-muted px-3 py-2">
        <h2 className="text-sm font-semibold text-primary">{title}</h2>
        <Button type="button" variant="ghost" size="sm" onClick={() => onEdit(step)} aria-label={`Edit ${title.toLowerCase()}`}>
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit
        </Button>
      </div>
      <dl className="divide-y divide-[var(--border-muted)]">
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k} className="grid gap-0.5 px-3 py-2 sm:grid-cols-[11rem_1fr] sm:gap-4">
            <dt className="text-[13px] text-muted">{k}</dt>
            <dd dir="auto" className="whitespace-pre-line break-words text-sm text-primary text-start">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const monthText = (v: string) => (/^\d{4}-\d{2}$/.test(v) ? fmtDateGB(`${v}-01`).replace(/^\d+ /, "") : v);

export function ApplyReview({ form, work, hobbies, photo, idFront, idBack, cvName, onEdit }: {
  form: ApplyForm; work: WorkExperience[]; hobbies: string[];
  photo: string | null; idFront: string | null; idBack: string | null; cvName: string;
  onEdit: (s: ApplyStepKey) => void;
}) {
  const jobs = work.filter(w => w.companyName.trim());
  return (
    <div className="space-y-3">
      <Section title="About you" step="personal" onEdit={onEdit} rows={[
        ["Full name", form.fullName], ["Email", form.email], ["Phone", form.phone],
        ["Date of birth", form.birthDate ? fmtDateGB(form.birthDate) : ""], ["Gender", form.gender],
        ["Marital status", form.maritalStatus], ["Military service", form.gender === "Male" ? form.militaryStatus : ""],
        ["Address", form.address], ["Photo", photo ? "Added" : ""],
      ]} />
      <Section title="Experience" step="experience" onEdit={onEdit} rows={[
        ["Position", form.jobTitle], ["Years of experience", experienceLabel(form.yearsOfExperience)],
        ...jobs.map((w, i): Row => [`Job ${i + 1}`, `${w.jobTitle} at ${w.companyName}\n${monthText(w.from)} – ${w.to === "Present" ? "now" : monthText(w.to)}`]),
        ...(jobs.length === 0 ? [["Jobs", "None added"] as Row] : []),
      ]} />
      <Section title="Education" step="education" onEdit={onEdit} rows={[
        ["Qualification", form.qualification], ["University", form.university], ["Grade or GPA", form.gpa.trim() || "Not given"],
        ["Certificates", form.certificates], ["Hobbies", hobbies.join(", ") || "Not given"], ["Heard about us from", form.howDidYouHear],
      ]} />
      <Section title="Documents" step="documents" onEdit={onEdit} rows={[
        ["National ID", idFront && idBack ? "Front and back added" : ""], ["CV", cvName],
      ]} />
    </div>
  );
}

export function ApplySuccess({ reference, firstName, jobTitle }: { reference: string; firstName: string; jobTitle: string }) {
  return (
    <div role="status">
      <StatePanel tone="success" width="md" title={`Application sent, ${firstName}`} actions={
        <Button asChild className="h-11 w-full sm:w-auto"><Link href={`/apply/status?ref=${reference}`}>Track your application</Link></Button>
      }>
        <p>We received your application for <span className="font-medium text-primary">{jobTitle}</span>. HR will contact you on WhatsApp or by phone.</p>
        <div className="my-3 rounded-md border border-muted bg-surface-inset px-4 py-3">
          <p className="text-[13px] text-muted">Your reference number</p>
          <p className="mt-0.5 font-mono text-2xl font-semibold tracking-[0.12em] text-primary">{reference}</p>
          <p className="mt-1 text-[13px] text-muted">Take a screenshot or write it down: you need it to check your status.</p>
        </div>
        <p className="text-sm font-semibold text-primary">What happens next</p>
        <ol className="space-y-2 text-[15px]">
          {[
            "HR reviews your application, usually within 2 to 5 working days.",
            "If your profile fits, we invite you to an interview on WhatsApp.",
            "Some roles include a short online assessment; its link also comes on WhatsApp.",
            "We tell you the decision either way.",
          ].map(t => (
            <li key={t} className="flex gap-2"><Check className="mt-1 h-4 w-4 shrink-0 text-brand-700 dark:text-brand-300" aria-hidden="true" />{t}</li>
          ))}
        </ol>
        <p className="pt-2 text-[14px] text-muted">Questions? Quote your reference number when you contact HR<HRContactLinks prefix=": " />.</p>
      </StatePanel>
    </div>
  );
}
