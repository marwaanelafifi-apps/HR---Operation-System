// Which notifications an employee has marked as read. Shared by the top-bar bell and the
// /notifications page so both stay in sync. Storage key unchanged: `opshub_notif_read_<employeeId>`.

const keyFor = (employeeId: string) => `opshub_notif_read_${employeeId}`;
const EVENT = "opshub_notif_read_changed";

export function loadReadIds(employeeId: string): Set<string> {
  if (typeof window === "undefined" || !employeeId) return new Set();
  try {
    const raw = localStorage.getItem(keyFor(employeeId));
    return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
  } catch { return new Set(); }
}

export function saveReadIds(employeeId: string, ids: Set<string>): void {
  if (typeof window === "undefined" || !employeeId) return;
  try { localStorage.setItem(keyFor(employeeId), JSON.stringify([...ids])); } catch { /* storage unavailable */ }
  window.dispatchEvent(new CustomEvent(EVENT));
}

export function onReadIdsChanged(cb: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}
