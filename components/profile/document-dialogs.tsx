"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { todayISO } from "@/lib/format";
import type { Employee } from "@/lib/employees-store";
import { addCustomDoc, markDocReceived, type EmployeeDocument } from "@/lib/employee-documents-store";

/** Add a document to one employee's checklist. */
export function AddDocumentDialog({ open, onOpenChange, employeeId, onAdded }: {
  open: boolean; onOpenChange: (o: boolean) => void; employeeId: string; onAdded: () => void;
}) {
  const [doc, setDoc] = useState({ name: "", nameAr: "", required: false });
  const [tried, setTried] = useState(false);
  useEffect(() => { if (open) { setDoc({ name: "", nameAr: "", required: false }); setTried(false); } }, [open]);
  const error = tried && !doc.name.trim() ? "Name the document." : undefined;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!doc.name.trim()) return;
    addCustomDoc({ employeeId, name: doc.name.trim(), nameAr: doc.nameAr.trim(), required: doc.required, status: "pending" });
    onOpenChange(false);
    onAdded();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={submit} noValidate className="grid gap-4">
          <DialogHeader><DialogTitle>Add document</DialogTitle><DialogDescription>It is added as Not requested; request it when you need it.</DialogDescription></DialogHeader>
          <FormField label="Document name" htmlFor="doc-name" required error={error}>
            <Input id="doc-name" value={doc.name} onChange={e => setDoc(d => ({ ...d, name: e.target.value }))} placeholder="e.g. Work permit" />
          </FormField>
          <FormField label="Arabic name" htmlFor="doc-name-ar">
            <Input id="doc-name-ar" value={doc.nameAr} onChange={e => setDoc(d => ({ ...d, nameAr: e.target.value }))} dir="rtl" lang="ar" />
          </FormField>
          <label className="flex cursor-pointer items-center gap-2.5 text-sm text-primary">
            <Checkbox checked={doc.required} onCheckedChange={c => setDoc(d => ({ ...d, required: c === true }))} /> Required for this employee
          </label>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit">Add document</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Confirm a submitted document was received, with an optional expiry date and note. */
export function ReceiveDocumentDialog({ doc, employee, viewerName, onOpenChange, onDone }: {
  doc: EmployeeDocument | null; employee: Employee; viewerName: string; onOpenChange: (o: boolean) => void; onDone: () => void;
}) {
  const [form, setForm] = useState({ expiresAt: "", notes: "" });
  useEffect(() => { if (doc) setForm({ expiresAt: "", notes: "" }); }, [doc]);
  return (
    <Dialog open={doc !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {doc && (
          <>
            <DialogHeader>
              <DialogTitle>Mark {doc.name} as received?</DialogTitle>
              <DialogDescription>From {employee.name}. Recorded as received by {viewerName} today.</DialogDescription>
            </DialogHeader>
            <FormField label="Expiry date (optional)" help="For documents that run out, such as a work permit.">
              <DatePicker value={form.expiresAt} onChange={v => setForm(f => ({ ...f, expiresAt: v }))} min={todayISO()} ariaLabel="Expiry date" />
            </FormField>
            <FormField label="Note (optional)" htmlFor="recv-note">
              <Input id="recv-note" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="e.g. Original and copy on file" dir="auto" />
            </FormField>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="button" onClick={() => {
                markDocReceived(employee.id, doc.id, viewerName, { expiresAt: form.expiresAt || undefined, notes: form.notes.trim() || undefined });
                onOpenChange(false);
                onDone();
              }}>Mark received</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
