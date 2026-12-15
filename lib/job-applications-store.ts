// Job Applications — public form + internal management pipeline
// All data persisted to localStorage (prototype)

import { secureToken, uid } from "@/lib/ids";
import { fmtDateGB, timeLabel } from "@/lib/format";
import { pausedMsAfterUnlock } from "@/lib/exam-view";

const APPS_KEY = "opshub_job_applications_v1";
const LINKS_KEY = "opshub_job_app_links_v1";
const EVENT = "opshub_job_applications_changed";

// ── Types ────────────────────────────────────────────────────────────────────

export type ApplicationStatus =
  | "New"
  | "Under Review"
  | "Interview Scheduled"
  | "Interview Done"
  | "Second Interview"
  | "Exam Scheduled"
  | "Accepted"
  | "Rejected";

export type MaritalStatus = "Single" | "Married" | "Divorced";

export type WorkExperience = {
  companyName: string;
  jobTitle: string;
  from: string;    // e.g. "2020-01" or "Jan 2020"
  to: string;      // e.g. "2023-06" or "Present"
  responsibilities: string;
};
export type MilitaryStatus = "Completed" | "Exempted" | "Postponed" | "Currently Serving" | "Not Applicable";

export type Interview = {
  id: string;
  date: string;        // ISO date
  time: string;        // HH:MM
  interviewerId: string;
  interviewerName: string;
  round: number;       // 1 = first, 2 = second, etc.
  feedback: string;
  result: "Pending" | "Passed" | "Failed" | "Not Attended" | "";
  rating?: number;                              // 1–5 star rating
  recommendation?: "Hire" | "Hold" | "No Hire";
  completedAt?: string;
  cancelled?: boolean;
  cancelledAt?: string;
  cancelledBy?: string;
  rescheduledFrom?: { date: string; time: string };
};

export type CommLogEntry = {
  id: string;
  type: "interview_invite" | "exam_link" | "acceptance" | "rejection" | "welcome" | "other" | "milestone";
  label: string;
  sentAt: string;
  sentByName: string;
};

export type ExamQuestion = {
  question: string;
  answer?: string;       // candidate's answer
};

export type Exam = {
  id: string;
  token: string;         // public link token
  title: string;
  instructions: string;
  questions: ExamQuestion[];
  scheduledAt: string;   // ISO datetime
  completedAt?: string;
  score?: string;
  notes: string;
  candidateVerifiedAt?: string;
  candidateStartedAt?: string;
  candidateSubmittedAt?: string;
  // Proctoring — older exams without these fields are treated as lock-enabled with 1 allowed exit.
  lockEnabled?: boolean;
  allowedExits?: number;     // exits tolerated (with a warning) before the exam locks
  violations?: ExamViolation[];
  lockedAt?: string;         // set when the exam auto-locked; answers so far are submitted
  unlockedAt?: string;       // manager unlock; only exits after this count toward the next lock
  // Phase 8 A3: optional limit in whole minutes from Start; the answers so far are submitted at zero.
  timeLimitMinutes?: number;
  timedOutAt?: string;       // set when the time ran out and the answers were submitted
  pausedMs?: number;         // time the exam stood locked; the clock is paused while locked (added at unlock)
};

export type ExamViolationType = "left_page" | "window_blur" | "fullscreen_exit" | "reload";

export type ExamViolation = { at: string; type: ExamViolationType };

export const EXAM_VIOLATION_LABELS: Record<ExamViolationType, string> = {
  left_page: "Left the page / switched app",
  window_blur: "Switched to another window",
  fullscreen_exit: "Exited full screen",
  reload: "Reloaded or reopened the page",
};

export type JobApplication = {
  id: string;
  linkToken: string;

  // Personal info
  fullName: string;
  email: string;
  phone: string;
  birthDate: string;
  gender: "Male" | "Female";
  maritalStatus: MaritalStatus;
  militaryStatus?: MilitaryStatus;  // males only
  address: string;
  photoData?: string;      // base64 data URL (resized)
  idFrontData?: string;    // national ID front photo, base64
  idBackData?: string;     // national ID back photo, base64

  // Professional info
  jobTitle: string;
  yearsOfExperience: number | "Fresh";
  isFreelance: boolean;
  qualification: string;   // e.g. "Bachelor", "Master", "PhD", "Diploma", "High School"
  university?: string;
  gpa?: string;
  certificates: string;    // freeform text
  hobbies: string;
  workExperience: WorkExperience[];

  // CV
  cvFileName?: string;
  cvData?: string;         // base64 data URL

  // Source
  howDidYouHear: string;

  // Internal management
  status: ApplicationStatus;
  interviews: Interview[];
  exams: Exam[];
  managerNotes: string;
  finalFeedback: string;
  approvalRequired: boolean;  // needs Moataz approval before scheduling
  approvedBy?: string;
  approvedAt?: string;
  rejectedReason?: string;

  // CV screening score — set before scheduling an interview
  screeningScore?: number;             // 1–5 stars
  screeningDecision?: "pass" | "hold" | "reject";

  // Agreed salary + start date captured at acceptance — pre-fill the onboard modal
  agreedSalary?: number;
  startDate?: string;                  // ISO date — agreed first day

  // Contract milestone
  contractSigned?: boolean;
  contractSignedAt?: string;
  contractSignedBy?: string;

  // Candidate communication log — entries added each time HR sends a WhatsApp message
  commLog?: CommLogEntry[];

  // Onboarding link — set once the Accepted candidate is turned into an Employee.
  linkedEmployeeId?: string;
  linkedEmployeeCode?: string;

  submittedAt: string;
  updatedAt: string;
};

export type ApplicationLink = {
  token: string;
  jobTitle: string;
  createdById: string;
  createdByName: string;
  createdAt: string;
  expiresAt: string | null;  // null = never expires
  maxSubmissions: number | null;  // null = unlimited
  active: boolean;
};

// ── Event ────────────────────────────────────────────────────────────────────

function dispatch() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

export function onApplicationsChanged(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

// ── Links CRUD ───────────────────────────────────────────────────────────────

export function loadLinks(): ApplicationLink[] {
  try { return JSON.parse(localStorage.getItem(LINKS_KEY) ?? "[]"); }
  catch { return []; }
}

function saveLinks(links: ApplicationLink[]) {
  localStorage.setItem(LINKS_KEY, JSON.stringify(links));
  dispatch();
}

export function createLink(
  jobTitle: string,
  createdById: string,
  createdByName: string,
  expiresAt: string | null,
  maxSubmissions: number | null,
): ApplicationLink {
  const token = secureToken("app");
  const link: ApplicationLink = {
    token,
    jobTitle,
    createdById,
    createdByName,
    createdAt: new Date().toISOString(),
    expiresAt,
    maxSubmissions,
    active: true,
  };
  saveLinks([...loadLinks(), link]);
  return link;
}

export function updateLink(token: string, updates: Partial<Pick<ApplicationLink, "jobTitle" | "expiresAt" | "maxSubmissions">>) {
  saveLinks(loadLinks().map(l => l.token === token ? { ...l, ...updates } : l));
}

export function deactivateLink(token: string) {
  saveLinks(loadLinks().map(l => l.token === token ? { ...l, active: false } : l));
}

export function reactivateLink(token: string) {
  saveLinks(loadLinks().map(l => l.token === token ? { ...l, active: true } : l));
}

export function deleteLink(token: string) {
  saveLinks(loadLinks().filter(l => l.token !== token));
}

export function getLinkByToken(token: string): ApplicationLink | undefined {
  return loadLinks().find(l => l.token === token);
}

export function isLinkValid(link: ApplicationLink): { valid: boolean; reason?: string } {
  if (!link.active) return { valid: false, reason: "This application link has been deactivated." };
  if (link.expiresAt && new Date(link.expiresAt) < new Date()) {
    return { valid: false, reason: "This application link has expired." };
  }
  if (link.maxSubmissions !== null) {
    const count = loadApplications().filter(a => a.linkToken === link.token).length;
    if (count >= link.maxSubmissions) {
      return { valid: false, reason: "This application link has reached its submission limit." };
    }
  }
  return { valid: true };
}

// ── Applications CRUD ────────────────────────────────────────────────────────

export function loadApplications(): JobApplication[] {
  try { return JSON.parse(localStorage.getItem(APPS_KEY) ?? "[]"); }
  catch { return []; }
}

function save(apps: JobApplication[]) {
  localStorage.setItem(APPS_KEY, JSON.stringify(apps));
  dispatch();
}

export function checkDuplicateApplication(email: string, phone: string, linkToken: string): string | null {
  const apps = loadApplications();
  const normalPhone = phone.replace(/[\s\-\(\)]/g, "");
  const dup = apps.find(a =>
    a.linkToken === linkToken &&
    (a.email.toLowerCase() === email.toLowerCase() ||
     a.phone.replace(/[\s\-\(\)]/g, "") === normalPhone)
  );
  if (dup) return "You have already submitted an application for this position.";
  return null;
}

export function submitApplication(
  data: Omit<JobApplication, "id" | "status" | "interviews" | "exams" | "managerNotes" | "finalFeedback" | "approvalRequired" | "submittedAt" | "updatedAt">,
): JobApplication {
  const now = new Date().toISOString();
  const app: JobApplication = {
    ...data,
    // Not uid(): /apply shows the last 8 characters as the candidate's reference number.
    id: `japp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    status: "New",
    interviews: [],
    exams: [],
    managerNotes: "",
    finalFeedback: "",
    approvalRequired: true,
    submittedAt: now,
    updatedAt: now,
  };
  save([...loadApplications(), app]);
  return app;
}

export function updateApplicationStatus(id: string, status: ApplicationStatus, notes?: string) {
  save(loadApplications().map(a => {
    if (a.id !== id) return a;
    return {
      ...a,
      status,
      updatedAt: new Date().toISOString(),
      ...(notes !== undefined ? { managerNotes: notes } : {}),
    };
  }));
}

export function approveForInterview(id: string, approverName: string) {
  save(loadApplications().map(a => {
    if (a.id !== id) return a;
    return {
      ...a,
      approvalRequired: false,
      approvedBy: approverName,
      approvedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  }));
}

export function addInterview(appId: string, interview: Omit<Interview, "id">, byName?: string): Interview {
  const iv: Interview = { ...interview, id: uid("iv") };
  const now = new Date().toISOString();
  const milestone: CommLogEntry = {
    id: uid("comm-ms"),
    type: "milestone",
    label: `Interview ${iv.round > 1 ? `Round ${iv.round} ` : ""}scheduled — ${fmtDateGB(iv.date)} at ${timeLabel(iv.time)}`,
    sentAt: now,
    sentByName: byName ?? "HR",
  };
  save(loadApplications().map(a => {
    if (a.id !== appId) return a;
    return {
      ...a,
      interviews: [...a.interviews, iv],
      status: iv.round > 1 ? "Second Interview" : "Interview Scheduled",
      commLog: [...(a.commLog ?? []), milestone],
      updatedAt: now,
    };
  }));
  return iv;
}

export function updateInterview(appId: string, interviewId: string, updates: Partial<Interview>) {
  save(loadApplications().map(a => {
    if (a.id !== appId) return a;
    return {
      ...a,
      interviews: a.interviews.map(iv =>
        iv.id === interviewId ? { ...iv, ...updates } : iv
      ),
      updatedAt: new Date().toISOString(),
    };
  }));
}

export function completeInterview(
  appId: string, interviewId: string, feedback: string, result: "Passed" | "Failed",
  rating?: number, recommendation?: "Hire" | "Hold" | "No Hire",
  byName?: string,
) {
  const now = new Date().toISOString();
  const milestone: CommLogEntry = {
    id: uid("comm-ms"),
    type: "milestone",
    label: `Interview ${result === "Passed" ? "passed" : "did not pass"}${recommendation ? ` — ${recommendation}` : ""}`,
    sentAt: now,
    sentByName: byName ?? "HR",
  };
  save(loadApplications().map(a => {
    if (a.id !== appId) return a;
    const newStatus: ApplicationStatus = result === "Failed" ? "Rejected" : "Interview Done";
    return {
      ...a,
      interviews: a.interviews.map(iv =>
        iv.id === interviewId
          ? { ...iv, feedback, result, rating, recommendation, completedAt: now }
          : iv
      ),
      status: result === "Failed" ? newStatus : a.status === "Second Interview" ? "Interview Done" : newStatus,
      ...(result === "Failed" ? { rejectedReason: feedback } : {}),
      commLog: [...(a.commLog ?? []), milestone],
      updatedAt: now,
    };
  }));
}

export function rescheduleInterview(appId: string, interviewId: string, newDate: string, newTime: string, byName?: string) {
  const now = new Date().toISOString();
  save(loadApplications().map(a => {
    if (a.id !== appId) return a;
    const iv = a.interviews.find(i => i.id === interviewId);
    if (!iv) return a;
    const milestone: CommLogEntry = {
      id: uid("comm-ms"),
      type: "milestone",
      label: `Interview rescheduled from ${fmtDateGB(iv.date)} ${timeLabel(iv.time)} → ${fmtDateGB(newDate)} ${timeLabel(newTime)}`,
      sentAt: now,
      sentByName: byName ?? "HR",
    };
    return {
      ...a,
      interviews: a.interviews.map(i =>
        i.id === interviewId
          ? { ...i, date: newDate, time: newTime, rescheduledFrom: { date: iv.date, time: iv.time } }
          : i
      ),
      commLog: [...(a.commLog ?? []), milestone],
      updatedAt: now,
    };
  }));
}

export function cancelInterview(appId: string, interviewId: string, byName?: string) {
  const now = new Date().toISOString();
  const milestone: CommLogEntry = {
    id: uid("comm-ms"),
    type: "milestone",
    label: "Interview cancelled",
    sentAt: now,
    sentByName: byName ?? "HR",
  };
  save(loadApplications().map(a => {
    if (a.id !== appId) return a;
    return {
      ...a,
      interviews: a.interviews.map(i =>
        i.id === interviewId ? { ...i, cancelled: true, cancelledAt: now, cancelledBy: byName ?? "HR" } : i
      ),
      status: "Under Review" as const,
      commLog: [...(a.commLog ?? []), milestone],
      updatedAt: now,
    };
  }));
}

export function recordNotAttended(appId: string, interviewId: string, byName?: string) {
  const now = new Date().toISOString();
  const milestone: CommLogEntry = {
    id: uid("comm-ms"),
    type: "milestone",
    label: "Candidate did not attend the interview",
    sentAt: now,
    sentByName: byName ?? "HR",
  };
  save(loadApplications().map(a => {
    if (a.id !== appId) return a;
    return {
      ...a,
      interviews: a.interviews.map(iv =>
        iv.id === interviewId ? { ...iv, result: "Not Attended" as const, completedAt: now } : iv
      ),
      commLog: [...(a.commLog ?? []), milestone],
      updatedAt: now,
    };
  }));
}

export function reactivateApplication(id: string, byName?: string) {
  const now = new Date().toISOString();
  const milestone: CommLogEntry = {
    id: uid("comm-ms"),
    type: "milestone",
    label: "Application reactivated — moved back to Under Review",
    sentAt: now,
    sentByName: byName ?? "HR",
  };
  save(loadApplications().map(a => {
    if (a.id !== id) return a;
    return { ...a, status: "Under Review" as const, commLog: [...(a.commLog ?? []), milestone], updatedAt: now };
  }));
}

export function logCandidateComm(appId: string, entry: Omit<CommLogEntry, "id">) {
  const full: CommLogEntry = { ...entry, id: uid("comm") };
  save(loadApplications().map(a => {
    if (a.id !== appId) return a;
    return { ...a, commLog: [...(a.commLog ?? []), full], updatedAt: new Date().toISOString() };
  }));
}

export function addExam(appId: string, exam: Omit<Exam, "id" | "token">, byName?: string): Exam {
  const token = secureToken("exam");
  const ex: Exam = { ...exam, id: uid("ex"), token };
  const now = new Date().toISOString();
  const milestone: CommLogEntry = {
    id: uid("comm-ms"),
    type: "milestone",
    label: `Exam scheduled — "${ex.title}"`,
    sentAt: now,
    sentByName: byName ?? "HR",
  };
  save(loadApplications().map(a => {
    if (a.id !== appId) return a;
    return {
      ...a,
      exams: [...a.exams, ex],
      status: "Exam Scheduled",
      commLog: [...(a.commLog ?? []), milestone],
      updatedAt: now,
    };
  }));
  return ex;
}

export function completeExam(appId: string, examId: string, score: string, notes: string) {
  save(loadApplications().map(a => {
    if (a.id !== appId) return a;
    return {
      ...a,
      exams: a.exams.map(ex =>
        ex.id === examId
          ? { ...ex, score, notes, completedAt: new Date().toISOString() }
          : ex
      ),
      updatedAt: new Date().toISOString(),
    };
  }));
}

export function acceptApplication(id: string, feedback: string, agreedSalary?: number, startDate?: string, byName?: string) {
  const now = new Date().toISOString();
  const milestone: CommLogEntry = {
    id: uid("comm-ms"),
    type: "milestone",
    label: `Application accepted${agreedSalary ? ` — salary ${agreedSalary.toLocaleString()} EGP` : ""}${startDate ? ` · start ${startDate}` : ""}`,
    sentAt: now,
    sentByName: byName ?? "HR",
  };
  save(loadApplications().map(a => {
    if (a.id !== id) return a;
    return { ...a, status: "Accepted" as const, finalFeedback: feedback, agreedSalary: agreedSalary ?? a.agreedSalary, startDate: startDate ?? a.startDate, commLog: [...(a.commLog ?? []), milestone], updatedAt: now };
  }));
}

export function setScreeningScore(id: string, score: number, decision: "pass" | "hold" | "reject") {
  save(loadApplications().map(a =>
    a.id !== id ? a : { ...a, screeningScore: score, screeningDecision: decision, updatedAt: new Date().toISOString() }
  ));
}

export function markContractSigned(id: string, byName?: string) {
  const now = new Date().toISOString();
  const milestone: CommLogEntry = {
    id: uid("comm-ms"),
    type: "milestone",
    label: "Employment contract signed",
    sentAt: now,
    sentByName: byName ?? "HR",
  };
  save(loadApplications().map(a => {
    if (a.id !== id) return a;
    return { ...a, contractSigned: true, contractSignedAt: now, contractSignedBy: byName ?? "HR", commLog: [...(a.commLog ?? []), milestone], updatedAt: now };
  }));
}

export function rejectApplication(id: string, reason: string, byName?: string) {
  const now = new Date().toISOString();
  const milestone: CommLogEntry = {
    id: uid("comm-ms"),
    type: "milestone",
    label: "Application rejected",
    sentAt: now,
    sentByName: byName ?? "HR",
  };
  save(loadApplications().map(a => {
    if (a.id !== id) return a;
    return { ...a, status: "Rejected" as const, rejectedReason: reason, finalFeedback: reason, commLog: [...(a.commLog ?? []), milestone], updatedAt: now };
  }));
}

export function updateManagerNotes(id: string, notes: string) {
  save(loadApplications().map(a => {
    if (a.id !== id) return a;
    return { ...a, managerNotes: notes, updatedAt: new Date().toISOString() };
  }));
}

export function deleteApplication(id: string) {
  save(loadApplications().filter(a => a.id !== id));
}

// ── Exam public access ──────────────────────────────────────────────────────

export function getExamByToken(token: string): { app: JobApplication; exam: Exam } | null {
  for (const app of loadApplications()) {
    const exam = app.exams.find(e => e.token === token);
    if (exam) return { app, exam };
  }
  return null;
}

export function verifyExamCandidate(token: string, emailOrPhone: string): boolean {
  const result = getExamByToken(token);
  if (!result) return false;
  const { app } = result;
  const normalised = emailOrPhone.trim().toLowerCase();
  const normalPhone = emailOrPhone.replace(/[\s\-\(\)]/g, "");
  return app.email.toLowerCase() === normalised || app.phone.replace(/[\s\-\(\)]/g, "") === normalPhone;
}

export function startExam(token: string) {
  save(loadApplications().map(a => ({
    ...a,
    exams: a.exams.map(ex =>
      ex.token === token && !ex.candidateStartedAt
        ? { ...ex, candidateVerifiedAt: new Date().toISOString(), candidateStartedAt: new Date().toISOString() }
        : ex
    ),
  })));
}

export function submitExamAnswers(token: string, answers: string[]) {
  save(loadApplications().map(a => ({
    ...a,
    exams: a.exams.map(ex =>
      ex.token === token
        ? { ...ex, questions: ex.questions.map((q, i) => ({ ...q, answer: answers[i] ?? "" })), candidateSubmittedAt: new Date().toISOString() }
        : ex
    ),
  })));
}

/** Time ran out: the answers so far are submitted (once; a submitted or locked exam is left as it is). */
export function submitExamOnTimeout(token: string, answers: string[]): Exam | null {
  return updateExamByToken(token, ex => {
    if (ex.candidateSubmittedAt) return ex;
    const now = new Date().toISOString();
    return {
      ...ex,
      questions: ex.questions.map((q, i) => ({ ...q, answer: answers[i] ?? q.answer ?? "" })),
      candidateSubmittedAt: now,
      timedOutAt: now,
    };
  });
}

// ── Exam proctoring ─────────────────────────────────────────────────────────

function updateExamByToken(token: string, fn: (ex: Exam) => Exam): Exam | null {
  let updated = null as Exam | null;
  save(loadApplications().map(a => ({
    ...a,
    exams: a.exams.map(ex => {
      if (ex.token !== token) return ex;
      updated = fn(ex);
      return updated;
    }),
  })));
  return updated;
}

export function examLockEnabled(exam: Exam): boolean {
  return exam.lockEnabled !== false;
}

export function examAllowedExits(exam: Exam): number {
  return exam.allowedExits ?? 1;
}

/** Exits recorded since the last manager unlock. */
export function activeViolationCount(exam: Exam): number {
  const since = exam.unlockedAt ? new Date(exam.unlockedAt).getTime() : 0;
  return (exam.violations ?? []).filter(v => new Date(v.at).getTime() > since).length;
}

export function saveExamDraft(token: string, answers: string[]) {
  updateExamByToken(token, ex => ex.candidateSubmittedAt ? ex : {
    ...ex,
    questions: ex.questions.map((q, i) => ({ ...q, answer: answers[i] ?? q.answer ?? "" })),
  });
}

/** Logs an exit; once exits exceed the allowance the exam locks and the current answers are submitted. */
export function recordExamViolation(token: string, type: ExamViolationType, answers: string[]): Exam | null {
  return updateExamByToken(token, ex => {
    if (ex.lockedAt || ex.candidateSubmittedAt) return ex;
    const now = new Date().toISOString();
    const next: Exam = { ...ex, violations: [...(ex.violations ?? []), { at: now, type }] };
    if (examLockEnabled(next) && activeViolationCount(next) > examAllowedExits(next)) {
      next.questions = ex.questions.map((q, i) => ({ ...q, answer: answers[i] ?? q.answer ?? "" }));
      next.lockedAt = now;
      next.candidateSubmittedAt = now;
    }
    return next;
  });
}

export function setLinkedEmployee(appId: string, employeeId: string, employeeCode?: string, byName?: string) {
  const now = new Date().toISOString();
  const milestone: CommLogEntry = {
    id: uid("comm-ms"),
    type: "milestone",
    label: `Onboarded as employee${employeeCode ? ` · ${employeeCode}` : ""}`,
    sentAt: now,
    sentByName: byName ?? "HR",
  };
  save(loadApplications().map(a => a.id !== appId ? a : {
    ...a,
    linkedEmployeeId: employeeId,
    linkedEmployeeCode: employeeCode,
    commLog: [...(a.commLog ?? []), milestone],
    updatedAt: now,
  }));
}

export function updateExamSettings(appId: string, examId: string, patch: { lockEnabled?: boolean; allowedExits?: number }) {
  save(loadApplications().map(a => a.id !== appId ? a : {
    ...a,
    exams: a.exams.map(ex => ex.id !== examId ? ex : {
      ...ex,
      ...(patch.lockEnabled !== undefined ? { lockEnabled: patch.lockEnabled } : {}),
      ...(patch.allowedExits !== undefined ? { allowedExits: Math.max(0, Math.floor(patch.allowedExits)) } : {}),
    }),
    updatedAt: new Date().toISOString(),
  }));
}

/** Reopens a locked exam. A timed exam's clock was paused while locked: the locked time is added back. */
export function unlockExam(appId: string, examId: string) {
  const now = Date.now();
  save(loadApplications().map(a => a.id !== appId ? a : {
    ...a,
    exams: a.exams.map(ex => ex.id !== examId ? ex : {
      ...ex,
      ...(ex.lockedAt ? { pausedMs: pausedMsAfterUnlock(ex, now) } : {}),
      lockedAt: undefined,
      candidateSubmittedAt: undefined,
      unlockedAt: new Date(now).toISOString(),
    }),
    updatedAt: new Date().toISOString(),
  }));
}

// ── Stats ────────────────────────────────────────────────────────────────────

export function applicationStats(apps: JobApplication[]) {
  return {
    total: apps.length,
    new: apps.filter(a => a.status === "New").length,
    underReview: apps.filter(a => a.status === "Under Review").length,
    interviewScheduled: apps.filter(a => a.status === "Interview Scheduled" || a.status === "Second Interview").length,
    interviewDone: apps.filter(a => a.status === "Interview Done").length,
    examScheduled: apps.filter(a => a.status === "Exam Scheduled").length,
    accepted: apps.filter(a => a.status === "Accepted").length,
    rejected: apps.filter(a => a.status === "Rejected").length,
  };
}
