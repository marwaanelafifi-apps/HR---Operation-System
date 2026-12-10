// Legacy URLs → their current home. Served by next.config.ts as HTTP redirects so they resolve
// before the app shell's route guard runs (the guard denies unknown routes, which used to show
// "No access" instead of following the page-level redirect()). The page files keep their
// redirect() as a fallback. Tested in legacy-redirects.test.ts.
export type LegacyRedirect = { source: string; destination: string };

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
];
