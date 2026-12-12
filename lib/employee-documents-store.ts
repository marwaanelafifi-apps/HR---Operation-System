// Employee required documents — stored in localStorage per employee.

import { logAuditEvent } from "./audit-log";
import { approveUpload, rejectUpload, uploadForReview, type DocChange, type Reviewer } from "./document-review";
import { uid } from "./ids";
import { repairStoreIds } from "./store-id-migration";

/**
 * pending = not yet actioned · requested = admin asked employee to submit · employee_submitted = employee confirmed (legacy, text only)
 * · pending_review = employee uploaded a file, HR has not decided (Phase 7 A4) · rejected = HR rejected the upload with a reason
 * · received = admin marked as received (or approved the upload)
 */
export type DocStatus = "pending" | "requested" | "employee_submitted" | "pending_review" | "rejected" | "received";

export interface DocAttachment {
  fileName: string;
  fileType: string;
  fileSizeBytes: number;
  dataUrl: string;        // base64 data URL — stored in localStorage (prototype only)
  attachedAt: string;
  attachedBy: string;
}

export interface EmployeeDocument {
  id: string;
  employeeId: string;
  name: string;
  nameAr: string;
  required: boolean;
  status: DocStatus;
  requestedAt?: string;
  requestedBy?: string;
  submittedAt?: string;   // set when employee submits
  receivedAt?: string;    // set when admin marks received / attaches
  receivedBy?: string;
  expiresAt?: string;
  notes?: string;
  attachment?: DocAttachment;
  /** Phase 7 A4: who decided on the employee's upload, and when. */
  reviewedAt?: string;
  reviewedBy?: string;
  reviewedById?: string;
  /** Shown to the employee while the document is rejected. */
  rejectedReason?: string;
}

export const DEFAULT_DOCS: Omit<EmployeeDocument, "id" | "employeeId" | "status">[] = [
  { name: "National ID Copy",             nameAr: "نسخة البطاقة الشخصية",          required: true  },
  { name: "Personal Photo",              nameAr: "صورة شخصية",                    required: true  },
  { name: "CV / Resume",                 nameAr: "السيرة الذاتية",                required: true  },
  { name: "Educational Certificates",    nameAr: "المؤهلات الدراسية",            required: true  },
  { name: "Military Status Certificate", nameAr: "شهادة الموقف من التجنيد",       required: false },
  { name: "Employment Contract",         nameAr: "عقد العمل",                     required: false },
  { name: "Social Insurance Form 1",     nameAr: "استمارة 1 تأمينات اجتماعية",    required: false },
];

const KEY = "opshub_employee_docs_v1";
const CHANGED = "opshub-employee-docs-changed";

const MIGRATION_KEY = "opshub_employee_docs_national_id_collapse_v1";

/** One-time: collapse any split "National ID — Front/Back" rows back into a single "National ID Copy" row. */
function collapseSplitNationalIdRows(all: EmployeeDocument[]): EmployeeDocument[] {
  try { if (window.localStorage.getItem(MIGRATION_KEY)) return all; } catch { return all; }
  const front = new Map<string, EmployeeDocument>();
  const back  = new Map<string, EmployeeDocument>();
  for (const d of all) {
    if (d.name === "National ID — Front") front.set(d.employeeId, d);
    else if (d.name === "National ID — Back") back.set(d.employeeId, d);
  }
  const touched = new Set<string>([...front.keys(), ...back.keys()]);
  if (touched.size === 0) {
    try { window.localStorage.setItem(MIGRATION_KEY, "1"); } catch { /* unavailable */ }
    return all;
  }
  const kept = all.filter(d => d.name !== "National ID — Front" && d.name !== "National ID — Back");
  for (const employeeId of touched) {
    const f = front.get(employeeId);
    const base = f ?? back.get(employeeId)!;
    kept.push({
      ...base,
      id: f?.id ?? `${base.id}-collapsed`,
      name: "National ID Copy",
      nameAr: "نسخة البطاقة الشخصية",
      required: true,
    });
  }
  try { window.localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* unavailable */ }
  try { window.localStorage.setItem(MIGRATION_KEY, "1"); } catch { /* unavailable */ }
  return kept;
}

function load(): EmployeeDocument[] {
  repairStoreIds();
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as EmployeeDocument[]) : [];
    return collapseSplitNationalIdRows(parsed);
  } catch { return []; }
}

function save(docs: EmployeeDocument[]) {
  try { window.localStorage.setItem(KEY, JSON.stringify(docs)); } catch { /* unavailable */ }
  window.dispatchEvent(new Event(CHANGED));
}

/** Returns documents for one employee, seeding defaults if none exist yet. */
export function loadEmployeeDocs(employeeId: string): EmployeeDocument[] {
  const all = load();
  const existing = all.filter(d => d.employeeId === employeeId);
  if (existing.length > 0) return existing;
  const seeded: EmployeeDocument[] = DEFAULT_DOCS.map((d, i) => ({
    ...d,
    id: `doc-${employeeId}-${i}`,
    employeeId,
    status: "pending",
  }));
  save([...all, ...seeded]);
  return seeded;
}

function patch(employeeId: string, docId: string, changes: Partial<EmployeeDocument>) {
  save(load().map(d => d.id === docId && d.employeeId === employeeId ? { ...d, ...changes } : d));
}

/** Admin requests the document from the employee. */
export function requestDoc(employeeId: string, docId: string, requestedBy: string) {
  patch(employeeId, docId, { status: "requested", requestedAt: new Date().toISOString(), requestedBy });
}

/** Employee confirms they have submitted the document (text-only acknowledgement). */
export function employeeSubmitDoc(employeeId: string, docId: string) {
  patch(employeeId, docId, { status: "employee_submitted", submittedAt: new Date().toISOString() });
}

/** Every employee's documents (no seeding), for HR's review count. */
export function loadAllEmployeeDocs(): EmployeeDocument[] {
  return load();
}

function applyChange(employeeId: string, docId: string, change: (d: EmployeeDocument) => DocChange): DocChange {
  const doc = load().find(d => d.id === docId && d.employeeId === employeeId);
  if (!doc) return { ok: false, error: "This document is no longer on the checklist." };
  const res = change(doc);
  if (res.ok) patch(employeeId, docId, res.changes);
  return res;
}

/** Employee uploads a file: it waits for HR's review (Phase 7 A4; it used to count as received at once). */
export function employeeUploadForReview(employeeId: string, docId: string, attachment: DocAttachment): DocChange {
  return applyChange(employeeId, docId, d => uploadForReview(d, attachment));
}

/** hr_manage: approve the employee's upload (→ Received). Audit-logged. */
export function approveDocument(employee: { id: string; name: string }, docId: string, by: Reviewer): DocChange {
  const res = applyChange(employee.id, docId, d => approveUpload(d, by, new Date().toISOString()));
  if (res.ok) {
    const name = load().find(d => d.id === docId)?.name ?? "Document";
    logAuditEvent({ category: "documents", action: "document_approved", actorId: by.id, actorName: by.name, subjectId: employee.id, subjectName: employee.name, description: `${name} approved` });
  }
  return res;
}

/** hr_manage: reject the employee's upload with a reason they see. Audit-logged. */
export function rejectDocument(employee: { id: string; name: string }, docId: string, by: Reviewer, reason: string): DocChange {
  const res = applyChange(employee.id, docId, d => rejectUpload(d, by, reason, new Date().toISOString()));
  if (res.ok) {
    const name = load().find(d => d.id === docId)?.name ?? "Document";
    logAuditEvent({ category: "documents", action: "document_rejected", actorId: by.id, actorName: by.name, subjectId: employee.id, subjectName: employee.name, description: `${name} rejected`, details: reason.trim() });
  }
  return res;
}

/** Admin marks document as received (physically attached/filed). */
export function markDocReceived(employeeId: string, docId: string, receivedBy: string, opts?: { expiresAt?: string; notes?: string }) {
  patch(employeeId, docId, { status: "received", receivedAt: new Date().toISOString(), receivedBy, ...opts });
}

/** Admin resets a document back to pending — clears all timestamps and the attachment. */
export function resetDoc(employeeId: string, docId: string) {
  patch(employeeId, docId, {
    status: "pending",
    requestedAt: undefined, requestedBy: undefined,
    submittedAt: undefined,
    receivedAt: undefined, receivedBy: undefined,
    attachment: undefined,
    expiresAt: undefined, notes: undefined,
    reviewedAt: undefined, reviewedBy: undefined, reviewedById: undefined, rejectedReason: undefined,
  });
}

/** Attach a file to a document and auto-mark it as received. */
export function attachDocFile(
  employeeId: string,
  docId: string,
  attachment: DocAttachment,
  opts?: { expiresAt?: string; notes?: string },
) {
  patch(employeeId, docId, {
    status: "received",
    attachment,
    receivedAt: attachment.attachedAt,
    receivedBy: attachment.attachedBy,
    ...opts,
  });
}

/** Remove the attached file from a document (keeps status). */
export function removeDocAttachment(employeeId: string, docId: string) {
  patch(employeeId, docId, { attachment: undefined });
}

/** Seed the default doc list for an employee and auto-attach any files already captured on their job application. */
export function prefillDocsFromApplication(
  employeeId: string,
  attachedBy: string,
  sources: { idFrontData?: string; idBackData?: string; photoData?: string; cvData?: string; cvFileName?: string },
) {
  const docs = loadEmployeeDocs(employeeId);
  const now = new Date().toISOString();
  const attach = (docName: string, dataUrl: string | undefined, fileName: string, fileType: string) => {
    if (!dataUrl) return;
    const doc = docs.find(d => d.name === docName);
    if (!doc) return;
    const sizePart = dataUrl.split(",")[1] ?? "";
    attachDocFile(employeeId, doc.id, {
      fileName,
      fileType,
      fileSizeBytes: Math.floor(sizePart.length * 0.75),
      dataUrl,
      attachedAt: now,
      attachedBy,
    });
  };
  // The National ID row stores the Front image as the row's single attachment;
  // the Back image is shown inline on the profile from the Employee record (idBackData).
  attach("National ID Copy",    sources.idFrontData, "national-id-front.jpg", "image/jpeg");
  attach("Personal Photo",      sources.photoData,   "personal-photo.jpg",    "image/jpeg");
  attach("CV / Resume",         sources.cvData,      sources.cvFileName ?? "cv.pdf", "application/pdf");
}

export function addCustomDoc(doc: Omit<EmployeeDocument, "id">): EmployeeDocument {
  const all = load();
  const newDoc: EmployeeDocument = { ...doc, id: uid("doc-custom") };
  save([...all, newDoc]);
  return newDoc;
}

export function deleteDoc(employeeId: string, docId: string) {
  save(load().filter(d => !(d.id === docId && d.employeeId === employeeId)));
}

export function onEmployeeDocsChanged(cb: () => void) {
  window.addEventListener(CHANGED, cb);
  return () => window.removeEventListener(CHANGED, cb);
}
