// HR (/hr) tabs. Pure rules, tested in hr-tabs.test.ts.
// Keys are stable: notifications, attendance and the command palette link to `/hr?tab=<key>`;
// Recruitment adds `&application=<id>`.

export type HRTab = "employees" | "recruitment" | "approvals" | "office-schedule" | "holidays" | "announcements";

export type HRTabDef = { key: HRTab; label: string; description: string };

/** In display order: people first, then the review queue, then office settings and posts. */
export const HR_TABS: readonly HRTabDef[] = [
  { key: "employees",       label: "Employees",         description: "Everyone on the team. Open a person for their profile, documents and probation." },
  { key: "recruitment",     label: "Recruitment",       description: "Applications, interviews, exams and offers." },
  { key: "approvals",       label: "Approvals",         description: "Leave, excuse and HR letter requests waiting for a decision." },
  { key: "office-schedule", label: "Office & Schedule", description: "Where check-in is allowed, working hours and late-arrival deductions." },
  { key: "holidays",        label: "Holidays",          description: "Public holidays, their announcements and moved dates." },
  { key: "announcements",   label: "Announcements",     description: "Posts to everyone, a department or chosen people." },
];

/** Link to one HR tab, e.g. `/hr?tab=holidays`. */
export function hrTabHref(tab: HRTab): string {
  return `/hr?tab=${tab}`;
}

/** `?tab=` value → a known tab; unknown or missing falls back to Employees. */
export function parseHRTab(q: string | null | undefined): HRTab {
  return HR_TABS.find(t => t.key === q)?.key ?? "employees";
}

/**
 * Query string after switching to `tab`: keeps unrelated params and drops the open
 * application, which belongs to Recruitment.
 */
export function hrTabQuery(current: string, tab: HRTab): string {
  const params = new URLSearchParams(current);
  params.set("tab", tab);
  if (tab !== "recruitment") params.delete("application");
  return params.toString();
}
