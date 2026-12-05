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
  "bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300",
  "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
  "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300",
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
