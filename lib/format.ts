// Shared formatting and date utilities used across components.

// ── Calendar dates ───────────────────────────────────────────────────────────
// A calendar date ("YYYY-MM-DD") is always the user's LOCAL date (Cairo for this team).
// Never derive one with `toISOString().slice(0, 10)`: that is the UTC date, which is
// still "yesterday" between 00:00 and 02:59/03:00 in Egypt.

/** Local calendar date of `d` as `YYYY-MM-DD`. */
export function localDateISO(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Today (local) as `YYYY-MM-DD`. */
export function todayISO(): string {
  return localDateISO(new Date());
}

/** Parses `YYYY-MM-DD` as local midnight (not UTC midnight). */
export function parseLocalDate(iso: string): Date {
  return new Date(`${iso}T00:00`);
}

/** `from` (local `YYYY-MM-DD`, default today) plus `days` calendar days, as `YYYY-MM-DD`. */
export function addDaysISO(days: number, from?: string): string {
  const d = from ? parseLocalDate(from) : new Date();
  d.setDate(d.getDate() + days);
  return localDateISO(d);
}

/** `from` (local `YYYY-MM-DD`, default today) plus `months` calendar months, as `YYYY-MM-DD`. */
export function addMonthsISO(months: number, from?: string): string {
  const d = from ? parseLocalDate(from) : new Date();
  d.setMonth(d.getMonth() + months);
  return localDateISO(d);
}

export function isoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

/** "Today" / "Tomorrow" / "Yesterday" / short locale date. */
export function friendlyDate(iso: string): string {
  const d = new Date(`${iso}T00:00`);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  return d.toLocaleDateString("en", {
    month: "short",
    day: "numeric",
    year: diff < -180 || diff > 180 ? "numeric" : undefined,
  });
}

// ── Display formats ──────────────────────────────────────────────────────────
// One named helper per format the UI already uses; the examples are for Sat 5 Dec 2026, 09:30.
// Pick the one whose output a screen already shows — they are not interchangeable.

/** A `YYYY-MM-DD` date as local midnight; any other value (an ISO date-time) as given. */
function parseDateValue(value: string): Date {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? parseLocalDate(value) : new Date(value);
}

/** `YYYY-MM-DD` → "05 Dec 2026" (two-digit day). */
export function fmtDatePadded(iso: string): string {
  return parseLocalDate(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

/**
 * Two `YYYY-MM-DD` days → "5 Dec 2026" (same day), "5 – 8 Dec 2026", "28 Dec 2026 – 2 Jan 2027".
 * Never numeric, so it cannot be read as month/day.
 */
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "December 2026" (month 0-indexed). Also takes a "YYYY-MM" string. */
export function fmtMonthYear(year: number | string, month?: number): string {
  if (typeof year === "string") { const [y, m] = year.split("-").map(Number); return `${MONTH_NAMES[m - 1]} ${y}`; }
  return `${MONTH_NAMES[month ?? 0]} ${year}`;
}

export function fmtDateRange(from: string, to?: string): string {
  if (!to || to === from) return fmtDateGB(from);
  const a = parseLocalDate(from), b = parseLocalDate(to);
  if (a.getFullYear() !== b.getFullYear()) return `${fmtDateGB(from)} – ${fmtDateGB(to)}`;
  const day = (d: Date, opts: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-GB", opts);
  if (a.getMonth() === b.getMonth()) return `${a.getDate()} – ${fmtDateGB(to)}`;
  return `${day(a, { day: "numeric", month: "short" })} – ${fmtDateGB(to)}`;
}

/** `YYYY-MM-DD` or ISO date-time → "5 Dec 2026"; `empty` (default "—") when there is no value. */
export function fmtDateGB(value: string | null | undefined, empty = "—"): string {
  if (!value) return empty;
  return parseDateValue(value).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

/** `YYYY-MM-DD` → "Sat, Dec 5, 2026"; an unparsable value is returned unchanged. */
export function fmtWeekdayDateYear(iso: string): string {
  const d = parseLocalDate(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
}

/** `YYYY-MM-DD` → "Sat, Dec 5". */
export function fmtWeekdayDate(iso: string): string {
  return parseLocalDate(iso).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" });
}

/** `YYYY-MM-DD` → "Saturday, December 5, 2026". */
export function fmtLongDate(iso: string): string {
  return parseLocalDate(iso).toLocaleDateString("en", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
}

/** ISO date-time → "09:30 AM" (two-digit hour). */
export function fmtTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" });
}

/** ISO date-time → "9:30 AM". */
export function fmtTimeShort(iso: string): string {
  return new Date(iso).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" });
}

// ── Relative times ───────────────────────────────────────────────────────────

/** Notification age: "now" / "5m ago" / "3h ago" / "2d ago", then "Dec 5" after a week; "recent" when unknown. */
export function relTime(iso: string | undefined, now: number = Date.now()): string {
  if (!iso) return "recent";
  const d = new Date(iso);
  const m = Math.floor((now - d.getTime()) / 60000);
  if (m < 1) return "now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.floor(h / 24);
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString("en", { month: "short", day: "numeric" });
}

/** Last-seen age: "Never" / "Just now" / "5m ago" / "3h ago" / "12d ago" (no upper cap). */
export function lastSeenAgo(iso: string | undefined, now: number = Date.now()): string {
  if (!iso) return "Never";
  const mins = Math.floor((now - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

/** Live-tracking age with seconds: "just now" / "12s ago" / "3m 4s ago" / "1h 5m ago". */
export function elapsedAgo(iso: string, now: number = Date.now()): string {
  const secs = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000));
  if (secs < 5) return "just now";
  if (secs < 60) return `${secs}s ago`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m ${secs % 60}s ago`;
  return `${Math.floor(mins / 60)}h ${mins % 60}m ago`;
}

/** HH:MM 24-h string → "H:MM AM/PM" */
export function timeLabel(t: string): string {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = ((h + 11) % 12) + 1;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}

/** Compact EGP amount: "1.5M EGP" / "250K EGP" / "12,345 EGP". */
export function fmtEGP(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M EGP`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K EGP`;
  return `${n.toLocaleString()} EGP`;
}

/** Full EGP amount with locale comma separators. */
export function fmtEGPFull(n: number): string {
  return n.toLocaleString("en-EG") + " EGP";
}

const AVATAR_COLORS = [
  "bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300",
  "bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300",
  "bg-brand-100 text-brand-700 dark:bg-brand-900 dark:text-brand-300",
  "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
  "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  "bg-brand-100 text-brand-700 dark:bg-brand-900 dark:text-brand-300",
  "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-300",
];

export function nameInitials(name: string): string {
  return name.split(/\s+/).map(w => w[0] ?? "").filter(Boolean).slice(0, 2).join("").toUpperCase();
}

/** Deterministic avatar background class derived from the full name string. */
export function avatarBg(name: string): string {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

/** Normalises a phone number for wa.me / api.whatsapp.com (Egyptian local numbers get the 20 prefix).
 *  Returns null when there are no digits. */
export function toWhatsAppNumber(phone: string | undefined | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("00")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return "20" + digits.slice(1);
  if (digits.length === 10 && digits.startsWith("1")) return "20" + digits;
  return digits;
}

/** Masks a phone number for roles that may not see contact details: keeps the first 4 and
 *  last 3 digits ("0115•••••076"). The bullet count is fixed so the length is not revealed. */
export function maskPhone(phone: string | undefined | null): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.length < 8) return "•••••" + digits.slice(-2);
  return `${digits.slice(0, 4)}•••••${digits.slice(-3)}`;
}
