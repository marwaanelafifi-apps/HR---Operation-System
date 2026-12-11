// Legacy URLs → their current home. Served by next.config.ts as HTTP redirects so they resolve
// before the app shell's route guard runs (the guard denies unknown routes, which used to show
// "No access" instead of following the page-level redirect()). The page files keep their
// redirect() as a fallback. Tested in legacy-redirects.test.ts.
/** `has` limits a redirect to URLs with that query value (Next.js matches in list order). */
export type LegacyRedirect = { source: string; destination: string; has?: { type: "query"; key: string; value: string }[] };

export const LEGACY_REDIRECTS: readonly LegacyRedirect[] = [
  { source: "/settings",            destination: "/hr?tab=office-schedule" },
  { source: "/employees",           destination: "/hr?tab=employees" },
  { source: "/employees/:id",       destination: "/profile?employeeId=:id" },
  { source: "/bookings",            destination: "/meetings" },
  { source: "/field-agents",        destination: "/client-lifecycle?tab=meetings" },
  { source: "/management/meetings", destination: "/client-lifecycle?tab=meetings" },
  { source: "/management/requests", destination: "/client-lifecycle?tab=requests" },
  { source: "/job-applications",    destination: "/hr?tab=recruitment" },
  { source: "/crm",                 destination: "/crm/tasks" },
  { source: "/crm/settings",        destination: "/admin?tab=task-rules" },
  // "HR & Attendance" became My Requests (Phase 6c). Attendance has its own page; the other tabs
  // keep their ?tab= (Next.js passes the query on), and ?tab=vacation still opens Leave.
  { source: "/requests/excuse",     destination: "/attendance", has: [{ type: "query", key: "tab", value: "attendance" }] },
  { source: "/requests/excuse",     destination: "/requests" },
];
