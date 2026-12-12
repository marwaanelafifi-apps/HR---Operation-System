import { describe, expect, it } from "vitest";
import type { DocAttachment, EmployeeDocument } from "./employee-documents-store";
import {
  approveUpload, awaitingReview, canEmployeeUpload, rejectReasonError, rejectUpload, reviewOutcomes, uploadForReview,
} from "./document-review";
import { DOC_STATUS_LABEL, docProgress } from "./employee-profile";

const doc = (p: Partial<EmployeeDocument> = {}): EmployeeDocument => ({
  id: "d1", employeeId: "ahmed-khalil", name: "National ID Copy", nameAr: "", required: true, status: "requested", ...p,
});
const file: DocAttachment = { fileName: "id.pdf", fileType: "application/pdf", fileSizeBytes: 1000, dataUrl: "data:,", attachedAt: "2026-12-12T09:00:00.000Z", attachedBy: "Ahmed Khalil" };
const hr = { id: "youssef-tarek", name: "Youssef Tarek" };
const NOW = "2026-12-12T10:00:00.000Z";

describe("document review (Phase 7 A4)", () => {
  it("an employee upload waits for review instead of counting as received", () => {
    const r = uploadForReview(doc(), file);
    expect(r.ok && r.changes).toMatchObject({ status: "pending_review", attachment: file, submittedAt: file.attachedAt });
    expect(r.ok && r.changes.receivedAt).toBeUndefined();
  });
  it("uploads only while requested or after a rejection; a new upload clears the old reason", () => {
    expect(canEmployeeUpload(doc())).toBe(true);
    expect(canEmployeeUpload(doc({ status: "rejected" }))).toBe(true);
    expect(canEmployeeUpload(doc({ status: "pending" }))).toBe(false);
    expect(canEmployeeUpload(doc({ status: "received" }))).toBe(false);
    expect(uploadForReview(doc({ status: "pending_review" }), file)).toEqual({ ok: false, error: "This file is already waiting for HR's review." });
    const again = uploadForReview(doc({ status: "rejected", rejectedReason: "Blurred" }), file);
    expect(again.ok && "rejectedReason" in again.changes && again.changes.rejectedReason).toBeUndefined();
  });
  it("approve marks it received by the reviewer", () => {
    const r = approveUpload(doc({ status: "pending_review" }), hr, NOW);
    expect(r.ok && r.changes).toMatchObject({ status: "received", receivedAt: NOW, receivedBy: "Youssef Tarek", reviewedById: "youssef-tarek" });
    expect(approveUpload(doc({ status: "requested" }), hr, NOW).ok).toBe(false);
  });
  it("reject needs a reason the employee can act on", () => {
    expect(rejectReasonError("")).toMatch(/Say why/);
    expect(rejectReasonError("bad")).toMatch(/a little more/);
    expect(rejectReasonError("x".repeat(301))).toMatch(/under 300/);
    expect(rejectUpload(doc({ status: "pending_review" }), hr, "  ", NOW).ok).toBe(false);
    const r = rejectUpload(doc({ status: "pending_review" }), hr, "  The back of the ID is missing ", NOW);
    expect(r.ok && r.changes).toMatchObject({ status: "rejected", rejectedReason: "The back of the ID is missing", reviewedBy: "Youssef Tarek" });
    expect(rejectUpload(doc({ status: "received" }), hr, "Wrong file entirely", NOW).ok).toBe(false);
  });
  it("tells the employee about rejections and recent approvals only", () => {
    const now = new Date(NOW).getTime();
    const out = reviewOutcomes([
      doc({ id: "a", status: "rejected", reviewedAt: NOW }),
      doc({ id: "b", status: "received", reviewedAt: "2026-12-10T10:00:00.000Z" }),
      doc({ id: "c", status: "received", reviewedAt: "2026-11-01T10:00:00.000Z" }), // too old
      doc({ id: "d", status: "received", receivedAt: NOW }), // HR's own receipt: no review
    ], now);
    expect(out.rejected.map(d => d.id)).toEqual(["a"]);
    expect(out.approved.map(d => d.id)).toEqual(["b"]);
  });
  it("groups uploads waiting for review by employee, oldest first", () => {
    const m = awaitingReview([
      doc({ id: "a", status: "pending_review", submittedAt: "2026-12-12T09:00:00.000Z" }),
      doc({ id: "b", employeeId: "nour", status: "pending_review", submittedAt: "2026-12-11T09:00:00.000Z" }),
      doc({ id: "c", status: "requested" }),
    ]);
    expect([...m.keys()]).toEqual(["nour", "ahmed-khalil"]);
  });
  it("counts uploads to review and rejected documents back with the employee", () => {
    expect(DOC_STATUS_LABEL.pending_review).toBe("Pending review");
    expect(DOC_STATUS_LABEL.rejected).toBe("Rejected");
    const p = docProgress([doc({ status: "pending_review" }), doc({ id: "2", status: "rejected" }), doc({ id: "3", status: "received" })]);
    expect(p).toMatchObject({ toReview: 1, withEmployee: 1, received: 1 });
  });
});
