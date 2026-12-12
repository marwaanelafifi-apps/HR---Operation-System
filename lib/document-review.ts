// Employee document uploads and HR review (Phase 7 A4, approved). Pure: no storage, no React.
// An upload by the employee goes to "Pending review"; someone with hr_manage approves it
// (→ Received) or rejects it with a reason (→ Rejected, the employee uploads again).
// The store applies these (lib/employee-documents-store.ts); tested in document-review.test.ts.

import type { DocAttachment, EmployeeDocument } from "./employee-documents-store";

export type Reviewer = { id: string; name: string };
export type DocChange = { ok: true; changes: Partial<EmployeeDocument> } | { ok: false; error: string };

export const REJECT_REASON_MIN = 5;
export const REJECT_REASON_MAX = 300;

/** The employee can upload while HR is asking for the document, or after a rejection. */
export function canEmployeeUpload(d: EmployeeDocument): boolean {
  return d.status === "requested" || d.status === "rejected";
}

/** Employee upload: the file waits for HR. A new upload clears the last rejection. */
export function uploadForReview(d: EmployeeDocument, attachment: DocAttachment): DocChange {
  if (!canEmployeeUpload(d)) {
    return { ok: false, error: d.status === "pending_review" ? "This file is already waiting for HR's review." : "HR has not asked you for this document." };
  }
  return {
    ok: true,
    changes: {
      status: "pending_review", attachment, submittedAt: attachment.attachedAt,
      rejectedReason: undefined, reviewedAt: undefined, reviewedBy: undefined, reviewedById: undefined,
    },
  };
}

/** HR approves a file waiting for review: the document is received. */
export function approveUpload(d: EmployeeDocument, by: Reviewer, now: string): DocChange {
  if (d.status !== "pending_review") return { ok: false, error: "Only a file waiting for review can be approved." };
  return {
    ok: true,
    changes: { status: "received", receivedAt: now, receivedBy: by.name, reviewedAt: now, reviewedBy: by.name, reviewedById: by.id, rejectedReason: undefined },
  };
}

/** Problem with a rejection reason, or null. The employee reads it, so it must say what to fix. */
export function rejectReasonError(reason: string): string | null {
  const t = reason.trim();
  if (!t) return "Say why, so the employee knows what to upload instead.";
  if (t.length < REJECT_REASON_MIN) return "Say a little more, e.g. \"The back of the ID is missing\".";
  if (t.length > REJECT_REASON_MAX) return `Keep the reason under ${REJECT_REASON_MAX} characters.`;
  return null;
}

/** HR rejects a file waiting for review, with a reason the employee sees. The file stays until replaced. */
export function rejectUpload(d: EmployeeDocument, by: Reviewer, reason: string, now: string): DocChange {
  if (d.status !== "pending_review") return { ok: false, error: "Only a file waiting for review can be rejected." };
  const err = rejectReasonError(reason);
  if (err) return { ok: false, error: err };
  return { ok: true, changes: { status: "rejected", rejectedReason: reason.trim(), reviewedAt: now, reviewedBy: by.name, reviewedById: by.id } };
}

/** Review decisions the employee is told about: rejections (until they upload again) and approvals of their uploads in the last 14 days. */
export function reviewOutcomes(docs: EmployeeDocument[], now: number = Date.now()): { rejected: EmployeeDocument[]; approved: EmployeeDocument[] } {
  const since = now - 14 * 24 * 60 * 60 * 1000;
  return {
    rejected: docs.filter(d => d.status === "rejected"),
    approved: docs.filter(d => d.status === "received" && d.reviewedAt && new Date(d.reviewedAt).getTime() >= since),
  };
}

/** Files waiting for HR's review, grouped by employee id (oldest upload first). */
export function awaitingReview(docs: EmployeeDocument[]): Map<string, EmployeeDocument[]> {
  const out = new Map<string, EmployeeDocument[]>();
  for (const d of [...docs].filter(x => x.status === "pending_review").sort((a, b) => (a.submittedAt ?? "").localeCompare(b.submittedAt ?? ""))) {
    out.set(d.employeeId, [...(out.get(d.employeeId) ?? []), d]);
  }
  return out;
}
