"use client";

import { useEffect, useState } from "react";
import { Check, Download, Eye, Paperclip, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { REJECT_REASON_MAX, rejectReasonError, type Reviewer } from "@/lib/document-review";
import { fmtDateGB, fmtTimeShort, todayISO } from "@/lib/format";
import type { Employee } from "@/lib/employees-store";
import {
  addCustomDoc, approveDocument, markDocReceived, rejectDocument, type DocAttachment, type EmployeeDocument,
} from "@/lib/employee-documents-store";

/** Open a stored file in a new tab, or download it when a file name is given. */
export function openBlob(dataUrl: string, fileType: string, fileName?: string) {
  const bytes = atob(dataUrl.split(",")[1] ?? "");
  const buf = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) buf[i] = bytes.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([buf], { type: fileType }));
  if (fileName) { const a = document.createElement("a"); a.href = url; a.download = fileName; a.click(); }
  else window.open(url, "_blank", "noopener,noreferrer");
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** File name, size, Open and Download. */
export function FileChip({ file }: { file: DocAttachment }) {
  return (
    <div className="inline-flex max-w-full items-center gap-1 rounded-md border border-border bg-surface-page px-2 py-1 text-sm">
      <Paperclip aria-hidden className="h-4 w-4 shrink-0 text-muted" />
      <span className="truncate text-primary">{file.fileName}</span>
      <span className="shrink-0 tabular-nums text-muted">{Math.max(1, Math.round(file.fileSizeBytes / 1024))} KB</span>
      <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Open ${file.fileName}`} onClick={() => openBlob(file.dataUrl, file.fileType)}><Eye aria-hidden className="h-4 w-4" /></Button>
      <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Download ${file.fileName}`} onClick={() => openBlob(file.dataUrl, file.fileType, file.fileName)}><Download aria-hidden className="h-4 w-4" /></Button>
    </div>
  );
}

/**
 * HR (hr_manage) decides on a file the employee uploaded (Phase 7 A4): Approve marks it received;
 * Reject needs a reason, which the employee sees with the document and in a notification.
 */
export function ReviewDocumentDialog({ doc, employee, reviewer, onOpenChange, onDone }: {
  doc: EmployeeDocument | null; employee: Employee; reviewer: Reviewer; onOpenChange: (o: boolean) => void; onDone: (msg: string) => void;
}) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (doc) { setRejecting(false); setReason(""); setError(null); } }, [doc]);
  const first = employee.name.split(" ")[0];

  function approve() {
    if (!doc) return;
    const res = approveDocument(employee, doc.id, reviewer);
    if (!res.ok) { setError(res.error); return; }
    onOpenChange(false);
    onDone(`${doc.name} approved. ${first} is told it was accepted.`);
  }

  function reject(e: React.FormEvent) {
    e.preventDefault();
    if (!doc) return;
    const err = rejectReasonError(reason);
    if (err) { setError(err); return; }
    const res = rejectDocument(employee, doc.id, reviewer, reason);
    if (!res.ok) { setError(res.error); return; }
    onOpenChange(false);
    onDone(`${doc.name} rejected. ${first} sees your reason and can upload a new file.`);
  }

  return (
    <Dialog open={doc !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {doc && (
          <form onSubmit={reject} noValidate className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Review {doc.name}</DialogTitle>
              <DialogDescription>
                {first} uploaded it{doc.submittedAt ? ` on ${fmtDateGB(doc.submittedAt)}, ${fmtTimeShort(doc.submittedAt)}` : ""}. Open the file, then approve it or say what is wrong.
              </DialogDescription>
            </DialogHeader>
            {doc.attachment ? <FileChip file={doc.attachment} /> : <p className="text-sm text-secondary">The file is missing from this browser.</p>}
            {rejecting && (
              <FormField label={`Reason (${first} sees this)`} htmlFor="doc-reject-reason" required error={error ?? undefined}
                help={`${reason.trim().length} / ${REJECT_REASON_MAX}`}>
                <Textarea id="doc-reject-reason" rows={3} dir="auto" autoFocus value={reason} maxLength={REJECT_REASON_MAX + 50}
                  onChange={e => { setReason(e.target.value); setError(null); }} aria-invalid={!!error}
                  placeholder="e.g. The photo is blurred; upload a clear scan of both sides." />
              </FormField>
            )}
            {!rejecting && error && <p role="alert" className="text-sm text-danger-700 dark:text-rose-300">{error}</p>}
            <DialogFooter className="gap-2">
              {rejecting ? (
                <>
                  <Button type="button" variant="outline" onClick={() => { setRejecting(false); setError(null); }}>Back</Button>
                  <Button type="submit" variant="destructive"><X aria-hidden className="h-4 w-4" /> Reject file</Button>
                </>
              ) : (
                <>
                  <Button type="button" variant="outline" onClick={() => setRejecting(true)}><X aria-hidden className="h-4 w-4" /> Reject…</Button>
                  <Button type="button" onClick={approve}><Check aria-hidden className="h-4 w-4" /> Approve</Button>
                </>
              )}
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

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
