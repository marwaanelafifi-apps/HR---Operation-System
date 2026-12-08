"use client";

import { todayISO } from "@/lib/format";
import { useState } from "react";
import { ArrowRight, Building2, Calendar, Check, Clock3, Link2, MapPin, Phone, StickyNote, User } from "lucide-react";
import { DatePicker } from "@/components/ui/date-picker";
import { Button } from "@/components/ui/button";
import { zones } from "@/lib/mock-data";
import { addVisit } from "@/lib/requests-store";
import { useIdentity } from "@/components/identity-context";
import { CustomSelect, TimePicker } from "@/components/meetings/form-controls";

type FormState = "idle" | "submitting" | "submitted";

function validatePhone(localNumber: string) {
  const digits = localNumber.replace(/\D/g, "");
  if (!localNumber.trim()) return "Mobile number is required.";
  if (digits.length < 7) return "Number is too short.";
  return null;
}

function validateMapsLink(url: string): string | null {
  if (!url.trim()) return "Google Maps link is required.";
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "");
    if (
      host === "google.com" ||
      host === "maps.google.com" ||
      host === "maps.app.goo.gl" ||
      host === "goo.gl" ||
      host === "maps.googleapis.com" ||
      host.endsWith(".google.com")
    ) return null;
    return "Must be a Google Maps link (maps.google.com or goo.gl/maps).";
  } catch {
    return "Must be a valid Google Maps URL.";
  }
}

// Earliest bookable date for an outside meeting. Same-day requests are currently allowed.
// To require one day's notice again, return addDaysISO(1) (from lib/format) instead.

// ─── Main form ────────────────────────────────────────────────────────────────
export function OutsideMeetingForm({ onDone }: { onDone?: () => void } = {}) {
  const { employeeName, employeeRole } = useIdentity();
  const [state, setState] = useState<FormState>("idle");

  const [form, setForm] = useState({
    clientName: "",
    clientNumber: "",
    date: todayISO(),
    time: "10:00",
    zone: "",
    projectName: "",
    meetingLocation: "",
    notes: "",
    checkInPreference: "office" as "office" | "field",
  });
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [mapsError, setMapsError] = useState<string | null>(null);

  // Before 1:00 PM → show check-in location selector; 1 PM or later → hide it (checkout handled at close)
  const isMorningMeeting = (() => {
    const [h] = form.time.split(":").map(Number);
    return h < 13;
  })();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const phoneErr = validatePhone(form.clientNumber);
    const mapsErr = validateMapsLink(form.meetingLocation);
    if (phoneErr) { setPhoneError(phoneErr); return; }
    if (mapsErr) { setMapsError(mapsErr); return; }
    setPhoneError(null);
    setMapsError(null);
    addVisit({
      employeeName,
      employeeRole,
      clientName: form.clientName.trim(),
      clientNumber: form.clientNumber.trim(),
      date: form.date,
      time: form.time,
      zone: form.zone,
      projectName: form.projectName.trim(),
      meetingLocation: form.meetingLocation.trim(),
      notes: form.notes.trim(),
      checkInPreference: form.checkInPreference,
    });
    setState("submitted");
  };

  const resetForm = () => {
    setState("idle");
    setForm({ clientName: "", clientNumber: "", date: todayISO(), time: "10:00", zone: "", projectName: "", meetingLocation: "", notes: "", checkInPreference: "office" });
    setPhoneError(null);
    setMapsError(null);
  };

  if (state === "submitted") {
    return (
      <div className="p-8 text-center">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-brand-50 dark:bg-brand-800">
          <Check className="h-8 w-8 text-brand-700 dark:text-brand-300" />
        </div>
        <h2 className="mt-5 text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">Request submitted</h2>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500 dark:text-slate-400">
          Pending <span className="font-semibold text-slate-700 dark:text-slate-200">CEO / GM approval</span>. The meeting check-in location activates only after approval.
        </p>
        <div className="mx-auto mt-6 max-w-xs rounded-2xl border border-brand-100 bg-brand-25 p-4 text-left dark:border-slate-800 dark:bg-slate-800">
          <p className="mb-3 text-[10px] font-bold uppercase tracking-widest text-slate-400">Summary</p>
          <div className="space-y-2">
            <Row label="Client" value={form.clientName} />
            <Row label="Date" value={`${form.date} · ${form.time}`} />
            <Row label="Zone" value={form.zone} />
            <Row label="Project" value={form.projectName} />
          </div>
        </div>
        <div className="mt-6 flex justify-center gap-2">
          <Button variant="outline" onClick={resetForm}>Submit another</Button>
          {onDone && <Button className="bg-brand-700 text-white hover:bg-brand-800" onClick={onDone}>Done</Button>}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="p-6">

          {/* Section: Client */}
          <SectionLabel>Client details</SectionLabel>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <IconField label="Client Name" icon={<User className="h-4 w-4" />} required>
              <input
                required
                value={form.clientName}
                onChange={e => setForm({ ...form, clientName: e.target.value })}
                placeholder="Mohammed Al-Rashidy"
              />
            </IconField>

            <IconField label="Client Number" icon={<Phone className="h-4 w-4" />} required>
              <input
                required
                type="tel"
                value={form.clientNumber}
                onChange={e => {
                  setForm({ ...form, clientNumber: e.target.value });
                  if (phoneError) setPhoneError(validatePhone(e.target.value));
                }}
                onBlur={e => { if (e.target.value) setPhoneError(validatePhone(e.target.value)); }}
                placeholder="e.g. 01012345678"
              />
              {phoneError && <span className="mt-1 block text-xs font-medium text-rose-600">{phoneError}</span>}
            </IconField>
          </div>

          {/* Section: Schedule */}
          <SectionLabel className="mt-7">Schedule</SectionLabel>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <IconField label="Date" icon={<Calendar className="h-4 w-4" />} required hint="Today or later">
              <DatePicker required value={form.date} min={todayISO()} onChange={v => setForm({ ...form, date: v })} />
            </IconField>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">Time <span className="text-rose-500">*</span></label>
              <TimePicker value={form.time} onChange={v => setForm({ ...form, time: v })} />
            </div>
          </div>

          {/* Section: Meeting */}
          <SectionLabel className="mt-7">Meeting details</SectionLabel>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
                Zone <span className="text-rose-500">*</span>
              </label>
              <CustomSelect
                value={form.zone}
                onChange={v => setForm({ ...form, zone: v })}
                placeholder="Select a zone"
                options={zones.filter(z => z.active).map(z => z.name)}
              />
            </div>
            <IconField label="Project Name" icon={<Building2 className="h-4 w-4" />} required>
              <input required value={form.projectName} onChange={e => setForm({ ...form, projectName: e.target.value })} placeholder="Midtown East Tower" />
            </IconField>
          </div>

          <div className="mt-4">
            <IconField label="Meeting Location (Google Maps link)" icon={<Link2 className="h-4 w-4" />} required hint="Paste a Google Maps link — shared with admin for live tracking">
              <input
                required
                type="url"
                value={form.meetingLocation}
                onChange={e => { setForm({ ...form, meetingLocation: e.target.value }); if (mapsError) setMapsError(validateMapsLink(e.target.value)); }}
                onBlur={e => { if (e.target.value) setMapsError(validateMapsLink(e.target.value)); }}
                placeholder="https://maps.google.com/?q=..."
              />
              {mapsError && <span className="mt-1 block text-xs font-medium text-rose-600">{mapsError}</span>}
            </IconField>
          </div>

          {/* Check-in preference — only relevant for morning meetings */}
          {isMorningMeeting && <div className="mt-6">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Check-in on meeting day</p>
            {true ? (
              <>
                <p className="mt-1 text-xs text-slate-500">Where will you check in when this meeting is approved?</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setForm(f => ({ ...f, checkInPreference: "office" }))}
                    className={`flex flex-col gap-1 rounded-xl border-2 p-3 text-left transition ${form.checkInPreference === "office" ? "border-brand-700 bg-brand-50 dark:bg-brand-800/30" : "border-brand-100 bg-white hover:border-brand-700/50 dark:border-slate-700 dark:bg-slate-900"}`}
                  >
                    <span className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-white">
                      <Building2 className="h-4 w-4 text-brand-700 dark:text-brand-300" />
                      From the office
                      {form.checkInPreference === "office" && <Check className="ml-auto h-4 w-4 text-brand-700" />}
                    </span>
                    <span className="text-xs text-slate-500">Normal attendance — GPS check at office radius.</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm(f => ({ ...f, checkInPreference: "field" }))}
                    className={`flex flex-col gap-1 rounded-xl border-2 p-3 text-left transition ${form.checkInPreference === "field" ? "border-brand-700 bg-brand-50 dark:bg-brand-800/30" : "border-brand-100 bg-white hover:border-brand-700/50 dark:border-slate-700 dark:bg-slate-900"}`}
                  >
                    <span className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-white">
                      <MapPin className="h-4 w-4 text-brand-700 dark:text-brand-300" />
                      From meeting location
                      {form.checkInPreference === "field" && <Check className="ml-auto h-4 w-4 text-brand-700" />}
                    </span>
                    <span className="text-xs text-slate-500">Check in directly from the client site on that day.</span>
                  </button>
                </div>
              </>
            ) : null}
          </div>}

          <div className="mt-6">
            <IconField label="Additional Notes" icon={<StickyNote className="h-4 w-4" />} hint="Optional — context for the CEO / GM review">
              <textarea rows={3} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} placeholder="Client is interested in Units 4A and 5B, expecting to close this week." className="resize-none" />
            </IconField>
          </div>

          {/* Notice */}
          <div className="mt-5 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 dark:border-amber-800/40 dark:bg-amber-950/20">
            <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <p className="text-xs leading-5 text-amber-800 dark:text-amber-200">
              The <strong>Start</strong> button unlocks 30 minutes before the scheduled time — once the CEO / GM approves the request. Your live location is shared with management while the meeting is active.
            </p>
          </div>

          {/* Submit */}
          <div className="mt-6 flex justify-end">
            <Button type="submit" disabled={state === "submitting"} className="bg-brand-700 text-white hover:bg-brand-800 disabled:opacity-60">
              {state === "submitting" ? "Submitting…" : "Submit for approval"}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </form>
  );
}

// ─── Small helpers ────────────────────────────────────────────────────────────

function SectionLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={`text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500 ${className ?? ""}`}>
      {children}
    </p>
  );
}

function IconField({ label, icon, required, hint, children }: { label: string; icon: React.ReactNode; required?: boolean; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
        {label}{required && <span className="ml-0.5 text-rose-500">*</span>}
      </span>
      <span className="relative block">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 [.textarea-wrap_&]:top-3 [.textarea-wrap_&]:translate-y-0">
          {icon}
        </span>
        <span className="block [&>input]:w-full [&>input]:rounded-xl [&>input]:border [&>input]:border-brand-100 [&>input]:bg-transparent [&>input]:py-2.5 [&>input]:pl-10 [&>input]:pr-3.5 [&>input]:text-sm [&>input]:text-slate-900 [&>input]:outline-none [&>input]:transition [&>input]:placeholder:text-slate-400 [&>input]:focus:border-brand-700 [&>input]:focus:ring-1 [&>input]:focus:ring-brand-700/20 [&>textarea]:w-full [&>textarea]:rounded-xl [&>textarea]:border [&>textarea]:border-brand-100 [&>textarea]:bg-transparent [&>textarea]:py-2.5 [&>textarea]:pl-10 [&>textarea]:pr-3.5 [&>textarea]:text-sm [&>textarea]:text-slate-900 [&>textarea]:outline-none [&>textarea]:transition [&>textarea]:placeholder:text-slate-400 [&>textarea]:focus:border-brand-700 [&>textarea]:focus:ring-1 [&>textarea]:focus:ring-brand-700/20 dark:[&>input]:border-slate-700 dark:[&>input]:text-white dark:[&>textarea]:border-slate-700 dark:[&>textarea]:text-white">
          {children}
        </span>
      </span>
      {hint && <span className="block text-xs text-slate-400">{hint}</span>}
    </label>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="shrink-0 text-slate-500">{label}</span>
      <span className="text-right font-semibold text-slate-900 dark:text-slate-100">{value}</span>
    </div>
  );
}

