// Pure rules for CRM › Client Requests and the requests lists it shares with Team Pipeline.
// Tested in client-requests.test.ts.
import type { CRMRequest } from "./crm-store";

// ── Who sees which requests ──────────────────────────────────────────────────

/**
 * Everyone sees their own requests. A viewer who can open Team Pipeline (CEO / Owner, Sales
 * Manager) already sees the whole team's requests there, so they may see them here too.
 */
export function visibleRequests(all: CRMRequest[], viewerId: string, canSeeTeam: boolean): CRMRequest[] {
  return canSeeTeam ? all : all.filter(r => r.employeeId === viewerId);
}

// ── Daily target status (requests target is per person, per day) ─────────────

export type RequestTargetStatus = "On target" | "In progress" | "Missed target";

export const REQUEST_STATUSES: RequestTargetStatus[] = ["On target", "In progress", "Missed target"];

const dayKey = (employeeId: string, date: string) => `${employeeId}|${date}`;

/** Requests per person per day. */
export function requestsPerDay(requests: CRMRequest[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of requests) m.set(dayKey(r.employeeId, r.date), (m.get(dayKey(r.employeeId, r.date)) ?? 0) + 1);
  return m;
}

/** How a person's day went: target reached, still today, or a past day below target. */
export function dayTargetStatus(count: number, target: number, date: string, today: string): RequestTargetStatus {
  if (count >= target) return "On target";
  return date >= today ? "In progress" : "Missed target";
}

/** How many requests the person logged on the request's day. */
export function dayCountOf(r: CRMRequest, perDay: Map<string, number>): number {
  return perDay.get(dayKey(r.employeeId, r.date)) ?? 0;
}

/** The target status of the day a request belongs to. `perDay` must count every request of that person. */
export function requestTargetStatus(r: CRMRequest, perDay: Map<string, number>, target: number, today: string): RequestTargetStatus {
  return dayTargetStatus(dayCountOf(r, perDay), target, r.date, today);
}

/** Team view of today: how many of these people reached the target. */
export function peopleOnTarget(requests: CRMRequest[], peopleIds: string[], target: number, today: string): number {
  const perDay = requestsPerDay(requests);
  return peopleIds.filter(id => (perDay.get(dayKey(id, today)) ?? 0) >= target).length;
}

// ── Filter ──────────────────────────────────────────────────────────────────

export type RequestFilter = {
  q: string;
  status: RequestTargetStatus | "all";
  from: string;     // YYYY-MM-DD or ""
  to: string;       // YYYY-MM-DD or ""
  agentId: string;  // employee id or "all"
};

export const EMPTY_REQUEST_FILTER: RequestFilter = { q: "", status: "all", from: "", to: "", agentId: "all" };

/** True when any filter narrows the list (the salesperson filter is compared to `defaultAgent`). */
export function isFiltered(f: RequestFilter, defaultAgent = "all"): boolean {
  return f.q.trim() !== "" || f.status !== "all" || f.from !== "" || f.to !== "" || f.agentId !== defaultAgent;
}

const digits = (s: string) => s.replace(/\D/g, "");

/** Search text matches client, phone (digits only), salesperson, source, budget or feedback. */
export function matchesSearch(r: CRMRequest, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  const hay = [r.clientName, r.employeeName, r.leadSource, r.budget, r.feedback].join(" ").toLowerCase();
  if (hay.includes(needle)) return true;
  const d = digits(needle);
  return d.length >= 3 && digits(r.clientNumber).includes(d);
}

export function filterRequests(
  requests: CRMRequest[],
  f: RequestFilter,
  statusOf: (r: CRMRequest) => RequestTargetStatus,
): CRMRequest[] {
  return requests.filter(r =>
    (f.agentId === "all" || r.employeeId === f.agentId)
    && (!f.from || r.date >= f.from)
    && (!f.to || r.date <= f.to)
    && (f.status === "all" || statusOf(r) === f.status)
    && matchesSearch(r, f.q),
  );
}

// ── Sort ────────────────────────────────────────────────────────────────────

export type RequestSortKey = "date" | "agent" | "client" | "source" | "budget" | "status";
export type SortDir = "asc" | "desc";
export type RequestSort = { key: RequestSortKey; dir: SortDir };

export const DEFAULT_REQUEST_SORT: RequestSort = { key: "date", dir: "desc" };

/** Direction a column starts in when first clicked: newest / largest first for date and budget. */
export function firstDir(key: RequestSortKey): SortDir {
  return key === "date" || key === "budget" ? "desc" : "asc";
}

/** Clicking the active column flips it; another column starts in its natural direction. */
export function nextSort(current: RequestSort, key: RequestSortKey): RequestSort {
  return current.key === key ? { key, dir: current.dir === "asc" ? "desc" : "asc" } : { key, dir: firstDir(key) };
}

/**
 * Budget text → EGP, for sorting only. Understands "4M EGP", "EGP 2,500,000", "750K", "1.5 million".
 * Returns null when no number is present.
 */
export function parseBudget(text: string): number | null {
  const m = text.replace(/,/g, "").toLowerCase().match(/(\d+(?:\.\d+)?)\s*(m\b|mn\b|million|k\b|thousand|b\b|bn\b|billion)?/);
  if (!m) return null;
  const n = Number(m[1]);
  const unit = m[2] ?? "";
  if (/^(m|mn|million)$/.test(unit)) return n * 1e6;
  if (/^(k|thousand)$/.test(unit)) return n * 1e3;
  if (/^(b|bn|billion)$/.test(unit)) return n * 1e9;
  return n;
}

const STATUS_ORDER: Record<RequestTargetStatus, number> = { "Missed target": 0, "In progress": 1, "On target": 2 };

/**
 * Sorted copy. Ties fall back to newest first so the order is stable; requests without a
 * readable budget always go last when sorting by budget.
 */
export function sortRequests(
  requests: CRMRequest[],
  sort: RequestSort,
  statusOf: (r: CRMRequest) => RequestTargetStatus,
): CRMRequest[] {
  const sign = sort.dir === "asc" ? 1 : -1;
  const newest = (a: CRMRequest, b: CRMRequest) => b.date.localeCompare(a.date) || b.submittedAt.localeCompare(a.submittedAt);
  const text = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base" });

  return [...requests].sort((a, b) => {
    let c = 0;
    switch (sort.key) {
      case "date":   c = a.date.localeCompare(b.date) || a.submittedAt.localeCompare(b.submittedAt); break;
      case "agent":  c = text(a.employeeName, b.employeeName); break;
      case "client": c = text(a.clientName, b.clientName); break;
      case "source": c = text(a.leadSource, b.leadSource); break;
      case "status": c = STATUS_ORDER[statusOf(a)] - STATUS_ORDER[statusOf(b)]; break;
      case "budget": {
        const x = parseBudget(a.budget), y = parseBudget(b.budget);
        if (x === null || y === null) {
          if (x === null && y === null) return newest(a, b);
          return x === null ? 1 : -1; // unreadable budgets last, in both directions
        }
        c = x - y;
        break;
      }
    }
    return c !== 0 ? c * sign : newest(a, b);
  });
}

/** Groups an already sorted list by day, keeping the order of first appearance. */
export function groupByDate(requests: CRMRequest[]): { date: string; items: CRMRequest[] }[] {
  const out: { date: string; items: CRMRequest[] }[] = [];
  for (const r of requests) {
    const last = out[out.length - 1];
    if (last && last.date === r.date) last.items.push(r);
    else out.push({ date: r.date, items: [r] });
  }
  return out;
}
