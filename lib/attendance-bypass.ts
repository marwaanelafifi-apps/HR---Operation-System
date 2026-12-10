// Settings › Locks › Attendance: who may check in from anywhere. Tested in attendance-bypass.test.ts.
// The store (lib/office-location.ts, loadUnlocks/saveUnlocks) is a map employeeId → boolean;
// people without an entry fall back to the demo defaults, then to "not bypassed".

type Person = { id: string; name: string; role: string; department?: string; status: string };
export type BypassRow = { id: string; name: string; role: string; department: string; bypass: boolean };

export function bypassRows(people: readonly Person[], saved: Record<string, boolean>, defaults: Record<string, boolean> = {}): BypassRow[] {
  return people
    .filter(p => p.status !== "Inactive")
    .map(p => ({ id: p.id, name: p.name, role: p.role, department: p.department ?? "", bypass: saved[p.id] ?? defaults[p.id] ?? false }))
    .sort((a, b) => Number(b.bypass) - Number(a.bypass) || a.name.localeCompare(b.name));
}

/** Map to persist: every listed person, so later default changes never flip a decision. */
export function withBypass(rows: readonly BypassRow[], id: string, on: boolean): Record<string, boolean> {
  return Object.fromEntries(rows.map(r => [r.id, r.id === id ? on : r.bypass]));
}

export function matchesPerson(r: BypassRow, q: string): boolean {
  const s = q.trim().toLowerCase();
  return !s || [r.name, r.role, r.department].join(" ").toLowerCase().includes(s);
}
