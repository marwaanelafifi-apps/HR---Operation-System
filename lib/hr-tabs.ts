// HR (/hr) tabs. Pure rules, tested in hr-tabs.test.ts.
// Keys are stable: notifications, attendance and the command palette link to `/hr?tab=<key>`;
// Recruitment adds `&application=<id>`.

export type HRTab = "employees" | "recruitment" | "approvals" | "office-schedule" | "holidays" | "announcements";

export type HRTabDef = { key: HRTab; label: string };

/** In display order: people first, then the review queue, then office settings and posts. */
export const HR_TABS: readonly HRTabDef[] = [
  { key: "employees",       label: "Employees" },
  { key: "recruitment",     label: "Recruitment" },
  { key: "approvals",       label: "Approvals" },
  { key: "office-schedule", label: "Office & Schedule" },
  { key: "holidays",        label: "Holidays" },
  { key: "announcements",   label: "Announcements" },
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
