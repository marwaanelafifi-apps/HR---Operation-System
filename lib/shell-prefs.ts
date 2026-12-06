// Per-user shell preferences kept in this browser. Storage can be unavailable (private mode,
// quota, blocked by policy), so every access is wrapped; failures fall back to the default.

const COLLAPSED_KEY = "opshub_sidebar_collapsed";

function keyFor(employeeId: string): string {
  return `${COLLAPSED_KEY}:${employeeId || "guest"}`;
}

export function loadSidebarCollapsed(employeeId: string): boolean {
  try {
    return localStorage.getItem(keyFor(employeeId)) === "1";
  } catch {
    return false;
  }
}

export function saveSidebarCollapsed(employeeId: string, collapsed: boolean): void {
  try {
    localStorage.setItem(keyFor(employeeId), collapsed ? "1" : "0");
  } catch {
    /* storage unavailable: the choice lasts for this page view only */
  }
}
