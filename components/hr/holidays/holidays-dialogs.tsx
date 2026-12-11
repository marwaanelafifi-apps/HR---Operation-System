"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { fmtDateGB, fmtWeekdayDateYear } from "@/lib/format";
import { HOLIDAY_KIND_LABEL } from "@/lib/holidays-view";
import { canShiftToThursday, type PublicHoliday } from "@/lib/work-schedule";

/** Add a holiday: date, name and type (all required). */
export function AddHolidayDialog({ open, onOpenChange, existing, onAdd }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  existing: PublicHoliday[];
  onAdd: (h: PublicHoliday) => void;
}) {
  const [form, setForm] = useState<{ date: string; name: string; kind: PublicHoliday["kind"] }>({ date: "", name: "", kind: "civil" });
  const [tried, setTried] = useState(false);
  useEffect(() => { if (open) { setForm({ date: "", name: "", kind: "civil" }); setTried(false); } }, [open]);
  const taken = existing.find(h => h.date === form.date);
  const errors = {
    date: !form.date ? "Pick the date." : taken ? `${fmtDateGB(form.date)} is already ${taken.name}.` : undefined,
    name: !form.name.trim() ? "Name the holiday." : undefined,
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (errors.date || errors.name) return;
    onAdd({ date: form.date, name: form.name.trim(), kind: form.kind });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Add holiday</DialogTitle>
            <DialogDescription>A holiday is a day off for everyone: no late-arrival deductions apply.</DialogDescription>
          </DialogHeader>
          <FormField label="Date" required error={tried ? errors.date : undefined}>
            <DatePicker value={form.date} onChange={v => setForm(f => ({ ...f, date: v }))} ariaLabel="Holiday date" />
          </FormField>
          <FormField label="Name" htmlFor="holiday-name" required error={tried ? errors.name : undefined}>
            <Input id="holiday-name" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Eid al-Fitr" dir="auto" />
          </FormField>
          <FormField label="Type">
            <Select value={form.kind} onValueChange={v => setForm(f => ({ ...f, kind: v as PublicHoliday["kind"] }))}>
              <SelectTrigger aria-label="Holiday type"><SelectValue /></SelectTrigger>
              <SelectContent>{(Object.keys(HOLIDAY_KIND_LABEL) as PublicHoliday["kind"][]).map(k => <SelectItem key={k} value={k}>{HOLIDAY_KIND_LABEL[k]}</SelectItem>)}</SelectContent>
            </Select>
          </FormField>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit">Add holiday</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Move a holiday to another date (a Thursday is suggested when the law allows it). */
export function MoveHolidayDialog({ target, existing, noticeSent, onOpenChange, onDateChange, onConfirm }: {
  target: { holiday: PublicHoliday; newDate: string } | null;
  existing: PublicHoliday[];
  noticeSent: boolean;
  onOpenChange: (open: boolean) => void;
  onDateChange: (date: string) => void;
  onConfirm: () => void;
}) {
  const same = !!target && target.newDate === target.holiday.date;
  // Moving onto another holiday used to delete the moved one silently.
  const taken = target && !same ? existing.find(h => h.date === target.newDate) : undefined;
  const error = same ? "Pick a different date." : taken ? `${fmtDateGB(taken.date)} is already ${taken.name}.` : undefined;
  return (
    <Dialog open={target !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {target && (
          <>
            <DialogHeader>
              <DialogTitle>Move {target.holiday.name}</DialogTitle>
              <DialogDescription>Now on {fmtWeekdayDateYear(target.holiday.date)}.</DialogDescription>
            </DialogHeader>
            <FormField label="New date" required error={error}
              help={canShiftToThursday(target.holiday) ? "Egyptian labour law lets a non-Islamic holiday on Sunday to Wednesday be observed on the nearest Thursday, so that Thursday is suggested." : undefined}>
              <DatePicker value={target.newDate} onChange={onDateChange} ariaLabel="New holiday date" />
            </FormField>
            {target.newDate && !error && <p className="text-sm text-secondary">Everyone gets {fmtWeekdayDateYear(target.newDate)} off instead.{noticeSent && " The notice already sent for the old date is revoked; send a new one afterwards."}</p>}
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="button" disabled={!target.newDate || !!error} onClick={onConfirm}>Move holiday</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
