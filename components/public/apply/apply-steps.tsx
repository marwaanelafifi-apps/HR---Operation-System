"use client";

import { useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { PUBLIC_INPUT } from "@/components/public/public-ui";
import type { WorkExperience } from "@/lib/job-applications-store";
import {
  EXPERIENCE_OPTIONS, HOW_HEARD, MARITAL_OPTIONS, MAX_WORK_ENTRIES, MILITARY_OPTIONS, QUALIFICATIONS,
  birthDateISO, birthYears, monthValue, workYears, type ApplyErrors, type ApplyForm,
} from "@/lib/apply-form";

export type StepProps = {
  form: ApplyForm;
  set: <K extends keyof ApplyForm>(key: K, value: ApplyForm[K]) => void;
  errors: ApplyErrors;
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** aria props for an input whose FormField may show an error. */
export function fieldAria(id: string, error?: string) {
  return { "aria-invalid": !!error, "aria-describedby": error ? `${id}-error` : undefined };
}

function Choice({ id, value, onChange, options, placeholder = "Choose…", error, ariaLabel, errorId }: {
  id: string; value: string; onChange: (v: string) => void;
  options: { value: string; label: string }[] | string[]; placeholder?: string; error?: string; ariaLabel?: string; errorId?: string;
}) {
  const list = options.map(o => (typeof o === "string" ? { value: o, label: o } : o));
  return (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger id={id} className={PUBLIC_INPUT} aria-label={ariaLabel} aria-invalid={!!error} aria-describedby={error ? (errorId ?? `${id}-error`) : undefined}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {list.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

/**
 * Month + Year as two Selects ("YYYY-MM"): the browser's month input shows dashes on Android and
 * does not exist on desktop Safari / Firefox (Phase 8 A5). Keeps a half-chosen pair locally.
 */
function MonthYear({ id, label, value, onChange, disabled }: { id: string; label: string; value: string; onChange: (v: string) => void; disabled?: boolean }) {
  const [y0, m0] = /^\d{4}-\d{2}$/.test(value) ? value.split("-") : ["", ""];
  const [part, setPart] = useState({ month: m0 ? String(Number(m0)) : "", year: y0 });
  const pick = (key: "month" | "year", v: string) => {
    const next = { ...part, [key]: v };
    setPart(next);
    onChange(monthValue(next.month, next.year));
  };
  return (
    <fieldset disabled={disabled} className="min-w-0 disabled:opacity-50">
      <legend className="text-sm font-medium text-primary">{label}</legend>
      <div className="mt-1.5 grid grid-cols-[1fr_6.5rem] gap-2">
        <Choice id={`${id}-month`} value={disabled ? "" : part.month} onChange={v => pick("month", v)} placeholder="Month" ariaLabel={`${label}: month`}
          options={MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))} />
        <Choice id={`${id}-year`} value={disabled ? "" : part.year} onChange={v => pick("year", v)} placeholder="Year" ariaLabel={`${label}: year`}
          options={workYears().map(String)} />
      </div>
    </fieldset>
  );
}

export function PersonalFields({ form, set, errors }: StepProps) {
  const [y0, m0, d0] = form.birthDate ? form.birthDate.split("-") : ["", "", ""];
  const [dob, setDob] = useState({ day: d0 ? String(Number(d0)) : "", month: m0 ? String(Number(m0)) : "", year: y0 });
  const setPart = (part: "day" | "month" | "year", v: string) => {
    const next = { ...dob, [part]: v };
    setDob(next);
    set("birthDate", birthDateISO(next.day, next.month, next.year));
  };
  const dobInvalid = dob.day && dob.month && dob.year && !form.birthDate ? "That date doesn't exist. Check the day and month." : undefined;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField label="Full name" htmlFor="ap-name" error={errors.fullName} className="sm:col-span-2" help="As it appears on your national ID.">
        <Input id="ap-name" autoComplete="name" value={form.fullName} onChange={e => set("fullName", e.target.value)} className={PUBLIC_INPUT} {...fieldAria("ap-name", errors.fullName)} />
      </FormField>
      <FormField label="Email" htmlFor="ap-email" error={errors.email}>
        <Input id="ap-email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
          value={form.email} onChange={e => set("email", e.target.value)} placeholder="name@example.com" className={PUBLIC_INPUT} {...fieldAria("ap-email", errors.email)} />
      </FormField>
      <FormField label="Phone (WhatsApp)" htmlFor="ap-phone" error={errors.phone}>
        <Input id="ap-phone" type="tel" inputMode="tel" autoComplete="tel" value={form.phone} onChange={e => set("phone", e.target.value)}
          placeholder="01X XXXX XXXX" className={PUBLIC_INPUT} {...fieldAria("ap-phone", errors.phone)} />
      </FormField>
      <fieldset className="sm:col-span-2" aria-describedby={errors.birthDate || dobInvalid ? "ap-dob-error" : undefined}>
        <legend className="text-sm font-medium text-primary">Date of birth</legend>
        <div className="mt-1.5 grid grid-cols-[5rem_1fr_6rem] gap-2">
          <Choice id="ap-dob-day" value={dob.day} onChange={v => setPart("day", v)} placeholder="Day" ariaLabel="Date of birth: day" error={dobInvalid ?? errors.birthDate} errorId="ap-dob-error" options={Array.from({ length: 31 }, (_, i) => String(i + 1))} />
          <Choice id="ap-dob-month" value={dob.month} onChange={v => setPart("month", v)} placeholder="Month" ariaLabel="Date of birth: month" error={dobInvalid ?? errors.birthDate} errorId="ap-dob-error" options={MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))} />
          <Choice id="ap-dob-year" value={dob.year} onChange={v => setPart("year", v)} placeholder="Year" ariaLabel="Date of birth: year" error={dobInvalid ?? errors.birthDate} errorId="ap-dob-error" options={birthYears().map(String)} />
        </div>
        {(dobInvalid || errors.birthDate) && <p id="ap-dob-error" className="mt-1.5 text-xs text-danger-700 dark:text-rose-300">{dobInvalid ?? errors.birthDate}</p>}
      </fieldset>
      <FormField label="Gender" htmlFor="ap-gender" error={errors.gender}>
        <Choice id="ap-gender" value={form.gender} onChange={v => { set("gender", v as ApplyForm["gender"]); if (v !== "Male") set("militaryStatus", ""); }} options={["Male", "Female"]} error={errors.gender} />
      </FormField>
      <FormField label="Marital status" htmlFor="ap-marital" error={errors.maritalStatus}>
        <Choice id="ap-marital" value={form.maritalStatus} onChange={v => set("maritalStatus", v as ApplyForm["maritalStatus"])} options={MARITAL_OPTIONS} error={errors.maritalStatus} />
      </FormField>
      {form.gender === "Male" && (
        <FormField label="Military service" htmlFor="ap-military" error={errors.militaryStatus} className="sm:col-span-2">
          <Choice id="ap-military" value={form.militaryStatus} onChange={v => set("militaryStatus", v as ApplyForm["militaryStatus"])} options={MILITARY_OPTIONS} error={errors.militaryStatus} />
        </FormField>
      )}
      <FormField label="Address" htmlFor="ap-address" error={errors.address} className="sm:col-span-2" help="Area and city are enough, e.g. New Cairo, Cairo.">
        <Input id="ap-address" autoComplete="street-address" value={form.address} onChange={e => set("address", e.target.value)} className={PUBLIC_INPUT} {...fieldAria("ap-address", errors.address)} />
      </FormField>
    </div>
  );
}

export function ExperienceFields({ form, set, errors, work, setWork }: StepProps & { work: WorkExperience[]; setWork: (w: WorkExperience[]) => void }) {
  const fresh = form.yearsOfExperience === "0";
  const update = (i: number, patch: Partial<WorkExperience>) => setWork(work.map((w, j) => (j === i ? { ...w, ...patch } : w)));
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Position you're applying for" htmlFor="ap-title" error={errors.jobTitle}>
          <Input id="ap-title" value={form.jobTitle} onChange={e => set("jobTitle", e.target.value)} className={PUBLIC_INPUT} {...fieldAria("ap-title", errors.jobTitle)} />
        </FormField>
        <FormField label="Years of experience" htmlFor="ap-years" error={errors.yearsOfExperience}>
          <Choice id="ap-years" value={form.yearsOfExperience} onChange={v => set("yearsOfExperience", v)} options={EXPERIENCE_OPTIONS} error={errors.yearsOfExperience} />
        </FormField>
      </div>

      <fieldset aria-describedby={errors.work ? "ap-work-error" : "ap-work-help"}>
        <legend className="text-sm font-medium text-primary">Work experience</legend>
        <p id="ap-work-help" className="mt-0.5 text-[13px] text-muted">
          {fresh ? "Optional for fresh graduates: add internships or part-time jobs if you have them." : `Your most recent jobs, up to ${MAX_WORK_ENTRIES}.`}
        </p>
        {errors.work && <p id="ap-work-error" className="mt-1.5 text-xs text-danger-700 dark:text-rose-300">{errors.work}</p>}
        <div className="mt-3 space-y-3">
          {work.map((w, i) => {
            const p = `ap-work-${i}`;
            const current = w.to === "Present";
            return (
              <div key={i} className="rounded-md border border-muted p-3 sm:p-4">
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-sm font-semibold text-primary">Job {i + 1}</p>
                  {(work.length > 1 || fresh) && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => setWork(work.filter((_, j) => j !== i))} aria-label={`Remove job ${i + 1}`}>
                      <Trash2 className="h-4 w-4" aria-hidden="true" /> Remove
                    </Button>
                  )}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <FormField label="Company" htmlFor={`${p}-company`}>
                    <Input id={`${p}-company`} autoComplete="organization" value={w.companyName} onChange={e => update(i, { companyName: e.target.value })} className={PUBLIC_INPUT} />
                  </FormField>
                  <FormField label="Your role" htmlFor={`${p}-role`}>
                    <Input id={`${p}-role`} autoComplete="organization-title" value={w.jobTitle} onChange={e => update(i, { jobTitle: e.target.value })} className={PUBLIC_INPUT} />
                  </FormField>
                  <MonthYear id={`${p}-from`} label="From" value={w.from} onChange={v => update(i, { from: v })} />
                  <MonthYear id={`${p}-to`} label="To" value={current ? "" : w.to} disabled={current} onChange={v => update(i, { to: v })} />
                  <div className="flex items-center gap-2 sm:col-span-2">
                    <Checkbox id={`${p}-current`} checked={current} onCheckedChange={v => update(i, { to: v === true ? "Present" : "" })} />
                    <label htmlFor={`${p}-current`} className="text-sm text-primary">I work here now</label>
                  </div>
                  <FormField label="Main responsibilities" htmlFor={`${p}-resp`} className="sm:col-span-2">
                    <Textarea id={`${p}-resp`} rows={3} value={w.responsibilities} onChange={e => update(i, { responsibilities: e.target.value })} className="text-base sm:text-sm" />
                  </FormField>
                </div>
              </div>
            );
          })}
        </div>
        {work.length < MAX_WORK_ENTRIES && (
          <Button type="button" variant="outline" className="mt-3 h-10" onClick={() => setWork([...work, { companyName: "", jobTitle: "", from: "", to: "", responsibilities: "" }])}>
            <Plus className="h-4 w-4" aria-hidden="true" /> {work.length === 0 ? "Add a job" : "Add another job"}
          </Button>
        )}
      </fieldset>
    </div>
  );
}

export function EducationFields({ form, set, errors, hobbies, setHobbies }: StepProps & { hobbies: string[]; setHobbies: (h: string[]) => void }) {
  const [hobby, setHobby] = useState("");
  const add = () => {
    const v = hobby.trim();
    if (v && !hobbies.some(h => h.toLowerCase() === v.toLowerCase())) setHobbies([...hobbies, v]);
    setHobby("");
  };
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField label="Highest qualification" htmlFor="ap-qual" error={errors.qualification}>
        <Choice id="ap-qual" value={form.qualification} onChange={v => set("qualification", v)} options={QUALIFICATIONS} error={errors.qualification} />
      </FormField>
      <FormField label="University or institute" htmlFor="ap-uni" error={errors.university}>
        <Input id="ap-uni" value={form.university} onChange={e => set("university", e.target.value)} className={PUBLIC_INPUT} {...fieldAria("ap-uni", errors.university)} />
      </FormField>
      <FormField label="Grade or GPA (optional)" htmlFor="ap-gpa" error={errors.gpa} help="For example 3.2 / 4 or Very good.">
        <Input id="ap-gpa" value={form.gpa} onChange={e => set("gpa", e.target.value)} className={PUBLIC_INPUT} {...fieldAria("ap-gpa", errors.gpa)} />
      </FormField>
      <FormField label="How did you hear about this job?" htmlFor="ap-heard" error={errors.howDidYouHear}>
        <Choice id="ap-heard" value={form.howDidYouHear} onChange={v => set("howDidYouHear", v)} options={HOW_HEARD} error={errors.howDidYouHear} />
      </FormField>
      <FormField label="Certificates and courses" htmlFor="ap-certs" error={errors.certificates} className="sm:col-span-2" help='Write "None" if you have none yet.'>
        <Textarea id="ap-certs" rows={3} value={form.certificates} onChange={e => set("certificates", e.target.value)} className="text-base sm:text-sm" {...fieldAria("ap-certs", errors.certificates)} />
      </FormField>
      <div className="sm:col-span-2">
        <label htmlFor="ap-hobby" className="text-sm font-medium text-primary">Hobbies (optional)</label>
        {hobbies.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Your hobbies">
            {hobbies.map(h => (
              <li key={h} className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-1 pl-3 pr-1 text-sm text-brand-800 dark:bg-brand-900 dark:text-brand-100">
                {h}
                <button type="button" onClick={() => setHobbies(hobbies.filter(x => x !== h))} aria-label={`Remove ${h}`}
                  className="grid h-6 w-6 place-items-center rounded-full hover:bg-brand-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 dark:hover:bg-brand-800">
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-2 flex gap-2">
          <Input id="ap-hobby" value={hobby} onChange={e => setHobby(e.target.value)} onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
            placeholder="e.g. Football" className={PUBLIC_INPUT} {...fieldAria("ap-hobby", errors.hobbies)} />
          <Button type="button" variant="outline" className="h-11 shrink-0 sm:h-10" onClick={add}><Plus className="h-4 w-4" aria-hidden="true" /> Add</Button>
        </div>
        {errors.hobbies && <p id="ap-hobby-error" className="mt-1.5 text-xs text-danger-700 dark:text-rose-300">{errors.hobbies}</p>}
      </div>
    </div>
  );
}
