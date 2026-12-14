"use client";

import { useState, type ReactNode } from "react";
import { ArrowRight, Building2, Check, Info, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useIdentity } from "@/components/identity-context";
import { fmtWeekdayDateYear, timeLabel, todayISO } from "@/lib/format";
import { MEETING_FORM_FIELDS, validateMapsLink, validateMeetingForm, validatePhone, type MeetingFormErrors, type MeetingFormValues } from "@/lib/meeting-form";
import { START_WINDOW_MINUTES } from "@/lib/meetings";
import { zones } from "@/lib/mock-data";
import { addVisit } from "@/lib/requests-store";
import { cn } from "@/lib/utils";

type Form = MeetingFormValues & { notes: string; checkInPreference: "office" | "field" };

const blank = (): Form => ({
  clientName: "", clientNumber: "", date: todayISO(), time: "10:00", zone: "",
  projectName: "", meetingLocation: "", notes: "", checkInPreference: "office",
});

const fieldId = (k: keyof MeetingFormValues) => `omf-${k}`;
const input = "text-base sm:text-sm";

function Fieldset({ legend, children, className }: { legend: string; children: ReactNode; className?: string }) {
  return (
    <fieldset className={cn("space-y-3", className)}>
      <legend className="text-base font-semibold text-primary">{legend}</legend>
      {children}
    </fieldset>
  );
}

function CheckInOption({ selected, onSelect, icon, title, body }: { selected: boolean; onSelect: () => void; icon: ReactNode; title: string; body: string }) {
  return (
    <button type="button" role="radio" aria-checked={selected} onClick={onSelect}
      className={cn(
        "flex flex-col gap-1 rounded-lg border p-3 text-left transition-colors duration-fast",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2",
        selected ? "border-brand-700 bg-brand-25 dark:bg-brand-950" : "border-border hover:border-brand-600",
      )}>
      <span className="flex items-center gap-2 text-sm font-semibold text-primary">
        <span className="text-brand-700 dark:text-brand-300">{icon}</span>{title}
        {selected && <Check className="ml-auto h-4 w-4 text-brand-700 dark:text-brand-300" aria-hidden />}
      </span>
      <span className="text-xs text-muted">{body}</span>
    </button>
  );
}

export function OutsideMeetingForm({ onDone }: { onDone?: () => void } = {}) {
  const { employeeName, employeeRole } = useIdentity();
  const [form, setForm] = useState<Form>(blank);
  const [errors, setErrors] = useState<MeetingFormErrors>({});
  const [submitted, setSubmitted] = useState(false);
  const today = todayISO();

  // Before 1 PM the employee chooses where to check in; afternoon meetings check in at the office.
  const isMorningMeeting = Number(form.time.split(":")[0]) < 13;

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setForm(f => ({ ...f, [k]: v }));
    if (k in errors) setErrors(e => { const n = { ...e }; delete n[k as keyof MeetingFormValues]; return n; });
  };
  const blurCheck = (k: "clientNumber" | "meetingLocation", v: string) => {
    if (!v) return;
    const msg = k === "clientNumber" ? validatePhone(v) : validateMapsLink(v);
    setErrors(e => ({ ...e, [k]: msg ?? undefined }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const found = validateMeetingForm(form, today);
    setErrors(found);
    const first = MEETING_FORM_FIELDS.find(k => found[k]);
    if (first) {
      const el = document.getElementById(fieldId(first));
      (el?.matches("button, input, textarea") ? el : el?.querySelector<HTMLElement>("button, input"))?.focus();
      return;
    }
    addVisit({
      employeeName, employeeRole,
      clientName: form.clientName.trim(), clientNumber: form.clientNumber.trim(),
      date: form.date, time: form.time, zone: form.zone,
      projectName: form.projectName.trim(), meetingLocation: form.meetingLocation.trim(),
      notes: form.notes.trim(), checkInPreference: form.checkInPreference,
    });
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <div className="px-5 py-8 text-center sm:px-6" role="status">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-success-50 text-success-700 dark:bg-emerald-950 dark:text-emerald-300">
          <Check className="h-6 w-6" aria-hidden />
        </span>
        <h3 className="mt-4 text-lg font-semibold text-primary">Request sent for approval</h3>
        <p className="mx-auto mt-1 max-w-sm text-sm text-secondary">
          It shows under <strong>Waiting for approval</strong> until management decides. Check-in from the meeting place works only after approval.
        </p>
        <dl className="mx-auto mt-5 max-w-xs space-y-1.5 rounded-lg bg-brand-25 p-4 text-left text-sm dark:bg-slate-800">
          {([["Client", form.clientName], ["When", `${fmtWeekdayDateYear(form.date)} · ${timeLabel(form.time)}`], ["Zone", form.zone], ["Project", form.projectName]] as const).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="text-right font-medium text-primary">{v}</dd></div>
          ))}
        </dl>
        <div className="mt-6 flex flex-col-reverse justify-center gap-2 sm:flex-row">
          <Button variant="outline" onClick={() => { setForm(blank()); setErrors({}); setSubmitted(false); }}>Request another</Button>
          {onDone && <Button onClick={onDone}>Done</Button>}
        </div>
      </div>
    );
  }

  const errorCount = Object.values(errors).filter(Boolean).length;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-7 px-5 py-5 sm:px-6">
      <Fieldset legend="Client">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Client name" htmlFor={fieldId("clientName")} required error={errors.clientName}>
            <Input id={fieldId("clientName")} className={input} value={form.clientName} autoComplete="off" aria-invalid={!!errors.clientName}
              onChange={e => set("clientName", e.target.value)} placeholder="Mohammed Al-Rashidy" />
          </FormField>
          <FormField label="Mobile number" htmlFor={fieldId("clientNumber")} required error={errors.clientNumber}>
            <Input id={fieldId("clientNumber")} className={input} type="tel" inputMode="tel" value={form.clientNumber} aria-invalid={!!errors.clientNumber}
              onChange={e => set("clientNumber", e.target.value)} onBlur={e => blurCheck("clientNumber", e.target.value)} placeholder="01012345678" />
          </FormField>
        </div>
      </Fieldset>

      <Fieldset legend="When">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Date" required error={errors.date} help="Today or any later day.">
            <div id={fieldId("date")}>
              <DatePicker value={form.date} min={today} onChange={v => set("date", v)} />
            </div>
          </FormField>
          <FormField label="Time" htmlFor={fieldId("time")} required error={errors.time}>
            <Input id={fieldId("time")} className={input} type="time" step={300} value={form.time} aria-invalid={!!errors.time}
              onChange={e => set("time", e.target.value)} />
          </FormField>
        </div>
      </Fieldset>

      <Fieldset legend="Where">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="Zone" htmlFor={fieldId("zone")} required error={errors.zone}>
            <Select value={form.zone} onValueChange={v => set("zone", v)}>
              <SelectTrigger id={fieldId("zone")} className={input} aria-invalid={!!errors.zone}><SelectValue placeholder="Choose a zone" /></SelectTrigger>
              <SelectContent>
                {zones.filter(z => z.active).map(z => <SelectItem key={z.name} value={z.name}><bdi>{z.name}</bdi></SelectItem>)}
              </SelectContent>
            </Select>
          </FormField>
          <FormField label="Project" htmlFor={fieldId("projectName")} required error={errors.projectName}>
            <Input id={fieldId("projectName")} className={input} value={form.projectName} aria-invalid={!!errors.projectName}
              onChange={e => set("projectName", e.target.value)} placeholder="Midtown East Tower" />
          </FormField>
        </div>
        <FormField label="Google Maps link" htmlFor={fieldId("meetingLocation")} required error={errors.meetingLocation}
          help="In Google Maps, tap Share and paste the link. Management uses it to see where the meeting is.">
          <Input id={fieldId("meetingLocation")} className={input} type="url" inputMode="url" value={form.meetingLocation} aria-invalid={!!errors.meetingLocation}
            onChange={e => set("meetingLocation", e.target.value)} onBlur={e => blurCheck("meetingLocation", e.target.value)} placeholder="https://maps.app.goo.gl/…" />
        </FormField>
      </Fieldset>

      {isMorningMeeting && (
        <Fieldset legend="Check-in on the day">
          <p className="-mt-2 text-xs text-muted">The meeting starts before 1 PM. Where will you check in?</p>
          <div role="radiogroup" aria-label="Check-in on the day" className="grid gap-2 sm:grid-cols-2">
            <CheckInOption selected={form.checkInPreference === "office"} onSelect={() => set("checkInPreference", "office")}
              icon={<Building2 className="h-4 w-4" aria-hidden />} title="At the office" body="Normal check-in inside the office radius." />
            <CheckInOption selected={form.checkInPreference === "field"} onSelect={() => set("checkInPreference", "field")}
              icon={<MapPin className="h-4 w-4" aria-hidden />} title="At the meeting place" body="Check in from the client's location that day." />
          </div>
        </Fieldset>
      )}

      <Fieldset legend="Notes">
        <FormField label="Notes for the approver" htmlFor="omf-notes" help="Optional.">
          <Textarea id="omf-notes" rows={3} className={input} value={form.notes} onChange={e => set("notes", e.target.value)}
            placeholder="Client is interested in units 4A and 5B and expects to decide this week." />
        </FormField>
      </Fieldset>

      <p className="flex items-start gap-2.5 rounded-md bg-info-50 px-3 py-2.5 text-xs leading-5 text-info-700 dark:bg-blue-950 dark:text-blue-300">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>
          Once approved, <strong>Start</strong> opens {START_WINDOW_MINUTES / 60} hour before the meeting. While it runs, this
          device shares its location with management whenever you allow it; each reading shows its time.
        </span>
      </p>

      <div className="flex flex-col gap-3 border-t border-border pt-5 sm:flex-row sm:items-center sm:justify-end">
        {errorCount > 0 && (
          <p role="alert" className="text-sm font-medium text-danger-700 dark:text-rose-300 sm:mr-auto">
            Fix {errorCount} field{errorCount === 1 ? "" : "s"} to send the request.
          </p>
        )}
        <Button type="submit" className="h-11 sm:h-10">Send for approval<ArrowRight className="h-4 w-4" aria-hidden /></Button>
      </div>
    </form>
  );
}
