// Settings › Projects in Market: how a submitted assessment is shown. Tested in project-submissions.test.ts.
import type { DailyTask, KnowledgeTaskData, ProjectAssessment, UnitRow } from "./crm-store";

/** Text fields in form order. The unit table is rendered separately as a table. */
const TEXT_FIELDS: [keyof ProjectAssessment, string][] = [
  ["projectType", "Project type"],
  ["companyName", "Company"],
  ["previousWork", "Previous projects / owner history"],
  ["location", "Location"],
  ["projectArea", "Project acres"],
  ["projectDetails", "Project details & facilities"],
  ["unitTypes", "Unit types"],                // legacy free text
  ["pricesAndAcres", "Prices & acres"],       // legacy free text
  ["paymentPlan", "Payment plan"],
  ["finishingType", "Finishing type"],
  ["construction", "Construction"],
  ["deliveryDate", "Delivery date"],
  ["maintenance", "Maintenance"],
  ["investorType", "Engineering consultant"],
  ["managementAndOperations", "Management & operations"],
  ["termsOfContract", "Terms of the operating contract"],
  ["sellingPoints", "Selling points"],
  ["weaknessPoints", "Weakness points"],
  ["additionalNotes", "Additional notes"],
];

/** Filled text fields as label/value pairs; empty and non-text values are skipped. */
export function assessmentFields(a: Partial<ProjectAssessment> | undefined): { label: string; value: string }[] {
  if (!a) return [];
  return TEXT_FIELDS
    .map(([k, label]) => ({ label, value: typeof a[k] === "string" ? (a[k] as string).trim() : "" }))
    .filter(f => f.value);
}

/** Unit rows that hold something (older submissions may have none or a non-array value). */
export function unitRows(a: Partial<ProjectAssessment> | undefined): UnitRow[] {
  const rows = a?.unitTable;
  if (!Array.isArray(rows)) return [];
  return rows.filter(r => r && (r.unitType || r.areaFrom || r.areaTo || r.area || r.startingPrice));
}

export type SubmissionFilter = { employee: string; from: string; to: string; q: string };

export function filterSubmissions(tasks: readonly DailyTask[], f: SubmissionFilter): DailyTask[] {
  const q = f.q.trim().toLowerCase();
  return tasks.filter(t => {
    if (f.employee !== "all" && t.employeeName !== f.employee) return false;
    if (f.from && t.date < f.from) return false;
    if (f.to && t.date > f.to) return false;
    if (!q) return true;
    const a = (t.data as KnowledgeTaskData | undefined)?.assessment;
    return [t.employeeName, a?.projectName, a?.companyName, a?.location].join(" ").toLowerCase().includes(q);
  });
}
