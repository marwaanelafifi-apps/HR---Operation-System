"use client";

import { useEffect, useState } from "react";
import { Bell, Check, Download, Eye, FileText, Paperclip, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { fmtDateGB } from "@/lib/format";
import type { Employee } from "@/lib/employees-store";
import {
  requestDoc, employeeSubmitWithAttachment, markDocReceived, resetDoc, attachDocFile, removeDocAttachment,
  addCustomDoc, deleteDoc, type EmployeeDocument, type DocStatus,
} from "@/lib/employee-documents-store";
import { InlineIdPreview } from "./id-preview";

// ── Status config ─────────────────────────────────────────────────────────────
const STATUS_CFG: Record<DocStatus, { label: string; pill: string; dot: string }> = {
  pending:            { label: "Pending",           pill: "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400",        dot: "bg-slate-300"   },
  requested:          { label: "Requested",         pill: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",     dot: "bg-amber-400"   },
  employee_submitted: { label: "Awaiting review",   pill: "bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300",            dot: "bg-sky-400"     },
  received:           { label: "Received",          pill: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300", dot: "bg-emerald-500" },
};

/** HR documents checklist with its receive / add dialogs (moved from employee-profile.tsx unchanged). */
export function DocumentsSection({ emp, docs, employeeId, isAdmin, viewerName, refresh }: {
  emp: Employee;
  docs: EmployeeDocument[];
  employeeId: string;
  isAdmin: boolean;
  viewerName: string;
  refresh: () => void;
}) {
  const [addDocModal, setAddDocModal] = useState(false);
  const [newDoc, setNewDoc] = useState({ name: "", nameAr: "", required: false });
  const [confirmDelDoc, setConfirmDelDoc] = useState<string | null>(null);
  const [receiveModal, setReceiveModal] = useState<EmployeeDocument | null>(null);
  const [receiveForm, setReceiveForm] = useState({ expiresAt: "", notes: "" });
  const [attachingDocId, setAttachingDocId] = useState<string | null>(null);
  const [attachError, setAttachError] = useState<string | null>(null);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (receiveModal) { setReceiveModal(null); return; }
      if (addDocModal) { setAddDocModal(false); return; }
      if (confirmDelDoc) { setConfirmDelDoc(null); return; }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [receiveModal, addDocModal, confirmDelDoc]);

  const receivedCount = docs.filter(d => d.status === "received").length;
  const requiredTotal = docs.filter(d => d.required).length;
  const requiredReceived = docs.filter(d => d.required && d.status === "received").length;

  function handleAddDoc() {
    if (!newDoc.name.trim()) return;
    addCustomDoc({ employeeId, name: newDoc.name.trim(), nameAr: newDoc.nameAr.trim(), required: newDoc.required, status: "pending" });
    setNewDoc({ name: "", nameAr: "", required: false });
    setAddDocModal(false);
    refresh();
  }

  function handleMarkReceived() {
    if (!receiveModal) return;
    markDocReceived(employeeId, receiveModal.id, viewerName, {
      expiresAt: receiveForm.expiresAt || undefined,
      notes: receiveForm.notes || undefined,
    });
    setReceiveModal(null);
    setReceiveForm({ expiresAt: "", notes: "" });
    refresh();
  }

  function handleFileAttach(docId: string, file: File) {
    setAttachError(null);
    const MAX_MB = 5;
    if (file.size > MAX_MB * 1024 * 1024) {
      setAttachError(`File too large — max ${MAX_MB} MB.`);
      return;
    }
    setAttachingDocId(docId);
    const reader = new FileReader();
    reader.onload = () => {
      attachDocFile(employeeId, docId, {
        fileName: file.name,
        fileType: file.type,
        fileSizeBytes: file.size,
        dataUrl: reader.result as string,
        attachedAt: new Date().toISOString(),
        attachedBy: viewerName,
      });
      setAttachingDocId(null);
      refresh();
    };
    reader.onerror = () => { setAttachError("Failed to read file."); setAttachingDocId(null); };
    reader.readAsDataURL(file);
  }

  function openAttachment(dataUrl: string, fileType: string) {
    const parts = dataUrl.split(",");
    const bytes = atob(parts[1]);
    const buf = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) buf[i] = bytes.charCodeAt(i);
    const blob = new Blob([buf], { type: fileType });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank");
    // Revoke after a short delay so the new tab has time to load
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  function downloadAttachment(dataUrl: string, fileType: string, fileName: string) {
    const parts = dataUrl.split(",");
    const bytes = atob(parts[1]);
    const buf = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) buf[i] = bytes.charCodeAt(i);
    const blob = new Blob([buf], { type: fileType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5_000);
  }

  return (
    <>
      {/* ── Documents ── */}
      <div className="rounded-3xl border border-brand-100 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-brand-100 px-6 py-4 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-semibold text-slate-950 dark:text-white">HR Documents</h3>
            <p className="mt-0.5 text-xs text-slate-400">
              {receivedCount}/{docs.length} received · {requiredReceived}/{requiredTotal} required complete
            </p>
          </div>
          {isAdmin && (
            <div className="flex items-center gap-2">
              {docs.some(d => d.status === "pending") && (
                <Button
                  onClick={() => {
                    docs.filter(d => d.status === "pending").forEach(d => requestDoc(employeeId, d.id, viewerName));
                    refresh();
                  }}
                  variant="outline"
                  className="border-amber-200 text-amber-700 hover:bg-amber-50 text-xs dark:border-amber-800 dark:text-amber-300"
                  title="Request all pending documents from this employee at once"
                >
                  <Bell className="h-3.5 w-3.5 mr-1" /> Request all pending
                </Button>
              )}
              <Button onClick={() => setAddDocModal(true)} variant="outline" className="border-brand-100 text-xs">
                <Plus className="h-3.5 w-3.5 mr-1" /> Add document
              </Button>
            </div>
          )}
        </div>

        {/* Progress */}
        <div className="px-6 pt-4 pb-2 space-y-2">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div className="h-1.5 rounded-full bg-brand-700 transition-all"
              style={{ width: `${docs.length > 0 ? (receivedCount / docs.length) * 100 : 0}%` }} />
          </div>
          {attachError && (
            <p className="flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
              <X className="h-3.5 w-3.5" />{attachError}
              <button onClick={() => setAttachError(null)} className="ml-1 underline">Dismiss</button>
            </p>
          )}
        </div>

        <div className="divide-y divide-brand-100 dark:divide-slate-800">
          {docs.map(doc => {
            const cfg = STATUS_CFG[doc.status];
            return (
              <div key={doc.id} className={`flex items-start gap-4 px-6 py-4 ${doc.status === "requested" && !isAdmin ? "bg-amber-50/50 dark:bg-amber-950/10" : ""}`}>
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${cfg.dot}`} />

                {/* Doc info */}
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">{doc.name}</p>
                    {doc.required && <span className="rounded-full bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-500">Required</span>}
                    {doc.nameAr && <span className="text-xs text-slate-400">{doc.nameAr}</span>}
                  </div>
                  {/* Sub-line */}
                  {doc.status === "pending" && (
                    <p className="mt-0.5 text-[11px] text-slate-400">Not yet requested</p>
                  )}
                  {doc.status === "requested" && (
                    <p className="mt-0.5 text-[11px] text-amber-600 dark:text-amber-400">
                      Requested by {doc.requestedBy} · {fmtDateGB(doc.requestedAt, "")}
                    </p>
                  )}
                  {doc.status === "employee_submitted" && (
                    <p className="mt-0.5 text-[11px] text-sky-600 dark:text-sky-400">
                      Submitted by employee · {fmtDateGB(doc.submittedAt, "")} · awaiting admin review
                    </p>
                  )}
                  {doc.status === "received" && (
                    <p className="mt-0.5 text-[11px] text-emerald-600 dark:text-emerald-400">
                      Received by {doc.receivedBy} · {fmtDateGB(doc.receivedAt, "")}
                      {doc.expiresAt && ` · Expires ${fmtDateGB(doc.expiresAt + "T00:00", "")}`}
                    </p>
                  )}
                  {doc.notes && <p className="mt-0.5 text-[11px] text-slate-400 italic">{doc.notes}</p>}
                  {/* National ID — inline preview of both sides from the job application / attachment. */}
                  {doc.name === "National ID Copy" && (() => {
                    const frontSrc = emp.idFrontData ?? doc.attachment?.dataUrl;
                    const backSrc  = emp.idBackData;
                    if (!frontSrc && !backSrc) return null;
                    return (
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        {frontSrc && <InlineIdPreview label="Front" src={frontSrc} name={emp.name} />}
                        {backSrc  && <InlineIdPreview label="Back"  src={backSrc}  name={emp.name} />}
                      </div>
                    );
                  })()}
                  {/* Attachment chip */}
                  {doc.attachment && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {/* File name + size */}
                      <span className="flex items-center gap-1.5 rounded-lg border border-brand-100 bg-brand-25 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        <Paperclip className="h-3 w-3 shrink-0 text-slate-400" />
                        <span className="max-w-[180px] truncate">{doc.attachment.fileName}</span>
                        <span className="text-slate-400">({(doc.attachment.fileSizeBytes / 1024).toFixed(0)} KB)</span>
                      </span>
                      {/* View button */}
                      <button
                        onClick={() => openAttachment(doc.attachment!.dataUrl, doc.attachment!.fileType)}
                        className="flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700 hover:bg-sky-100 transition dark:border-sky-800 dark:bg-sky-950/30 dark:text-sky-300"
                        title="View file in new tab"
                      >
                        <Eye className="h-3 w-3" /> View
                      </button>
                      {/* Download button */}
                      <button
                        onClick={() => downloadAttachment(doc.attachment!.dataUrl, doc.attachment!.fileType, doc.attachment!.fileName)}
                        className="flex items-center gap-1 rounded-lg border border-brand-100 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 transition dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                        title="Download file"
                      >
                        <Download className="h-3 w-3" /> Download
                      </button>
                      {/* Remove */}
                      {isAdmin && (
                        <button onClick={() => { removeDocAttachment(employeeId, doc.id); refresh(); }}
                          className="rounded p-1 text-slate-300 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition" title="Remove attachment">
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex shrink-0 items-center gap-1.5">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${cfg.pill}`}>{cfg.label}</span>

                  {/* Admin actions */}
                  {isAdmin && (
                    <>
                      {(doc.status === "pending" || doc.status === "requested") && (
                        <button
                          onClick={() => requestDoc(employeeId, doc.id, viewerName)}
                          title="Request from employee"
                          className="flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300 transition"
                        >
                          <Bell className="h-3 w-3" /> Request
                        </button>
                      )}
                      {doc.status === "employee_submitted" && !doc.attachment && (
                        <button
                          onClick={() => { setReceiveModal(doc); setReceiveForm({ expiresAt: "", notes: "" }); }}
                          title="Mark as received"
                          className="flex items-center gap-1 rounded-xl border border-brand-100 bg-brand-25 px-2.5 py-1 text-[11px] font-semibold text-brand-700 hover:bg-brand-50 transition dark:border-slate-700 dark:bg-slate-800 dark:text-brand-300"
                        >
                          <Check className="h-3 w-3" /> Receive
                        </button>
                      )}
                      {/* Attach file button */}
                      <label
                        title="Attach file"
                        className={`flex cursor-pointer items-center gap-1 rounded-xl border border-brand-100 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 transition dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 ${attachingDocId === doc.id ? "opacity-50 pointer-events-none" : ""}`}
                      >
                        <Paperclip className="h-3 w-3" />
                        {attachingDocId === doc.id ? "Attaching…" : "Attach"}
                        <input type="file" className="sr-only"
                          onChange={e => { const f = e.target.files?.[0]; if (f) handleFileAttach(doc.id, f); e.target.value = ""; }} />
                      </label>
                      {doc.status === "received" && (
                        <button
                          onClick={() => resetDoc(employeeId, doc.id)}
                          title="Reset to pending"
                          className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-500 hover:bg-slate-100 transition dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                        >
                          <RotateCcw className="inline h-3 w-3 mr-0.5" />Reset
                        </button>
                      )}
                      {confirmDelDoc === doc.id ? (
                        <div className="flex items-center gap-1">
                          <button onClick={() => { deleteDoc(employeeId, doc.id); setConfirmDelDoc(null); refresh(); }} className="rounded px-2 py-0.5 text-[11px] bg-rose-500 text-white hover:bg-rose-600">Delete</button>
                          <button onClick={() => setConfirmDelDoc(null)} className="text-[11px] text-slate-400 hover:text-slate-600">Cancel</button>
                        </div>
                      ) : (
                        <button onClick={() => setConfirmDelDoc(doc.id)} className="rounded p-1.5 text-slate-300 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </>
                  )}

                  {/* Employee: attach+submit or submit without file when requested */}
                  {!isAdmin && doc.status === "requested" && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {/* Attach file & submit */}
                      <label className={`flex cursor-pointer items-center gap-1 rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100 transition dark:border-sky-800 dark:bg-sky-950/30 dark:text-sky-300 ${attachingDocId === doc.id ? "opacity-50 pointer-events-none" : ""}`}>
                        <Paperclip className="h-3 w-3" />
                        {attachingDocId === doc.id ? "Attaching…" : "Attach & Submit"}
                        <input type="file" className="sr-only"
                          onChange={e => {
                            const f = e.target.files?.[0];
                            if (!f) return;
                            if (f.size > 5 * 1024 * 1024) { setAttachError("File too large — max 5 MB."); return; }
                            setAttachingDocId(doc.id);
                            const reader = new FileReader();
                            reader.onload = () => {
                              employeeSubmitWithAttachment(employeeId, doc.id, {
                                fileName: f.name, fileType: f.type, fileSizeBytes: f.size,
                                dataUrl: reader.result as string,
                                attachedAt: new Date().toISOString(), attachedBy: viewerName,
                              });
                              setAttachingDocId(null); refresh();
                            };
                            reader.onerror = () => { setAttachError("Failed to read file."); setAttachingDocId(null); };
                            reader.readAsDataURL(f);
                            e.target.value = "";
                          }} />
                      </label>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {docs.length === 0 && (
            <div className="px-6 py-10 text-center">
              <FileText className="mx-auto mb-2 h-8 w-8 text-slate-200 dark:text-slate-700" />
              <p className="text-sm text-slate-400">No documents tracked yet.</p>
            </div>
          )}
        </div>
      </div>

      {/* ── Mark received modal ── */}
      {receiveModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setReceiveModal(null)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Mark as received</h3>
              <button onClick={() => setReceiveModal(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-4 w-4" /></button>
            </div>
            <p className="mb-4 text-sm text-slate-500">Confirming receipt of <b className="text-slate-800 dark:text-slate-200">{receiveModal.name}</b> for {emp.name}.</p>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500 uppercase tracking-wide">Expiry date (optional)</label>
                <input type="date" value={receiveForm.expiresAt}
                  onChange={e => setReceiveForm(p => ({ ...p, expiresAt: e.target.value }))}
                  className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500 uppercase tracking-wide">Notes (optional)</label>
                <input value={receiveForm.notes}
                  onChange={e => setReceiveForm(p => ({ ...p, notes: e.target.value }))}
                  placeholder="e.g. Original + copy on file"
                  className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setReceiveModal(null)}>Cancel</Button>
              <Button onClick={handleMarkReceived} className="bg-brand-700 text-white hover:bg-brand-800">
                <Check className="h-4 w-4 mr-1" /> Confirm received
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Add document modal ── */}
      {addDocModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setAddDocModal(false)}>
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl dark:bg-slate-900" onClick={e => e.stopPropagation()}>
            <div className="mb-5 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Add document</h3>
              <button onClick={() => setAddDocModal(false)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"><X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500 uppercase tracking-wide">Document name *</label>
                <input value={newDoc.name} onChange={e => setNewDoc(p => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Work Permit"
                  className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-500 uppercase tracking-wide">Arabic name</label>
                <input value={newDoc.nameAr} onChange={e => setNewDoc(p => ({ ...p, nameAr: e.target.value }))}
                  placeholder="اسم المستند بالعربية" dir="rtl"
                  className="w-full rounded-xl border border-brand-100 px-3 py-2 text-sm outline-none focus:border-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-white" />
              </div>
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input type="checkbox" checked={newDoc.required} onChange={e => setNewDoc(p => ({ ...p, required: e.target.checked }))} className="accent-brand-700" />
                <span className="text-sm text-slate-700 dark:text-slate-300">Mark as required</span>
              </label>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setAddDocModal(false)}>Cancel</Button>
              <Button onClick={handleAddDoc} disabled={!newDoc.name.trim()} className="bg-brand-700 text-white hover:bg-brand-800">Add</Button>
            </div>
          </div>
        </div>
      )}

    </>
  );
}
