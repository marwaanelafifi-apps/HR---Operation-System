import { describe, expect, it } from "vitest";
import { APPLY_DRAFT_DAYS, applyDraftKey, draftExpiresAt, draftIsEmpty, parseApplyDraft } from "./apply-draft";
import { EMPTY_APPLY_FORM } from "./apply-form";

const now = new Date("2026-12-14T12:00:00Z");
const saved = (daysAgo: number, extra: Record<string, unknown> = {}) => JSON.stringify({
  savedAt: new Date(now.getTime() - daysAgo * 86_400_000).toISOString(),
  step: 2,
  form: { ...EMPTY_APPLY_FORM, fullName: "منى عادل", email: "mona@example.com" },
  work: [{ companyName: "Acme", jobTitle: "", from: "2023-01", to: "Present", responsibilities: "" }],
  hobbies: ["Reading"],
  ...extra,
});

describe("application drafts (Phase 8 A4)", () => {
  it("keeps a draft for 7 days after the last change", () => {
    expect(APPLY_DRAFT_DAYS).toBe(7);
    const d = parseApplyDraft(saved(6.9), now);
    expect(d?.form.fullName).toBe("منى عادل");
    expect(d?.step).toBe(2);
    expect(d?.work[0].to).toBe("Present");
    expect(parseApplyDraft(saved(7.1), now)).toBeNull();
    expect(draftExpiresAt("2026-12-14T12:00:00.000Z").toISOString()).toBe("2026-12-21T12:00:00.000Z");
  });

  it("drops unreadable or odd data instead of crashing", () => {
    expect(parseApplyDraft(null, now)).toBeNull();
    expect(parseApplyDraft("{not json", now)).toBeNull();
    expect(parseApplyDraft(JSON.stringify({ step: 1 }), now)).toBeNull();
    const odd = parseApplyDraft(saved(1, { step: -3, form: { gender: "X", fullName: 5 }, work: "no", hobbies: ["a", 3] }), now);
    expect(odd?.step).toBe(0);
    expect(odd?.form.gender).toBe("");
    expect(odd?.form.fullName).toBe("");
    expect(odd?.work).toEqual([]);
    expect(odd?.hobbies).toEqual(["a"]);
  });

  it("never stores uploads: only typed fields are read back", () => {
    const d = parseApplyDraft(saved(1, { photoData: "data:image/png;base64,AAA", cvData: "x" }), now) as unknown as Record<string, unknown>;
    expect(d.photoData).toBeUndefined();
    expect(d.cvData).toBeUndefined();
  });

  it("an untouched form (job title from the link only) is not worth saving", () => {
    const blank = { form: { ...EMPTY_APPLY_FORM, jobTitle: "Accountant" }, work: [{ companyName: "", jobTitle: "", from: "", to: "", responsibilities: "" }], hobbies: [] };
    expect(draftIsEmpty(blank, "Accountant")).toBe(true);
    expect(draftIsEmpty({ ...blank, form: { ...blank.form, fullName: "Mona" } }, "Accountant")).toBe(false);
    expect(draftIsEmpty({ ...blank, hobbies: ["Chess"] }, "Accountant")).toBe(false);
  });

  it("one draft per link", () => {
    expect(applyDraftKey("tok-1")).toBe("opshub_apply_draft:tok-1");
  });
});
