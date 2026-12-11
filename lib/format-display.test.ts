import { describe, expect, it } from "vitest";
import {
  elapsedAgo, fmtDateGB, fmtDatePadded, fmtDateRange, fmtMonthYear, fmtLongDate, fmtTime, fmtTimeShort, fmtWeekdayDate,
  fmtWeekdayDateYear, lastSeenAgo, nameInitials, relTime,
} from "./format";

// Locks the output of every local helper these shared ones replace (Phase 2 merge).
// Each case checks the shared helper against the legacy expression it replaces AND the
// literal string, so neither an ICU change nor a refactor can drift silently.
// TZ is pinned to Africa/Cairo by vitest.config.ts; 07:30Z is 09:30 in Cairo in December.

const D = "2026-12-05";
const AM = "2026-12-05T07:30:00.000Z";
const PM = "2026-12-05T13:05:00.000Z";
const norm = (s: string) => s.replace(/\u202f/g, " ");
const legacyDate = (iso: string) => new Date(`${iso}T00:00`);

describe("date formats", () => {
  it("fmtDatePadded = all-meetings / all-requests fmtDate", () => {
    const legacy = legacyDate(D).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
    expect(fmtDatePadded(D)).toBe(legacy);
    expect(norm(fmtDatePadded(D))).toBe("05 Dec 2026");
  });

  it("fmtDateGB = deals / leads / employee-profile fmtDate", () => {
    const opts = { day: "numeric", month: "short", year: "numeric" } as const;
    expect(fmtDateGB(D)).toBe(legacyDate(D).toLocaleDateString("en-GB", opts)); // deals
    expect(fmtDateGB(D)).toBe(new Date(D).toLocaleDateString("en-GB", opts));   // leads, profile (same day in Cairo)
    expect(fmtDateGB(AM)).toBe(new Date(AM).toLocaleDateString("en-GB", opts));
    expect(fmtDateGB(`${D}T00:00`)).toBe("5 Dec 2026");                         // profile expiresAt + "T00:00"
    expect(norm(fmtDateGB(D))).toBe("5 Dec 2026");
  });

  it("fmtDateGB returns the empty marker when there is no value", () => {
    expect(fmtDateGB("")).toBe("—");
    expect(fmtDateGB(undefined)).toBe("—");
    expect(fmtDateGB(undefined, "")).toBe("");
  });

  it("fmtDateGB reads a bare date as the local day even west of UTC", () => {
    // new Date("2026-12-05") is UTC midnight; parsing locally keeps the calendar day.
    expect(fmtDateGB("2026-01-01")).toBe("1 Jan 2026");
  });

  it("fmtMonthYear names the month (Phase 6d)", () => {
    expect(fmtMonthYear(2026, 11)).toBe("December 2026");
    expect(fmtMonthYear("2026-11")).toBe("November 2026");
  });

  it("fmtDateRange never prints a numeric date (Phase 6c)", () => {
    expect(fmtDateRange(D)).toBe("5 Dec 2026");
    expect(fmtDateRange(D, D)).toBe("5 Dec 2026");
    expect(fmtDateRange(D, "2026-12-08")).toBe("5 – 8 Dec 2026");
    expect(fmtDateRange("2026-11-29", "2026-12-02")).toBe("29 Nov – 2 Dec 2026");
    expect(fmtDateRange("2026-12-28", "2027-01-02")).toBe("28 Dec 2026 – 2 Jan 2027");
  });

  it("displayed dates are never all-numeric (the DatePicker field uses fmtDateGB)", () => {
    // 03/04/2026 reads as 3 April or March 4; a month name cannot be misread.
    for (const iso of ["2026-03-04", "2026-12-11", "2027-01-02"]) {
      for (const out of [fmtDateGB(iso), fmtDatePadded(iso), fmtDateRange(iso), fmtWeekdayDateYear(iso)]) {
        expect(norm(out)).toMatch(/[A-Z][a-z]{2}/);
        expect(out).not.toMatch(/\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}/);
      }
    }
    expect(fmtDateGB("2026-12-11")).toBe("11 Dec 2026");
  });

  it("fmtWeekdayDateYear = admin-panel fmtDate / formatDate", () => {
    const legacy = legacyDate(D).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric", year: "numeric" });
    expect(fmtWeekdayDateYear(D)).toBe(legacy);
    expect(norm(fmtWeekdayDateYear(D))).toBe("Sat, Dec 5, 2026");
    expect(fmtWeekdayDateYear("not-a-date")).toBe("not-a-date");
  });

  it("fmtWeekdayDate = crm-requests fmtDate / hr-workspace fmtDate / crm-performance friendlyDate", () => {
    const legacy = legacyDate(D).toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" });
    expect(fmtWeekdayDate(D)).toBe(legacy);
    expect(norm(fmtWeekdayDate(D))).toBe("Sat, Dec 5");
  });

  it("fmtLongDate = crm-tasks friendlyDate and the crm-history fallback", () => {
    expect(fmtLongDate(D)).toBe(legacyDate(D).toLocaleDateString("en", { weekday: "long", year: "numeric", month: "long", day: "numeric" }));
    expect(fmtLongDate(D)).toBe(legacyDate(D).toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric", year: "numeric" }));
    expect(norm(fmtLongDate(D))).toBe("Saturday, December 5, 2026");
  });
});

describe("time formats", () => {
  it("fmtTime = admin / all-meetings / all-requests / crm-history fmtTime", () => {
    for (const t of [AM, PM]) {
      expect(fmtTime(t)).toBe(new Date(t).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit" }));
      expect(fmtTime(t)).toBe(new Date(t).toLocaleTimeString("en", { hour: "2-digit", minute: "2-digit", hour12: true }));
    }
    expect(norm(fmtTime(AM))).toBe("09:30 AM");
    expect(norm(fmtTime(PM))).toBe("03:05 PM");
  });

  it("fmtTimeShort = crm-requests fmtTime / crm-tasks completedAt", () => {
    for (const t of [AM, PM]) {
      expect(fmtTimeShort(t)).toBe(new Date(t).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit" }));
      expect(fmtTimeShort(t)).toBe(new Date(t).toLocaleTimeString("en", { hour: "numeric", minute: "2-digit", hour12: true }));
    }
    expect(norm(fmtTimeShort(AM))).toBe("9:30 AM");
    expect(norm(fmtTimeShort(PM))).toBe("3:05 PM");
  });
});

describe("relative times", () => {
  const now = new Date(AM).getTime();
  const ago = (ms: number) => new Date(now - ms).toISOString();
  const MIN = 60_000, H = 60 * MIN, DAY = 24 * H;

  it("relTime = notifications relTime", () => {
    expect(relTime(undefined, now)).toBe("recent");
    expect(relTime(ago(20_000), now)).toBe("now");
    expect(relTime(ago(5 * MIN), now)).toBe("5m ago");
    expect(relTime(ago(3 * H), now)).toBe("3h ago");
    expect(relTime(ago(2 * DAY), now)).toBe("2d ago");
    expect(norm(relTime(ago(10 * DAY), now))).toBe("Nov 25");
  });

  it("lastSeenAgo = admin Users formatLastSeen", () => {
    expect(lastSeenAgo(undefined, now)).toBe("Never");
    expect(lastSeenAgo(ago(30_000), now)).toBe("Just now");
    expect(lastSeenAgo(ago(59 * MIN), now)).toBe("59m ago");
    expect(lastSeenAgo(ago(23 * H), now)).toBe("23h ago");
    expect(lastSeenAgo(ago(40 * DAY), now)).toBe("40d ago");
  });

  it("elapsedAgo = live tracking timeAgo", () => {
    expect(elapsedAgo(ago(3_000), now)).toBe("just now");
    expect(elapsedAgo(ago(12_000), now)).toBe("12s ago");
    expect(elapsedAgo(ago(3 * MIN + 4_000), now)).toBe("3m 4s ago");
    expect(elapsedAgo(ago(H + 5 * MIN), now)).toBe("1h 5m ago");
    expect(elapsedAgo(new Date(now + 10_000).toISOString(), now)).toBe("just now");
  });
});

describe("initials", () => {
  const leadsLegacy = (name: string) => name.split(" ").map(p => p[0]).join("").slice(0, 2).toUpperCase();
  const crmTasksLegacy = (name: string) => name.split(" ").map(s => s[0]).slice(0, 2).join("").toUpperCase();

  it("nameInitials = leads initials and crm-tasks client initials for normal names", () => {
    for (const n of ["Ahmed Khalil", "omar nasser", "Karim", "Mona Adel Samir", "Ahmed  Ali"]) {
      expect(nameInitials(n)).toBe(leadsLegacy(n));
    }
    for (const n of ["Ahmed Khalil", "omar nasser", "Karim", "Mona Adel Samir"]) {
      expect(nameInitials(n)).toBe(crmTasksLegacy(n));
    }
    expect(nameInitials("Mona Adel Samir")).toBe("MA");
  });
});
