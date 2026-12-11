import { describe, expect, it } from "vitest";
import type { ApplicationLink, Exam, Interview, JobApplication } from "./job-applications-store";
import {
  EMPTY_APPLICATION_FILTERS, RECRUITMENT_STATUSES, availableActions, canAddNextRound, dataUrlSize, examState,
  experienceLabel, expiryFromDate, filterApplications, fmtBirthDate, fmtMonth, groupByStatus, hasActiveFilters,
  hasPendingInterview, interviewState, isFutureSlot, isInterviewOverdue, nextSteps, openItemsBeforeAccept, linkState, nextRoundNumber, STATUS_HUE, localDayOf, maxSubmissionsFrom, positionsOf, screeningDecisionFor, statusCounts,
  submissionsFor, yearsLabel, dueChip, sortApplications, toggleApplicationSort, navigationOrder, adjacentIn, DEFAULT_APPLICATION_SORT,
} from "./recruitment";
import {
  acceptText, cancelText, contactEmailHref, examInviteText, interviewInviteText, nextRoundInviteText, rejectText,
  rescheduleText, waMeUrl, waSendUrl,
} from "./recruitment-messages";

function app(over: Partial<JobApplication> = {}): JobApplication {
  return {
    id: "a1", linkToken: "L1", fullName: "Omar Fathy Abdelrahman", email: "omar@example.com", phone: "01012345678",
    birthDate: "1996-04-12", gender: "Male", maritalStatus: "Single", address: "", jobTitle: "Property Consultant",
    yearsOfExperience: 3, isFreelance: false, qualification: "Bachelor", certificates: "", hobbies: "",
    workExperience: [], howDidYouHear: "LinkedIn", status: "New", interviews: [], exams: [], managerNotes: "",
    finalFeedback: "", approvalRequired: false, submittedAt: "2026-12-08T10:00:00", updatedAt: "2026-12-08T10:00:00",
    ...over,
  };
}
const iv = (over: Partial<Interview> = {}): Interview => ({ id: "i", date: "2026-12-12", time: "10:00", interviewerId: "x", interviewerName: "X", round: 1, feedback: "", result: "Pending", ...over });
const exam = (over: Partial<Exam> = {}): Exam => ({ id: "e", token: "exam_t", title: "Sales test", instructions: "", questions: [], scheduledAt: "2026-12-14T11:30:00", notes: "", ...over });

describe("screening and labels", () => {
  it("maps stars to the shortlist decision", () => {
    expect([1, 2, 3, 4, 5].map(screeningDecisionFor)).toEqual(["reject", "hold", "hold", "pass", "pass"]);
  });
  it("labels experience", () => {
    expect(yearsLabel("Fresh")).toBe("Fresh");
    expect(yearsLabel(1)).toBe("1 yr");
    expect(yearsLabel(6)).toBe("6 yrs");
    expect(experienceLabel("Fresh")).toBe("Fresh graduate");
    expect(yearsLabel(0)).toBe("Fresh");
    expect(experienceLabel(0)).toBe("Fresh graduate");
  });
  it("formats months, birth dates and file sizes", () => {
    expect(fmtMonth("2021-03")).toMatch(/Mar.*2021/);
    expect(fmtMonth("Present")).toBe("Present");
    expect(fmtBirthDate("1996-04-12", new Date(2026, 11, 10))).toMatch(/\(30 yrs\)$/);
    expect(fmtBirthDate("1996-12-20", new Date(2026, 11, 10))).toMatch(/\(29 yrs\)$/);
    expect(dataUrlSize("data:x;base64," + "A".repeat(4000))).toBe("3 KB");
  });
});

describe("filterApplications", () => {
  const apps = [
    app({ id: "1", fullName: "Mona Adel", status: "New", jobTitle: "Marketing", linkToken: "L2", submittedAt: "2026-12-10T09:00:00", phone: "0123 456 7890" }),
    app({ id: "2", fullName: "Omar Fathy", status: "Accepted", screeningScore: 5, screeningDecision: "pass", submittedAt: "2026-12-01T09:00:00" }),
    app({ id: "3", fullName: "Youssef Hany", status: "Under Review", screeningScore: 3, screeningDecision: "hold", submittedAt: "2026-12-05T23:30:00" }),
  ];
  it("sorts newest first and matches all by default", () => {
    expect(filterApplications(apps, EMPTY_APPLICATION_FILTERS).map(a => a.id)).toEqual(["1", "3", "2"]);
    expect(hasActiveFilters(EMPTY_APPLICATION_FILTERS)).toBe(false);
  });
  it("filters by status, job title, link, CV score and search (phone digits too)", () => {
    const f = EMPTY_APPLICATION_FILTERS;
    expect(filterApplications(apps, { ...f, status: "Accepted" }).map(a => a.id)).toEqual(["2"]);
    expect(filterApplications(apps, { ...f, position: "Marketing" }).map(a => a.id)).toEqual(["1"]);
    expect(filterApplications(apps, { ...f, link: "L2" }).map(a => a.id)).toEqual(["1"]);
    expect(filterApplications(apps, { ...f, score: "unscored" }).map(a => a.id)).toEqual(["1"]);
    expect(filterApplications(apps, { ...f, score: "hold" }).map(a => a.id)).toEqual(["3"]);
    expect(filterApplications(apps, { ...f, search: "youssef" }).map(a => a.id)).toEqual(["3"]);
    expect(filterApplications(apps, { ...f, search: "4567890" }).map(a => a.id)).toEqual(["1"]);
    expect(hasActiveFilters({ ...f, score: "pass" })).toBe(true);
  });
  it("filters by the local applied date, inclusive", () => {
    const f = { ...EMPTY_APPLICATION_FILTERS, from: "2026-12-05", to: "2026-12-05" };
    expect(filterApplications(apps, f).map(a => a.id)).toEqual(["3"]);
    expect(localDayOf("2026-12-05T23:30:00")).toBe("2026-12-05");
  });
  it("counts statuses and builds board columns in pipeline order", () => {
    expect(statusCounts(apps)).toMatchObject({ New: 1, Accepted: 1, "Under Review": 1, Rejected: 0 });
    const cols = groupByStatus(apps);
    expect(cols.map(c => c.status)).toEqual(RECRUITMENT_STATUSES);
    expect(cols[0].apps.map(a => a.id)).toEqual(["1"]);
    expect(positionsOf(apps)).toEqual(["Marketing", "Property Consultant"]);
  });
});

describe("links", () => {
  const now = new Date("2026-12-10T12:00:00");
  const link = (over: Partial<ApplicationLink>): ApplicationLink => ({ token: "L1", jobTitle: "X", createdById: "a", createdByName: "A", createdAt: "2026-12-01T00:00:00", expiresAt: null, maxSubmissions: null, active: true, ...over });
  it("reports inactive, expired, expiring (< 48 h) and active", () => {
    expect(linkState(link({ active: false, expiresAt: "2026-12-01T00:00:00" }), now)).toBe("inactive");
    expect(linkState(link({ expiresAt: "2026-12-09T23:59:59" }), now)).toBe("expired");
    expect(linkState(link({ expiresAt: "2026-12-11T23:59:59" }), now)).toBe("expiring");
    expect(linkState(link({ expiresAt: "2026-12-20T23:59:59" }), now)).toBe("active");
    expect(linkState(link({}), now)).toBe("active");
  });
  it("counts submissions and parses the form fields", () => {
    expect(submissionsFor(link({}), [app(), app({ linkToken: "L9" })])).toBe(1);
    expect(expiryFromDate("")).toBeNull();
    expect(new Date(expiryFromDate("2026-12-20")!).getHours()).toBe(23);
    expect(maxSubmissionsFrom("")).toBeNull();
    expect(maxSubmissionsFrom("0")).toBeNull();
    expect(maxSubmissionsFrom("25")).toBe(25);
  });
});

describe("interviews, exams and actions", () => {
  it("derives interview and exam states", () => {
    expect(interviewState(iv({ cancelled: true, result: "Passed" }))).toBe("cancelled");
    expect(interviewState(iv({ result: "Not Attended" }))).toBe("not_attended");
    expect(interviewState(iv({ result: "" }))).toBe("pending");
    expect(examState(exam({ completedAt: "x", lockedAt: "y" }))).toBe("scored");
    expect(examState(exam({ lockedAt: "y" }))).toBe("locked");
    expect(examState(exam({ candidateStartedAt: "s" }))).toBe("in_progress");
    expect(examState(exam())).toBe("pending");
  });
  it("offers a next round only after a passed latest round", () => {
    expect(canAddNextRound(app())).toBe(false);
    expect(canAddNextRound(app({ interviews: [iv({ result: "Passed" })] }))).toBe(true);
    expect(canAddNextRound(app({ interviews: [iv({ result: "Passed" }), iv({ id: "2", round: 2 })] }))).toBe(false);
  });
  it("keeps the action rules", () => {
    expect(availableActions(app({ status: "New" }))).toEqual(["review", "interview"]);
    expect(availableActions(app({ status: "New", approvalRequired: true }))).toEqual(["review", "approve"]);
    expect(availableActions(app({ status: "Under Review" }))).toEqual(["interview", "exam", "accept", "reject"]);
    expect(availableActions(app({ status: "Interview Done", interviews: [iv()] }))).toEqual(["exam", "accept", "reject"]);
    expect(availableActions(app({ status: "Accepted", interviews: [iv()] }))).toEqual([]);
    expect(availableActions(app({ status: "Rejected" }))).toEqual(["reactivate"]);
  });
  it("offers a new interview after a cancelled, missed or passed round (no dead end), never while one is pending", () => {
    expect(availableActions(app({ status: "Under Review", interviews: [iv({ cancelled: true })] }))).toContain("interview");
    expect(availableActions(app({ status: "Interview Scheduled", interviews: [iv({ result: "Not Attended" })] }))).toContain("interview");
    expect(availableActions(app({ status: "Interview Done", interviews: [iv({ result: "Passed" })] }))).toContain("interview");
    expect(availableActions(app({ status: "Second Interview", interviews: [iv({ result: "Passed" }), iv({ id: "2", round: 2 })] }))).not.toContain("interview");
    expect(availableActions(app({ status: "Accepted" }))).toEqual(["interview"]);
  });
  it("numbers the next round after the highest one and flags overdue rounds", () => {
    expect(nextRoundNumber(app())).toBe(1);
    expect(nextRoundNumber(app({ interviews: [iv({ round: 1, cancelled: true }), iv({ id: "2", round: 2 })] }))).toBe(3);
    const now = new Date("2026-12-10T12:00:00");
    expect(isInterviewOverdue(iv({ date: "2026-12-08", time: "14:30" }), now)).toBe(true);
    expect(isInterviewOverdue(iv({ date: "2026-12-08", result: "Passed" }), now)).toBe(false);
    expect(isInterviewOverdue(iv({ date: "2026-12-11" }), now)).toBe(false);
    expect(hasPendingInterview(app({ interviews: [iv({ cancelled: true })] }))).toBe(false);
  });
  it("only books slots that have not started", () => {
    const now = new Date("2026-12-10T12:00:00");
    expect(isFutureSlot("2026-12-10", "11:59", now)).toBe(false);
    expect(isFutureSlot("2026-12-10", "12:30", now)).toBe(true);
    expect(isFutureSlot("", "12:30", now)).toBe(false);
  });
  it("names open work before accepting", () => {
    expect(openItemsBeforeAccept(app())).toEqual([]);
    expect(openItemsBeforeAccept(app({ interviews: [iv({ round: 2 })], exams: [exam({ candidateSubmittedAt: "s" }), exam({ id: "e2", title: "Case" })] })))
      .toEqual(["Round 2 interview has no result yet", 'Exam "Sales test" is not scored yet', 'Exam "Case" is not finished']);
  });
  it("lists next steps, most urgent first", () => {
    const now = new Date("2026-12-10T12:00:00");
    const steps = nextSteps(app({
      status: "Interview Done",
      interviews: [iv({ id: "1", round: 1, result: "Passed" }), iv({ id: "2", round: 2, date: "2026-12-09", time: "14:30", interviewerName: "Karim" }), iv({ id: "3", round: 3, date: "2026-12-12", interviewerName: "Omar" })],
      exams: [exam({ candidateSubmittedAt: "s" })],
    }), now);
    expect(steps.map(s => [s.tone, s.tab])).toEqual([["warning", "interviews"], ["warning", "exams"], ["info", "interviews"]]);
    expect(steps[0].title).toMatch(/^Round 2 was due .*2:30 PM: record the result or reschedule$/);
    expect(steps[2].title).toMatch(/^Round 3 on .* with Omar$/);
    expect(nextSteps(app({ status: "Rejected", interviews: [iv()] }), now)).toEqual([]);
    expect(nextSteps(app({ status: "New" }), now)).toEqual([{ tone: "info", tab: "profile", title: "New application: review the CV and score it" }]);
    expect(nextSteps(app({ status: "Accepted", linkedEmployeeId: "e" }), now)[0].tab).toBe("comms");
  });
  it("gives every status its own hue", () => {
    expect(new Set(Object.values(STATUS_HUE)).size).toBe(RECRUITMENT_STATUSES.length);
  });
});

describe("due chip", () => {
  const now = new Date("2026-12-10T12:00:00");
  it("is empty when nothing is overdue or due today", () => {
    expect(dueChip(app(), now)).toBeNull();
    expect(dueChip(app({ interviews: [iv({ date: "2026-12-11" })] }), now)).toBeNull();
    expect(dueChip(app({ exams: [exam({ scheduledAt: "2026-12-11T09:00:00" })] }), now)).toBeNull();
  });
  it("flags an overdue round, then an overdue exam", () => {
    expect(dueChip(app({ interviews: [iv({ round: 2, date: "2026-12-09", time: "14:30" })] }), now)).toEqual({ tone: "danger", label: "Round 2 overdue" });
    // Earlier the same day still counts as overdue (the time has passed).
    expect(dueChip(app({ interviews: [iv({ date: "2026-12-10", time: "09:00" })] }), now)).toEqual({ tone: "danger", label: "Round 1 overdue" });
    expect(dueChip(app({ exams: [exam({ scheduledAt: "2026-12-09T11:00:00" })] }), now)).toEqual({ tone: "danger", label: "Exam overdue" });
  });
  it("flags a round or exam later today", () => {
    expect(dueChip(app({ interviews: [iv({ round: 3, date: "2026-12-10", time: "16:00" })] }), now)).toEqual({ tone: "warning", label: "Round 3 today" });
    expect(dueChip(app({ exams: [exam({ scheduledAt: "2026-12-10T15:00:00" })] }), now)).toEqual({ tone: "warning", label: "Exam today" });
  });
  it("puts overdue before today and interviews before exams", () => {
    const both = app({ interviews: [iv({ date: "2026-12-10", time: "16:00" })], exams: [exam({ scheduledAt: "2026-12-09T11:00:00" })] });
    expect(dueChip(both, now)?.label).toBe("Exam overdue");
    const today = app({ interviews: [iv({ round: 2, date: "2026-12-10", time: "16:00" })], exams: [exam({ scheduledAt: "2026-12-10T13:00:00" })] });
    expect(dueChip(today, now)?.label).toBe("Round 2 today");
  });
  it("ignores finished, cancelled and started work and rejected applications", () => {
    expect(dueChip(app({ interviews: [iv({ date: "2026-12-09", result: "Passed" })] }), now)).toBeNull();
    expect(dueChip(app({ interviews: [iv({ date: "2026-12-09", cancelled: true })] }), now)).toBeNull();
    expect(dueChip(app({ exams: [exam({ scheduledAt: "2026-12-09T11:00:00", candidateStartedAt: "s" })] }), now)).toBeNull();
    expect(dueChip(app({ status: "Rejected", interviews: [iv({ date: "2026-12-09" })] }), now)).toBeNull();
  });
});

describe("sorting and previous / next", () => {
  const a = app({ id: "a", fullName: "Zeina", jobTitle: "Accountant", yearsOfExperience: "Fresh", status: "Accepted", screeningScore: 2, submittedAt: "2026-12-01T10:00:00" });
  const b = app({ id: "b", fullName: "Adel", jobTitle: "Sales", yearsOfExperience: 5, status: "New", submittedAt: "2026-12-03T10:00:00" });
  const c = app({ id: "c", fullName: "Mona", jobTitle: "Broker", yearsOfExperience: 2, status: "Under Review", screeningScore: 5, submittedAt: "2026-12-02T10:00:00" });
  const ids = (xs: JobApplication[]) => xs.map(x => x.id);
  it("sorts by every column", () => {
    expect(ids(sortApplications([a, b, c], DEFAULT_APPLICATION_SORT))).toEqual(["b", "c", "a"]);
    expect(ids(sortApplications([a, b, c], { key: "applicant", dir: "asc" }))).toEqual(["b", "c", "a"]);
    expect(ids(sortApplications([a, b, c], { key: "job", dir: "asc" }))).toEqual(["a", "c", "b"]);
    expect(ids(sortApplications([a, b, c], { key: "experience", dir: "desc" }))).toEqual(["b", "c", "a"]);
    expect(ids(sortApplications([a, b, c], { key: "status", dir: "asc" }))).toEqual(["b", "c", "a"]);
  });
  it("keeps unscored CVs last whichever way the score sorts", () => {
    expect(ids(sortApplications([a, b, c], { key: "score", dir: "desc" }))).toEqual(["c", "a", "b"]);
    expect(ids(sortApplications([a, b, c], { key: "score", dir: "asc" }))).toEqual(["a", "c", "b"]);
  });
  it("flips the same column and starts a new one in its natural direction", () => {
    expect(toggleApplicationSort(DEFAULT_APPLICATION_SORT, "applied")).toEqual({ key: "applied", dir: "asc" });
    expect(toggleApplicationSort(DEFAULT_APPLICATION_SORT, "applicant")).toEqual({ key: "applicant", dir: "asc" });
    expect(toggleApplicationSort(DEFAULT_APPLICATION_SORT, "score")).toEqual({ key: "score", dir: "desc" });
  });
  it("navigates in the order the list or board shows, inside the filters", () => {
    const filters = { ...EMPTY_APPLICATION_FILTERS, status: "New" as const };
    expect(ids(navigationOrder([a, b, c], EMPTY_APPLICATION_FILTERS, { key: "applicant", dir: "asc" }, "list"))).toEqual(["b", "c", "a"]);
    expect(ids(navigationOrder([a, b, c], filters, DEFAULT_APPLICATION_SORT, "list"))).toEqual(["b"]);
    // The board ignores the status filter and reads column by column.
    expect(ids(navigationOrder([a, b, c], filters, DEFAULT_APPLICATION_SORT, "board"))).toEqual(["b", "c", "a"]);
  });
  it("finds the neighbours and the position", () => {
    const order = [b, c, a];
    expect(adjacentIn(order, "c")).toEqual({ prev: b, next: a, position: 2, total: 3 });
    expect(adjacentIn(order, "b")).toMatchObject({ prev: undefined, next: c, position: 1 });
    expect(adjacentIn(order, "zzz")).toEqual({ position: 0, total: 3 });
  });
});

describe("candidate messages (wording locked)", () => {
  const a = app();
  it("builds WhatsApp links with the international number", () => {
    expect(waSendUrl("01012345678", "hi")).toBe("https://api.whatsapp.com/send?phone=201012345678&text=hi");
    expect(waSendUrl("", "hi")).toBe("https://api.whatsapp.com/send?text=hi");
    expect(waMeUrl("0020 101 234 5678", "a b")).toBe("https://wa.me/201012345678?text=a%20b");
  });
  it("interview invite", () => {
    const t = interviewInviteText(a, "2026-12-12", "14:30", 2, "HQ, New Cairo");
    expect(t.split("\n")[0]).toBe("Dear Omar,");
    expect(t).toContain("We are pleased to invite you for an interview (Round 2) for the Property Consultant position at B Investment.");
    expect(t).toContain("🕐 Time: 2:30 PM");
    expect(t).toContain("📍 Location: HQ, New Cairo");
    expect(t.endsWith("Best regards,\nB Investment HR Team")).toBe(true);
    expect(interviewInviteText(a, "2026-12-12", "10:00", 1, "HQ")).toContain("for an interview for the");
  });
  it("next round, reschedule and cancel notices", () => {
    expect(nextRoundInviteText(a, 2, "2026-12-12", "10:00", "Karim", "HQ")).toBe(
      "Hi Omar,\n\nWe're confirming your Round 2 interview for the Property Consultant position:\n\n📅 Saturday, December 12\n⏰ 10:00 AM\n👤 With: Karim\n📍 HQ\n\nPlease confirm your attendance. Looking forward to meeting you!");
    expect(rescheduleText(a, 1, "2026-12-12", "09:15", "HQ")).toBe(
      "Hi Omar,\n\nYour Round 1 interview for Property Consultant has been rescheduled:\n\n📅 Saturday, December 12\n⏰ 9:15 AM\n📍 HQ\n\nSorry for any inconvenience. Please confirm you can make the new time.");
    expect(cancelText(a, 1)).toBe(
      "Hi Omar,\n\nWe regret to inform you that your Round 1 interview for the Property Consultant position has been cancelled.\n\nWe will be in touch regarding next steps. Thank you for your understanding.");
  });
  it("exam invite", () => {
    const t = examInviteText(a, exam(), "https://ops.example");
    expect(t).toContain(`You're invited to complete the "Sales test" assessment for the Property Consultant position.`);
    expect(t).toContain("Time: 11:30 AM");
    expect(t).toContain("Link: https://ops.example/exam/exam_t");
  });
  it("acceptance and rejection", () => {
    expect(acceptText("Omar", "", "2027-01-09")).toBe(
      "🎉 Congratulations, *Omar*!\n\nWe are pleased to inform you that your application to join *B Investment* has been accepted.\nWe look forward to welcoming you to the team.\n\n📅 Your first day is *Saturday, January 9, 2027*. Please arrive at the office by 9:00 AM.\n\n*B Investment HR Team*");
    expect(acceptText("Omar", "Welcome!", "")).toContain("Welcome!\n\nOur HR team will be in touch shortly");
    expect(rejectText("Omar", "")).toBe(
      "Dear *Omar*,\n\nThank you for your interest in joining *B Investment* and for taking the time to go through our application process.\n\nAfter careful consideration, we regret to inform you that we will not be moving forward with your application at this time.\n\nWe appreciate your effort and wish you all the best in your future endeavours.\n\n*B Investment HR Team*");
    expect(rejectText("Omar", "Role filled.")).toContain("\n\nRole filled.\n\n");
  });
  it("email link", () => {
    expect(contactEmailHref(a)).toBe("mailto:omar@example.com?subject=Your%20application%20for%20Property%20Consultant&body=Dear%20Omar%2C%0A%0A");
  });
});
