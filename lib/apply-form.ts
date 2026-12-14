// Job application form (public /apply/[token]): steps, per-step validation and the review summary.
// Pure; the page keeps the uploads and calls submitApplication() from lib/job-applications-store.ts.

import type { MaritalStatus, MilitaryStatus, WorkExperience } from "@/lib/job-applications-store";

export const MAX_FILE_SIZE = 5 * 1024 * 1024;   // CV
export const MAX_PHOTO_SIZE = 2 * 1024 * 1024;  // personal photo, ID front / back
export const MAX_WORK_ENTRIES = 3;
/** Fields the candidate may leave empty (Phase 8 A2: Grade / GPA and hobbies became optional). */
export const OPTIONAL_APPLY_FIELDS: readonly ApplyFieldKey[] = ["gpa", "hobbies"];

export const QUALIFICATIONS = ["Diploma", "Bachelor", "Master", "PhD", "Other"];
export const HOW_HEARD = ["LinkedIn", "Facebook", "Instagram", "Website", "Friend / Referral", "Other"];
export const MARITAL_OPTIONS: MaritalStatus[] = ["Single", "Married", "Divorced"];
export const MILITARY_OPTIONS: MilitaryStatus[] = ["Completed", "Exempted", "Postponed", "Currently Serving", "Not Applicable"];
/** Stored value → label. "0" is a fresh graduate (submitted as "Fresh"). */
export const EXPERIENCE_OPTIONS: { value: string; label: string }[] = [
  { value: "0", label: "Fresh graduate" },
  { value: "1", label: "1 year" },
  { value: "2", label: "2 years" },
  { value: "3", label: "3 years" },
  { value: "4", label: "4 years" },
  { value: "5", label: "5 years" },
  { value: "6", label: "6–8 years" },
  { value: "9", label: "9–10 years" },
  { value: "11", label: "More than 10 years" },
];

export type ApplyForm = {
  fullName: string;
  email: string;
  phone: string;
  birthDate: string;
  gender: "Male" | "Female" | "";
  maritalStatus: MaritalStatus | "";
  militaryStatus: MilitaryStatus | "";
  address: string;
  jobTitle: string;
  yearsOfExperience: string;
  isFreelance: boolean;
  qualification: string;
  university: string;
  gpa: string;
  certificates: string;
  howDidYouHear: string;
};

export const EMPTY_APPLY_FORM: ApplyForm = {
  fullName: "", email: "", phone: "", birthDate: "",
  gender: "", maritalStatus: "", militaryStatus: "", address: "", jobTitle: "",
  yearsOfExperience: "", isFreelance: false, qualification: "",
  university: "", gpa: "", certificates: "", howDidYouHear: "",
};

export const EMPTY_WORK: WorkExperience = { companyName: "", jobTitle: "", from: "", to: "", responsibilities: "" };

/** Everything the steps check: the form plus what lives outside it (uploads, hobbies, jobs). */
export type ApplyDraft = {
  form: ApplyForm;
  hobbies: string[];
  work: WorkExperience[];
  photo: boolean;
  idFront: boolean;
  idBack: boolean;
  cv: boolean;
};

export type ApplyFieldKey = keyof ApplyForm | "photo" | "idFront" | "idBack" | "cv" | "hobbies" | "work";
export type ApplyErrors = Partial<Record<ApplyFieldKey, string>>;

export const APPLY_STEPS = [
  { key: "personal", title: "About you" },
  { key: "experience", title: "Experience" },
  { key: "education", title: "Education" },
  { key: "documents", title: "Documents" },
  { key: "review", title: "Review" },
] as const;
export type ApplyStepKey = (typeof APPLY_STEPS)[number]["key"];

/** Field order inside each step (also the order errors are announced and focused in). */
export const STEP_FIELDS: Record<ApplyStepKey, ApplyFieldKey[]> = {
  personal: ["photo", "fullName", "email", "phone", "birthDate", "gender", "maritalStatus", "militaryStatus", "address"],
  experience: ["jobTitle", "yearsOfExperience", "work"],
  education: ["qualification", "university", "gpa", "certificates", "hobbies", "howDidYouHear"],
  documents: ["idFront", "idBack", "cv"],
  review: [],
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isFreshGraduate(form: Pick<ApplyForm, "yearsOfExperience">): boolean {
  return form.yearsOfExperience === "0" || form.yearsOfExperience.toLowerCase() === "fresh";
}

/** A work entry counts once anything is typed in it; a counted entry must be complete. */
export function workEntryStarted(w: WorkExperience): boolean {
  return Boolean(w.companyName.trim() || w.jobTitle.trim() || w.from || w.to || w.responsibilities.trim());
}
export function workEntryComplete(w: WorkExperience): boolean {
  return Boolean(w.companyName.trim() && w.jobTitle.trim() && w.from && w.to && w.responsibilities.trim());
}

/** Years offered for a job's start / end month: this year back 50 years, newest first. */
export function workYears(now = new Date()): number[] {
  const y = now.getFullYear();
  return Array.from({ length: 51 }, (_, i) => y - i);
}

/** Month + year pickers → "YYYY-MM", or "" until both are chosen. */
export function monthValue(month: string, year: string): string {
  const m = Number(month), y = Number(year);
  if (!m || !y || m < 1 || m > 12) return "";
  return `${y}-${String(m).padStart(2, "0")}`;
}

/** A finished job must not end before it starts ("YYYY-MM" compares as text). */
export function workDatesInOrder(w: Pick<WorkExperience, "from" | "to">): boolean {
  if (!w.from || !w.to || w.to === "Present") return true;
  return w.to >= w.from;
}

export function validateApplyStep(step: ApplyStepKey, d: ApplyDraft): ApplyErrors {
  const f = d.form;
  const e: ApplyErrors = {};
  const need = (key: keyof ApplyForm, msg: string) => { if (!String(f[key]).trim()) e[key] = msg; };
  if (step === "personal") {
    if (!d.photo) e.photo = "Add a photo of yourself.";
    need("fullName", "Enter your full name.");
    if (!f.email.trim()) e.email = "Enter your email address.";
    else if (!EMAIL_RE.test(f.email.trim())) e.email = "Enter an email like name@example.com.";
    if (!f.phone.trim()) e.phone = "Enter your phone number.";
    else if (f.phone.replace(/\D/g, "").length < 8) e.phone = "Enter a phone number with at least 8 digits.";
    need("birthDate", "Enter your date of birth.");
    need("gender", "Choose your gender.");
    need("maritalStatus", "Choose your marital status.");
    if (f.gender === "Male") need("militaryStatus", "Choose your military service status.");
    need("address", "Enter your address.");
  }
  if (step === "experience") {
    need("jobTitle", "Enter the position you are applying for.");
    need("yearsOfExperience", "Choose your years of experience.");
    const started = d.work.filter(workEntryStarted);
    if (started.some(w => !workEntryComplete(w))) e.work = "Fill in every field of each job you added, or remove it.";
    else if (started.some(w => !workDatesInOrder(w))) e.work = "A job's end month can't be before its start month.";
    else if (!isFreshGraduate(f) && started.length === 0) e.work = "Add at least one job. Fresh graduates can skip this.";
  }
  if (step === "education") {
    need("qualification", "Choose your highest qualification.");
    need("university", "Enter your university or institute.");
    need("certificates", "List your certificates or courses, or write \"None\".");
    need("howDidYouHear", "Tell us how you heard about this job.");
  }
  if (step === "documents") {
    if (!d.idFront) e.idFront = "Add a photo of the front of your national ID.";
    if (!d.idBack) e.idBack = "Add a photo of the back of your national ID.";
    if (!d.cv) e.cv = "Add your CV.";
  }
  return e;
}

/** The first step (in order) that still has errors, or null when everything is ready to send. */
export function firstInvalidStep(d: ApplyDraft): ApplyStepKey | null {
  for (const s of APPLY_STEPS) {
    if (Object.keys(validateApplyStep(s.key, d)).length) return s.key;
  }
  return null;
}

/** Errors in field order, for the step's summary and focus. */
export function orderedErrors(step: ApplyStepKey, errors: ApplyErrors): [ApplyFieldKey, string][] {
  return STEP_FIELDS[step].filter(k => errors[k]).map(k => [k, errors[k] as string]);
}

export function experienceLabel(value: string): string {
  return EXPERIENCE_OPTIONS.find(o => o.value === value)?.label ?? value;
}

/** Years of experience in the store's shape. */
export function experienceValue(form: Pick<ApplyForm, "yearsOfExperience">): number | "Fresh" {
  if (isFreshGraduate(form)) return "Fresh";
  const n = parseInt(form.yearsOfExperience, 10);
  return Number.isNaN(n) ? "Fresh" : n;
}

/** Upload size check with the limit in the message. */
export function fileSizeError(size: number, max: number, what: string): string | null {
  if (size <= max) return null;
  return `${what} is ${fmtFileSize(size)}. The limit is ${fmtFileSize(max)}.`;
}

export function fmtFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, "")} MB`;
}

/** The candidate's reference number: the last 8 characters of the application id. */
export function applicationReference(id: string): string {
  return id.slice(-8).toUpperCase();
}

/** Day / month / year pickers → YYYY-MM-DD, or "" while incomplete or not a real date (31 Feb). */
export function birthDateISO(day: string, month: string, year: string): string {
  const d = Number(day), m = Number(month), y = Number(year);
  if (!d || !m || !y) return "";
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return "";
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** Years a candidate can be born in: 16 to 70 years before this year, newest first. */
export function birthYears(now = new Date()): number[] {
  const y = now.getFullYear();
  return Array.from({ length: 55 }, (_, i) => y - 16 - i);
}
