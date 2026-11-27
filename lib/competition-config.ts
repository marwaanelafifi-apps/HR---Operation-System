// Competition leaderboard visibility config (admin-controlled).
// Admin toggles which cards appear on the Home page for sales users.
// When enabled, admin picks a duration: 7d / 14d / 30d / Always.
// Each card stays visible until its expiry time (or indefinitely for "forever").

export type CompetitionMetric =
  | "attendance"
  | "tasks"
  | "projects"
  | "leads"
  | "calls"
  | "requests"
  | "meetings"
  | "deals";

export const COMPETITION_METRICS: CompetitionMetric[] = [
  "attendance", "tasks", "projects", "leads", "calls", "requests", "meetings", "deals",
];

export const COMPETITION_LABELS: Record<CompetitionMetric, string> = {
  attendance: "Attendance",
  tasks: "Tasks",
  projects: "Projects in Market",
  leads: "Leads",
  calls: "Calls",
  requests: "Requests",
  meetings: "Meetings",
  deals: "Deals",
};

/** Available duration presets. "forever" = no expiry. */
export type CompetitionDuration = 7 | 14 | 30 | "forever";
export const DURATION_OPTIONS: { value: CompetitionDuration; label: string }[] = [
  { value: 7,         label: "7 days" },
  { value: 14,        label: "14 days" },
  { value: 30,        label: "30 days" },
  { value: "forever", label: "Always" },
];

/** Sentinel in storage that means "no expiry". */
export const FOREVER = "forever";

/** null = disabled, "forever" = no expiry, ISO string = expiry date. */
export type CompetitionExpiry = string | null;
export type CompetitionConfig = Record<CompetitionMetric, CompetitionExpiry>;

const DEFAULT: CompetitionConfig = {
  attendance: null, tasks: null, projects: null, leads: null,
  calls: null, requests: null, meetings: null, deals: null,
};

const KEY = "opshub_competition_config";
const EVENT = "opshub_competition_config_changed";

export function loadCompetitionConfig(): CompetitionConfig {
  if (typeof window === "undefined") return { ...DEFAULT };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT };
    return { ...DEFAULT, ...(JSON.parse(raw) as Partial<CompetitionConfig>) };
  } catch { return { ...DEFAULT }; }
}

export function saveCompetitionConfig(cfg: CompetitionConfig) {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY, JSON.stringify(cfg));
  window.dispatchEvent(new CustomEvent(EVENT));
}

/** Enable a metric for the given duration, or disable (duration = null). */
export function setCompetitionMetric(metric: CompetitionMetric, duration: CompetitionDuration | null) {
  const cfg = loadCompetitionConfig();
  let next: CompetitionExpiry;
  if (duration === null) next = null;
  else if (duration === "forever") next = FOREVER;
  else next = new Date(Date.now() + duration * 24 * 60 * 60 * 1000).toISOString();
  saveCompetitionConfig({ ...cfg, [metric]: next });
}

export function isMetricEffective(cfg: CompetitionConfig, metric: CompetitionMetric): boolean {
  const v = cfg[metric];
  if (!v) return false;
  if (v === FOREVER) return true;
  return new Date(v).getTime() > Date.now();
}

export function isForever(cfg: CompetitionConfig, metric: CompetitionMetric): boolean {
  return cfg[metric] === FOREVER;
}

export function competitionEnabledMap(cfg: CompetitionConfig): Record<CompetitionMetric, boolean> {
  const out = {} as Record<CompetitionMetric, boolean>;
  for (const m of COMPETITION_METRICS) out[m] = isMetricEffective(cfg, m);
  return out;
}

/** Days remaining, or null if "forever", or 0 when off / expired. */
export function daysRemaining(cfg: CompetitionConfig, metric: CompetitionMetric): number | null {
  const v = cfg[metric];
  if (!v) return 0;
  if (v === FOREVER) return null;
  const ms = new Date(v).getTime() - Date.now();
  if (ms <= 0) return 0;
  return Math.ceil(ms / (24 * 60 * 60 * 1000));
}

export function onCompetitionConfigChanged(cb: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;
  const handler = () => cb();
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}
