"use client";

import { useRef, useState } from "react";
import { Bell, Check, FileSearch, FileText, MoreHorizontal, Paperclip, Plus, RotateCcw, Trash2, Upload, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StatusPill } from "@/components/ui/status-pill";
import { IdImage } from "@/components/recruitment/tabs/documents-panel";
import { Lightbox, Panel, type PreviewItem } from "@/components/recruitment/ui";
import { fmtDateGB } from "@/lib/format";
import { canEmployeeUpload } from "@/lib/document-review";
import { DOC_STATUS_LABEL, DOC_STATUS_TONE, docProgress } from "@/lib/employee-profile";
import type { Employee } from "@/lib/employees-store";
import {
  attachDocFile, deleteDoc, employeeUploadForReview, removeDocAttachment, requestDoc, resetDoc,
  type DocAttachment, type EmployeeDocument,
} from "@/lib/employee-documents-store";
import { AddDocumentDialog, FileChip, ReceiveDocumentDialog, ReviewDocumentDialog } from "./document-dialogs";

const MAX_MB = 5;
const ACCEPT = "application/pdf,image/*";

type Pending =
  | { kind: "delete"; doc: EmployeeDocument }
  | { kind: "detach"; doc: EmployeeDocument }
  | { kind: "reset"; doc: EmployeeDocument };

/**
 * HR documents checklist. HR requests, receives, attaches and removes; the employee uploads what
 * was requested and the upload waits for HR's review (Phase 7 A4: approve, or reject with a reason
 * the employee sees). National ID images are blurred until revealed. Anything that removes a file
 * or a record asks first. Files are kept in this browser only (5 MB each).
 */
export function DocumentsSection({ emp, docs: allDocs, hrView, viewerId, viewerName, refresh, onNotice = () => {} }: {
  emp: Employee;
  docs: EmployeeDocument[];
  /** HR tools on this profile (hr_manage): request, receive, review uploads. */
  hrView: boolean;
  viewerId: string;
  viewerName: string;
  refresh: () => void;
  /** A short confirmation shown by the page after a change (no toasts in this app yet). */
  onNotice?: (msg: string) => void;
}) {
  // The employee sees only what HR has asked for or has; the rest is one line, not seven rows
  // they cannot act on (critique PF3-F10). HR sees the whole checklist.
  const docs = hrView ? allDocs : allDocs.filter(d => d.status !== "pending");
  const notAskedYet = allDocs.length - docs.length;
  const toRequest = allDocs.filter(d => d.status === "pending");
  const [adding, setAdding] = useState(false);
  const [receiving, setReceiving] = useState<EmployeeDocument | null>(null);
  const [reviewing, setReviewing] = useState<EmployeeDocument | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewItem | null>(null);
  const p = docProgress(allDocs);
  // "Attach a file and mark received" lives in the row menu; the menu closes, so one hidden input does the picking.
  const attachInput = useRef<HTMLInputElement>(null);
  const attachTarget = useRef<EmployeeDocument | null>(null);

  /** `save` returns an error to show, or nothing when stored. */
  function readFile(doc: EmployeeDocument, file: File, save: (a: DocAttachment) => string | void) {
    setError(null);
    if (file.size > MAX_MB * 1024 * 1024) { setError(`${file.name} is larger than ${MAX_MB} MB. Choose a smaller file.`); return; }
    setBusyId(doc.id);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const err = save({ fileName: file.name, fileType: file.type, fileSizeBytes: file.size, dataUrl: reader.result as string, attachedAt: new Date().toISOString(), attachedBy: viewerName });
        if (err) setError(err);
      } catch { setError("The browser's storage is full. Remove an older file and try again."); }
      setBusyId(null);
      refresh();
    };
    reader.onerror = () => { setError("The file could not be read. Try again."); setBusyId(null); };
    reader.readAsDataURL(file);
  }

  function FileButton({ doc, label, onFile, primary }: { doc: EmployeeDocument; label: string; onFile: (f: File) => void; primary?: boolean }) {
    const busy = busyId === doc.id;
    return (
      <Button asChild size="sm" variant={primary ? "default" : "outline"} className={busy ? "pointer-events-none opacity-60" : undefined}>
        <label className="cursor-pointer has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand-600">
          {primary ? <Upload aria-hidden className="h-4 w-4" /> : <Paperclip aria-hidden className="h-4 w-4" />}
          {busy ? "Reading file…" : label}
          <input type="file" accept={ACCEPT} className="sr-only" aria-label={`${label}: ${doc.name}`}
            onChange={e => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
        </label>
      </Button>
    );
  }

  const subLine = (d: EmployeeDocument) => {
    if (d.status === "requested") return `Requested${d.requestedBy ? ` by ${d.requestedBy}` : ""} · ${fmtDateGB(d.requestedAt, "")}`;
    if (d.status === "employee_submitted") return `Submitted ${fmtDateGB(d.submittedAt, "")} · waiting for HR to check it`;
    if (d.status === "pending_review") return `Uploaded ${fmtDateGB(d.submittedAt, "")} · ${hrView ? "waiting for your review" : "waiting for HR to review it"}`;
    if (d.status === "rejected") return `Rejected${d.reviewedBy ? ` by ${d.reviewedBy}` : ""} · ${fmtDateGB(d.reviewedAt, "")}${hrView ? "" : " · upload a new file"}`;
    if (d.status === "received") return `Received${d.receivedBy ? ` by ${d.receivedBy}` : ""} · ${fmtDateGB(d.receivedAt, "")}${d.expiresAt ? ` · expires ${fmtDateGB(d.expiresAt)}` : ""}`;
    return hrView ? "Not asked for yet" : "HR will ask you for this when it's needed";
  };

  return (
    <Panel id="docs-heading" title="HR documents"
      description={hrView || docs.length > 0 ? `${p.received} of ${p.total} received · ${p.requiredReceived} of ${p.requiredTotal} required` : "HR has not asked you for any documents yet."}
      actions={hrView && (
        <div className="flex flex-wrap gap-2">
          {toRequest.length > 0 && (
            <Button size="sm" onClick={() => { toRequest.forEach(d => requestDoc(emp.id, d.id, viewerName)); refresh(); onNotice(`${toRequest.length} document${toRequest.length === 1 ? "" : "s"} requested from ${emp.name.split(" ")[0]}.`); }}>
              <Bell aria-hidden className="h-4 w-4" /> Request all {toRequest.length}
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => setAdding(true)}><Plus aria-hidden className="h-4 w-4" /> Add document</Button>
        </div>
      )}>
      <div className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-brand-50 dark:bg-slate-800" role="progressbar"
        aria-label="Documents received" aria-valuemin={0} aria-valuemax={p.total} aria-valuenow={p.received}>
        <div className="h-full rounded-full bg-brand-700 dark:bg-brand-400" style={{ width: `${p.total ? (p.received / p.total) * 100 : 0}%` }} />
      </div>
      {!hrView && p.withEmployee > 0 && (
        <p className="mb-3 rounded-md bg-warning-50 px-3 py-2 text-sm text-warning-700 dark:bg-amber-950 dark:text-amber-200">
          HR asked you for {p.withEmployee} document{p.withEmployee === 1 ? "" : "s"}. Attach each file below (PDF or image, up to {MAX_MB} MB).
        </p>
      )}
      {error && (
        <p role="alert" className="mb-3 flex items-start gap-2 rounded-md bg-danger-50 px-3 py-2 text-sm text-danger-700 dark:bg-rose-950 dark:text-rose-200">
          <X aria-hidden className="mt-0.5 h-4 w-4 shrink-0" /><span className="flex-1">{error}</span>
          <button type="button" className="text-xs font-semibold underline" onClick={() => setError(null)}>Dismiss</button>
        </p>
      )}

      {docs.length === 0 ? (
        <p className="py-6 text-center text-sm text-secondary"><FileText aria-hidden className="mx-auto mb-2 h-6 w-6 text-muted" />{hrView ? "No documents tracked yet." : "Nothing needed from you right now."}</p>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {docs.map(d => {
            const isId = d.name === "National ID Copy";
            const front = isId ? emp.idFrontData ?? (d.attachment?.fileType.startsWith("image/") ? d.attachment.dataUrl : undefined) : undefined;
            const back = isId ? emp.idBackData : undefined;
            const stem = emp.name.replace(/\s+/g, "_");
            return (
              <li key={d.id} className="py-3">
                {(() => {
                  // One action per row, chosen by status (critique PF4-1); the rest is in the row menu.
                  const primary = hrView
                    ? d.status === "pending"
                      ? <Button size="sm" variant="outline" onClick={() => { requestDoc(emp.id, d.id, viewerName); refresh(); onNotice(`${d.name} requested from ${emp.name.split(" ")[0]}.`); }}><Bell aria-hidden className="h-4 w-4" /> Request</Button>
                      : d.status === "employee_submitted"
                        ? <Button size="sm" onClick={() => setReceiving(d)}><Check aria-hidden className="h-4 w-4" /> Mark received</Button>
                        : d.status === "pending_review"
                          ? <Button size="sm" onClick={() => setReviewing(d)}><FileSearch aria-hidden className="h-4 w-4" /> Review</Button>
                          : null
                    : canEmployeeUpload(d)
                      ? <FileButton doc={d} label={d.status === "rejected" ? "Upload a new file" : "Attach and submit"} primary
                          onFile={f => readFile(d, f, a => {
                            const res = employeeUploadForReview(emp.id, d.id, a);
                            if (!res.ok) return res.error;
                            onNotice(`${d.name} uploaded. HR will review it; the result shows here.`);
                          })} />
                      : null;
                  return (
                    <>
                      <div className="flex items-start gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="font-medium text-primary"><bdi>{d.name}</bdi></span>
                            {d.required && <Badge tone="brand" className="py-0.5">Required</Badge>}
                            {d.nameAr && <span className="text-sm text-secondary" dir="rtl" lang="ar">{d.nameAr}</span>}
                          </p>
                          <p className="mt-0.5 text-sm text-secondary">{subLine(d)}</p>
                          {d.status === "rejected" && d.rejectedReason && (
                            <p className="mt-1 rounded-md bg-danger-50 px-2 py-1 text-sm text-danger-700 dark:bg-rose-950 dark:text-rose-200" dir="auto">
                              <span className="font-medium">Reason:</span> {d.rejectedReason}
                            </p>
                          )}
                          {d.notes && <p className="mt-0.5 text-sm text-muted" dir="auto">{d.notes}</p>}
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          {/* "Not requested" is already said by the line under the name. */}
                          {d.status !== "pending" && <StatusPill status={DOC_STATUS_LABEL[d.status]} tone={DOC_STATUS_TONE[d.status]} />}
                          {primary && <div className="hidden sm:block">{primary}</div>}
                          {hrView && (
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-9 w-9" aria-label={`More actions for ${d.name}`}><MoreHorizontal aria-hidden className="h-4 w-4" /></Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-60">
                                {d.status === "requested" && (
                                  <DropdownMenuItem className="gap-2" onSelect={() => { requestDoc(emp.id, d.id, viewerName); refresh(); onNotice(`${d.name} asked for again from ${emp.name.split(" ")[0]}.`); }}>
                                    <Bell aria-hidden className="h-4 w-4" /> Ask again
                                  </DropdownMenuItem>
                                )}
                                {!d.attachment && (
                                  <DropdownMenuItem className="gap-2" onSelect={() => { attachTarget.current = d; attachInput.current?.click(); }}>
                                    <Upload aria-hidden className="h-4 w-4" /> Attach a file and mark received
                                  </DropdownMenuItem>
                                )}
                                {d.status === "received" && <DropdownMenuItem className="gap-2" onSelect={() => setPending({ kind: "reset", doc: d })}><RotateCcw aria-hidden className="h-4 w-4" /> Mark as not received</DropdownMenuItem>}
                                {d.attachment && <DropdownMenuItem className="gap-2" onSelect={() => setPending({ kind: "detach", doc: d })}><Paperclip aria-hidden className="h-4 w-4" /> Remove the attached file</DropdownMenuItem>}
                                <DropdownMenuSeparator />
                                <DropdownMenuItem className="gap-2 text-danger-700 focus:text-danger-700 dark:text-rose-300" onSelect={() => setPending({ kind: "delete", doc: d })}>
                                  <Trash2 aria-hidden className="h-4 w-4" /> Delete from the checklist
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}
                        </div>
                      </div>
                      {primary && <div className="mt-2 sm:hidden">{primary}</div>}
                    </>
                  );
                })()}

                {isId && (front || back) && (
                  <div className="mt-3 grid max-w-md grid-cols-2 gap-3">
                    <IdImage src={front} side="Front" filename={`${stem}_ID_front`} onView={src => setPreview({ src, title: "National ID — front", filename: `${stem}_ID_front` })} />
                    <IdImage src={back} side="Back" filename={`${stem}_ID_back`} onView={src => setPreview({ src, title: "National ID — back", filename: `${stem}_ID_back` })} />
                  </div>
                )}

                {d.attachment && !(isId && front === d.attachment.dataUrl) && (
                  <div className="mt-2"><FileChip file={d.attachment} /></div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!hrView && notAskedYet > 0 && <p className="mt-3 text-xs text-muted">{notAskedYet} more document{notAskedYet === 1 ? "" : "s"} HR may ask you for later. Nothing to do until they do.</p>}
      {hrView && <p className="mt-3 text-xs text-muted">Files: PDF or image, up to {MAX_MB} MB each. Stored in this browser only.</p>}

      {hrView && (
        <input ref={attachInput} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1} aria-hidden
          onChange={e => { const f = e.target.files?.[0]; const d = attachTarget.current; e.target.value = ""; if (f && d) readFile(d, f, a => { attachDocFile(emp.id, d.id, a); onNotice(`${d.name} attached and marked received.`); }); }} />
      )}
      <Lightbox preview={preview} onClose={() => setPreview(null)} />
      <AddDocumentDialog open={adding} onOpenChange={setAdding} employeeId={emp.id} onAdded={refresh} />
      <ReviewDocumentDialog doc={reviewing} employee={emp} reviewer={{ id: viewerId, name: viewerName }}
        onOpenChange={o => { if (!o) setReviewing(null); }} onDone={msg => { refresh(); onNotice(msg); }} />
      <ReceiveDocumentDialog doc={receiving} employee={emp} viewerName={viewerName} onOpenChange={o => { if (!o) setReceiving(null); }} onDone={() => { refresh(); if (receiving) onNotice(`${receiving.name} marked as received.`); }} />
      <ConfirmDialog
        open={pending !== null}
        onOpenChange={o => { if (!o) setPending(null); }}
        variant={pending?.kind === "reset" && !pending.doc.attachment ? "default" : "danger"}
        title={!pending ? "" : pending.kind === "delete" ? `Delete ${pending.doc.name} from the checklist?` : pending.kind === "detach" ? `Remove the file attached to ${pending.doc.name}?` : `Mark ${pending.doc.name} as not received?`}
        description={!pending ? "" : pending.kind === "delete" ? `The document, its status and any attached file are removed from this employee's checklist.${pending.doc.required ? " It is a required document." : ""} This cannot be undone.`
          : pending.kind === "detach" ? `${pending.doc.attachment?.fileName ?? "The file"} is deleted from this browser. The document keeps its status.`
          : `It goes back to Not requested, so it can be requested again.${pending.doc.attachment ? ` The attached file, ${pending.doc.attachment.fileName}, is deleted too.` : ""}`}
        confirmLabel={!pending ? "" : pending.kind === "delete" ? "Delete document" : pending.kind === "detach" ? "Remove file" : "Mark not received"}
        onConfirm={() => {
          if (!pending) return;
          if (pending.kind === "delete") deleteDoc(emp.id, pending.doc.id);
          else if (pending.kind === "detach") removeDocAttachment(emp.id, pending.doc.id);
          else resetDoc(emp.id, pending.doc.id);
          setPending(null);
          refresh();
        }}
      />
    </Panel>
  );
}
