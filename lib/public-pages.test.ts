import { describe, expect, it } from "vitest";
import {
  APPLY_STEPS, EMPTY_APPLY_FORM, birthDateISO, birthYears, EMPTY_WORK, applicationReference, experienceValue, fileSizeError,
  firstInvalidStep, fmtFileSize, monthValue, OPTIONAL_APPLY_FIELDS, orderedErrors, workDatesInOrder, workYears, validateApplyStep, type ApplyDraft,
} from "./apply-form";
import { CANDIDATE_STATUS, findApplication, stepStates } from "./application-status";
import { passwordChecklist } from "./password-policy";
import { welcomeLinkState } from "./welcome-link";
import { accuracyText, canViewTracking, trackingView } from "./tracking-view";
import { answeredCount, listQuestions, unansweredNumbers } from "./exam-view";
import type { JobApplication } from "./job-applications-store";

const complete: ApplyDraft = {
  form: {
    ...EMPTY_APPLY_FORM, fullName: "Mona Adel", email: "mona@example.com", phone: "01012345678", birthDate: "1998-02-01",
    gender: "Female", maritalStatus: "Single", address: "Giza", jobTitle: "Accountant", yearsOfExperience: "2",
    qualification: "Bachelor", university: "Cairo University", gpa: "3.2", certificates: "None", howDidYouHear: "LinkedIn",
  },
  hobbies: ["Reading"],
  work: [{ companyName: "Acme", jobTitle: "Junior accountant", from: "2023-01", to: "2025-01", responsibilities: "Ledgers" }],
  photo: true, idFront: true, idBack: true, cv: true,
};

describe("apply form steps", () => {
  it("a complete draft passes every step", () => {
    for (const s of APPLY_STEPS) expect(validateApplyStep(s.key, complete)).toEqual({});
    expect(firstInvalidStep(complete)).toBeNull();
  });

  it("checks only the fields of its own step", () => {
    const d = { ...complete, photo: false, cv: false };
    expect(Object.keys(validateApplyStep("personal", d))).toEqual(["photo"]);
    expect(Object.keys(validateApplyStep("documents", d))).toEqual(["cv"]);
    expect(validateApplyStep("education", d)).toEqual({});
    expect(firstInvalidStep(d)).toBe("personal");
  });

  it("grade / GPA and hobbies are optional (Phase 8 A2)", () => {
    const d = { ...complete, form: { ...complete.form, gpa: "" }, hobbies: [] };
    expect(validateApplyStep("education", d)).toEqual({});
    expect(firstInvalidStep(d)).toBeNull();
    expect(OPTIONAL_APPLY_FIELDS).toEqual(["gpa", "hobbies"]);
    const noUni = { ...d, form: { ...d.form, university: "" } };
    expect(Object.keys(validateApplyStep("education", noUni))).toEqual(["university"]);
  });

  it("military status is asked of men only", () => {
    expect(validateApplyStep("personal", complete).militaryStatus).toBeUndefined();
    const man = { ...complete, form: { ...complete.form, gender: "Male" as const } };
    expect(validateApplyStep("personal", man).militaryStatus).toMatch(/military/);
  });

  it("fresh graduates may skip work experience (the old form forced it)", () => {
    const fresh = { ...complete, form: { ...complete.form, yearsOfExperience: "0" }, work: [{ ...EMPTY_WORK }] };
    expect(validateApplyStep("experience", fresh)).toEqual({});
    const experienced = { ...fresh, form: { ...fresh.form, yearsOfExperience: "3" } };
    expect(validateApplyStep("experience", experienced).work).toMatch(/at least one job/);
  });

  it("a started job must be complete, also for fresh graduates", () => {
    const half = { ...complete, form: { ...complete.form, yearsOfExperience: "0" }, work: [{ ...EMPTY_WORK, companyName: "Acme" }] };
    expect(validateApplyStep("experience", half).work).toMatch(/every field/);
  });

  it("job months come from Month + Year pickers and must be in order (Phase 8 A5)", () => {
    expect(monthValue("3", "2024")).toBe("2024-03");
    expect(monthValue("", "2024")).toBe("");
    expect(monthValue("13", "2024")).toBe("");
    expect(workYears(new Date(2026, 11, 14))[0]).toBe(2026);
    expect(workYears(new Date(2026, 11, 14))).toHaveLength(51);
    expect(workDatesInOrder({ from: "2024-03", to: "2023-12" })).toBe(false);
    expect(workDatesInOrder({ from: "2024-03", to: "Present" })).toBe(true);
    const backwards = { ...complete, work: [{ ...complete.work[0], from: "2025-02", to: "2024-01" }] };
    expect(validateApplyStep("experience", backwards).work).toMatch(/end month/);
  });

  it("explains email and phone problems", () => {
    const d = { ...complete, form: { ...complete.form, email: "mona@", phone: "0101" } };
    const e = validateApplyStep("personal", d);
    expect(e.email).toMatch(/name@example.com/);
    expect(e.phone).toMatch(/8 digits/);
    expect(orderedErrors("personal", e).map(([k]) => k)).toEqual(["email", "phone"]);
  });

  it("gender is chosen on purpose (no Male default)", () => {
    expect(EMPTY_APPLY_FORM.gender).toBe("");
    const d = { ...complete, form: { ...complete.form, gender: "" as const } };
    expect(validateApplyStep("personal", d).gender).toMatch(/gender/);
    expect(validateApplyStep("personal", d).militaryStatus).toBeUndefined();
  });

  it("birth date from day / month / year", () => {
    expect(birthDateISO("5", "3", "1998")).toBe("1998-03-05");
    expect(birthDateISO("31", "2", "1998")).toBe("");
    expect(birthDateISO("", "2", "1998")).toBe("");
    expect(birthYears(new Date(2026, 11, 12))[0]).toBe(2010);
  });

  it("experience values, file sizes and the reference number", () => {
    expect(experienceValue({ yearsOfExperience: "0" })).toBe("Fresh");
    expect(experienceValue({ yearsOfExperience: "6" })).toBe(6);
    expect(fmtFileSize(2 * 1024 * 1024)).toBe("2 MB");
    expect(fmtFileSize(1536 * 1024)).toBe("1.5 MB");
    expect(fileSizeError(1024, 2048, "The photo")).toBeNull();
    expect(fileSizeError(3 * 1024 * 1024, 2 * 1024 * 1024, "The photo")).toBe("The photo is 3 MB. The limit is 2 MB.");
    expect(applicationReference("japp_fx_omar01RA7Q2K1M")).toBe("RA7Q2K1M");
  });
});

describe("application status (candidate view)", () => {
  const app = { id: "japp_abcdEFGH1234", fullName: "Mona Adel", jobTitle: "Accountant", email: "Mona@Example.com", status: "Interview Done", submittedAt: "2026-12-01T10:00:00", managerNotes: "secret" } as unknown as JobApplication;

  it("finds by reference, id or email and exposes no internal fields", () => {
    expect(findApplication([app], " efgh1234 ")?.reference).toBe("EFGH1234");
    expect(findApplication([app], "japp_abcdEFGH1234")?.name).toBe("Mona Adel");
    expect(findApplication([app], "mona@example.com")).not.toBeNull();
    expect(findApplication([app], "nobody@example.com")).toBeNull();
    expect(findApplication([app], "  ")).toBeNull();
    expect(Object.keys(findApplication([app], "EFGH1234")!)).toEqual(["name", "jobTitle", "reference", "submittedAt", "status"]);
  });

  it("every status has candidate wording and a step", () => {
    for (const [, v] of Object.entries(CANDIDATE_STATUS)) {
      expect(v.step).toBeGreaterThanOrEqual(1);
      expect(v.desc).not.toMatch(/note|score|interviewer/i);
    }
    expect(stepStates("Under Review")).toEqual(["done", "current", "upcoming", "upcoming", "upcoming"]);
    expect(stepStates("Rejected")).toEqual(["done", "done", "done", "done", "done"]);
  });
});

describe("password checklist", () => {
  it("lists every rule, met or not", () => {
    expect(passwordChecklist("").every(r => !r.met)).toBe(true);
    const c = passwordChecklist("abcdefgh");
    expect(c.find(r => r.key === "length")?.met).toBe(true);
    expect(c.find(r => r.key === "uppercase")?.met).toBe(false);
    expect(passwordChecklist("Strong-Pass9").every(r => r.met)).toBe(true);
    expect(passwordChecklist("Sunrise7x").find(r => r.key === "common")?.met).toBe(true);
    expect(passwordChecklist("password1").find(r => r.key === "common")?.met).toBe(false);
    // Phase 8 A5: one character ticks "No spaces" but not "Not common".
    const one = passwordChecklist("a");
    expect(one.find(r => r.key === "whitespace")?.met).toBe(true);
    expect(one.find(r => r.key === "common")?.met).toBe(false);
    expect(passwordChecklist("a b").find(r => r.key === "whitespace")?.met).toBe(false);
  });
});

describe("welcome link state", () => {
  const now = new Date("2026-12-12T10:00:00").getTime();
  it("invalid, used, expired, ok", () => {
    expect(welcomeLinkState(null, now)).toBe("invalid");
    expect(welcomeLinkState({ welcomeTokenCreatedAt: "2026-12-11T10:00:00", welcomeTokenUsedAt: "2026-12-11T11:00:00" }, now)).toBe("used");
    expect(welcomeLinkState({ welcomeTokenCreatedAt: "2026-12-01T10:00:00" }, now)).toBe("expired");
    expect(welcomeLinkState({ welcomeTokenCreatedAt: "2026-12-11T10:00:00" }, now)).toBe("ok");
  });
});

describe("tracking view", () => {
  const now = new Date("2026-12-12T10:00:00").getTime();
  const ago = (s: number) => new Date(now - s * 1000).toISOString();
  it("live only for a reading up to 90 s old; never claims presence", () => {
    expect(trackingView({ found: true, started: true, closed: false, updatedAt: ago(20), now }).state).toBe("live");
    const stale = trackingView({ found: true, started: true, closed: false, updatedAt: ago(720), now });
    expect(stale.state).toBe("stale");
    expect(stale.detail).toMatch(/12m/);
    expect(trackingView({ found: true, started: true, closed: false, now }).state).toBe("unavailable");
    expect(trackingView({ found: true, started: false, closed: false, now }).state).toBe("not_started");
    expect(trackingView({ found: true, started: true, closed: true, updatedAt: ago(20), now }).state).toBe("ended");
    expect(trackingView({ found: false, started: false, closed: false, now }).state).toBe("not_found");
    for (const v of [stale, trackingView({ found: true, started: true, closed: false, updatedAt: ago(5), now })]) {
      expect(`${v.label} ${v.detail}`).not.toMatch(/at the meeting|arrived|is at/i);
    }
  });
});

describe("tracking access and accuracy", () => {
  const visit = { employeeId: "ahmed-khalil", employeeName: "Ahmed Khalil" };
  it("managers, approvers and the agent only; never signed out", () => {
    expect(canViewTracking({ employeeId: "k", employeeName: "Karim", role: "CEO / Owner" }, visit)).toBe(true);
    expect(canViewTracking({ employeeId: "o", employeeName: "Omar", role: "Sales Manager" }, visit)).toBe(true);
    expect(canViewTracking({ employeeId: "ahmed-khalil", employeeName: "Ahmed Khalil", role: "Broker" }, visit)).toBe(true);
    expect(canViewTracking({ employeeId: "nour-adel", employeeName: "Nour Adel", role: "Broker" }, visit)).toBe(false);
    expect(canViewTracking({ employeeId: "layla", employeeName: "Layla", role: "Finance" }, visit)).toBe(false);
    expect(canViewTracking({ employeeId: "", employeeName: "", role: "" }, visit)).toBe(false);
  });
  it("accuracy in words", () => {
    expect(accuracyText(18)).toBe("within about 20 m");
    expect(accuracyText(2)).toBe("within about 5 m");
    expect(accuracyText(260)).toBe("within about 250 m");
    expect(accuracyText(undefined)).toBe("accuracy unknown");
  });
});

describe("exam progress", () => {
  it("counts and names unanswered questions", () => {
    expect(answeredCount(["a", " ", "", "b"])).toBe(2);
    expect(unansweredNumbers(["a", " ", ""], 4)).toEqual([2, 3, 4]);
    expect(listQuestions([3])).toBe("Question 3");
    expect(listQuestions([1, 2, 4])).toBe("Questions 1, 2 and 4");
  });
});
