// Per-user shell preferences kept in this browser. Storage can be unavailable (private mode,
// quota, blocked by policy), so every access is wrapped; failures fall back to the default.
//
// Keys:
//   opshub_sidebar_collapsed:<employeeId>  "1" | "0"
//   opshub_theme:<employeeId>              "dark" | "light"

const COLLAPSED_KEY = "opshub_sidebar_collapsed";
const THEME_KEY = "opshub_theme";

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

function themeKeyFor(employeeId: string): string {
  return `${THEME_KEY}:${employeeId || "guest"}`;
}

/** Returns true when the user's saved theme is dark; defaults to false (light). */
export function loadTheme(employeeId: string): boolean {
  try {
    return localStorage.getItem(themeKeyFor(employeeId)) === "dark";
  } catch {
    return false;
  }
}

export function saveTheme(employeeId: string, dark: boolean): void {
  try {
    localStorage.setItem(themeKeyFor(employeeId), dark ? "dark" : "light");
  } catch {
    /* storage unavailable: the choice lasts for this page view only */
  }
}
