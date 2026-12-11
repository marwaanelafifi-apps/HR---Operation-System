"use client";

import { useState } from "react";
import { useIdentity } from "@/components/identity-context";
import { DatePicker } from "@/components/ui/date-picker";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { fmtDateGB, todayISO } from "@/lib/format";
import { addLetter } from "@/lib/hr-requests-store";
import { LETTER_TYPES, letterErrors, missingList, type FormErrors, type LetterForm as Form } from "@/lib/my-requests";
import { RequestFormCard, SideCard, SubmittedNotice } from "./form-bits";

const LABELS: Record<keyof Form, string> = { letterType: "kind of letter", addressedTo: "addressed to", purpose: "what it's for", neededBy: "needed by" };
const blank = (): Form => ({ letterType: "", addressedTo: "", purpose: "", neededBy: "" });

/** An HR letter (employment or salary certificate, …) addressed to whoever needs it. */
export function LetterForm({ onHistory }: { onHistory: () => void }) {
  const { employeeId, employeeName } = useIdentity();
  const [form, setForm] = useState<Form>(blank);
  const [tried, setTried] = useState(false);
  const [sent, setSent] = useState<Form | null>(null);
  const today = todayISO();
  const errors: FormErrors<keyof Form> = tried ? letterErrors(form, today) : {};

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (Object.keys(letterErrors(form, today)).length) return;
    addLetter({ employeeId, employeeName, letterType: form.letterType, addressedTo: form.addressedTo.trim(), purpose: form.purpose.trim(), neededBy: form.neededBy });
    setSent(form);
  }

  if (sent) {
    return (
      <SubmittedNotice title="Letter request sent" onHistory={onHistory} onAnother={() => { setSent(null); setForm(blank()); setTried(false); }}>
        {sent.letterType} for {sent.addressedTo}, needed by {fmtDateGB(sent.neededBy)}. HR will tell you when it is ready.
      </SubmittedNotice>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <form id="letter-form" onSubmit={submit} noValidate>
        <RequestFormCard id="letter-form" title="Ask for an HR letter" submitLabel="Send letter request"
          description="HR prepares it in the name of the company and addresses it to whoever needs it."
          missing={tried ? missingList(errors, LABELS) : undefined}>
          <FormField label="Kind of letter" required error={errors.letterType}>
            <Select value={form.letterType} onValueChange={v => setForm(f => ({ ...f, letterType: v }))}>
              <SelectTrigger aria-label="Kind of letter" aria-invalid={!!errors.letterType}><SelectValue placeholder="Choose a letter" /></SelectTrigger>
              <SelectContent>{LETTER_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
            </Select>
          </FormField>
          <FormField label="Addressed to" htmlFor="lt-to" required error={errors.addressedTo}>
            <Input id="lt-to" value={form.addressedTo} onChange={e => setForm(f => ({ ...f, addressedTo: e.target.value }))} placeholder="e.g. German Embassy, CIB Bank" dir="auto" />
          </FormField>
          <FormField label="What it's for" htmlFor="lt-purpose" required error={errors.purpose}>
            <Textarea id="lt-purpose" rows={3} value={form.purpose} onChange={e => setForm(f => ({ ...f, purpose: e.target.value }))} placeholder="e.g. Visa application" dir="auto" />
          </FormField>
          <FormField label="Needed by" required error={errors.neededBy}>
            <DatePicker value={form.neededBy} min={today} onChange={v => setForm(f => ({ ...f, neededBy: v }))} ariaLabel="Needed by" />
          </FormField>
        </RequestFormCard>
      </form>
      <SideCard title="After you send it">
        <p>HR approves or declines it. You see the decision and any note in History and in the bell.</p>
        <p>Prototype: requests are saved in this browser only.</p>
      </SideCard>
    </div>
  );
}
