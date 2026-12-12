// Candidate-facing application status (public /apply/status). Wording only: no internal notes,
// interviewer names, scores or rejection reasons ever leave this module.

import type { ApplicationStatus, JobApplication } from "@/lib/job-applications-store";
import { applicationReference } from "@/lib/apply-form";

export type CandidateTone = "info" | "progress" | "success" | "neutral";

export const CANDIDATE_STEPS = [
  "Received",
  "Under review",
  "Interview or assessment",
  "Decision pending",
  "Decision",
] as const;

export const CANDIDATE_STATUS: Record<ApplicationStatus, { label: string; desc: string; step: 1 | 2 | 3 | 4 | 5; tone: CandidateTone }> = {
  "New": { label: "Application received", desc: "We have your application. Our team will start reviewing it soon.", step: 1, tone: "info" },
  "Under Review": { label: "Under review", desc: "Our team is reviewing your application. We will contact you on WhatsApp or by phone.", step: 2, tone: "progress" },
  "Interview Scheduled": { label: "Interview arranged", desc: "An interview has been arranged. Check your WhatsApp messages for the date, time and place.", step: 3, tone: "progress" },
  "Second Interview": { label: "Follow-up interview arranged", desc: "You have been invited to a follow-up interview. Check your WhatsApp messages for the details.", step: 3, tone: "progress" },
  "Exam Scheduled": { label: "Assessment arranged", desc: "An online assessment has been arranged. The link and instructions were sent to you on WhatsApp.", step: 3, tone: "progress" },
  "Interview Done": { label: "Interview completed", desc: "Thank you for your time. The team is making a decision and will contact you either way.", step: 4, tone: "progress" },
  "Accepted": { label: "Offer made", desc: "Congratulations! We would like to offer you the position. Our HR team will contact you with the details.", step: 5, tone: "success" },
  "Rejected": { label: "Not moving forward", desc: "Thank you for applying. We have decided to continue with other candidates this time. You are welcome to apply for future openings.", step: 5, tone: "neutral" },
};

export type CandidateView = {
  name: string;
  jobTitle: string;
  reference: string;
  submittedAt?: string;
  status: ApplicationStatus;
};

/** Finds an application by reference number, full id or email (case and spaces ignored). */
export function findApplication(apps: JobApplication[], query: string): CandidateView | null {
  const q = query.trim();
  if (!q) return null;
  const upper = q.toUpperCase();
  const lower = q.toLowerCase();
  const found = apps.find(a => applicationReference(a.id) === upper || a.id === q || a.email?.toLowerCase() === lower);
  if (!found) return null;
  return { name: found.fullName, jobTitle: found.jobTitle, reference: applicationReference(found.id), submittedAt: found.submittedAt, status: found.status };
}

/** Each tracker step's state for a status: done, current or upcoming. */
export function stepStates(status: ApplicationStatus): ("done" | "current" | "upcoming")[] {
  const at = CANDIDATE_STATUS[status].step;
  return CANDIDATE_STEPS.map((_, i) => (i + 1 < at ? "done" : i + 1 === at ? (at === 5 ? "done" : "current") : "upcoming"));
}
