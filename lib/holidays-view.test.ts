import { describe, expect, it } from "vitest";
import type { HolidayNotice, PublicHoliday } from "./work-schedule";
import { defaultHolidayYear, holidayRows, holidayYears, noticesDue, whenLabel } from "./holidays-view";

const now = new Date("2026-12-11T12:00:00");
const h = (date: string, name = "H"): PublicHoliday => ({ date, name, kind: "civil" });
const list = [h("2026-12-25", "Christmas"), h("2026-12-12", "Soon"), h("2026-01-07", "Past"), h("2027-01-07", "Next year")];
const notices: HolidayNotice[] = [{ id: "n1", holidayDate: "2026-12-25", holidayName: "Christmas", sentAt: "x", sentById: "k", sentByName: "Karim" }];

describe("holidays view", () => {
  it("lists years and opens on the year of the next holiday", () => {
    expect(holidayYears(list)).toEqual(["2026", "2027"]);
    expect(defaultHolidayYear(list, now)).toBe("2026");
    // Every 2026 holiday passed: open the year of the next one.
    expect(defaultHolidayYear([h("2026-01-07"), h("2027-01-07")], now)).toBe("2027");
    expect(defaultHolidayYear([h("2024-01-07"), h("2025-01-07")], now)).toBe("2025");
  });
  it("sorts a year's holidays and marks past ones and sent notices", () => {
    const rows = holidayRows(list, notices, "2026", now);
    expect(rows.map(r => [r.holiday.name, r.past, !!r.notice])).toEqual([["Past", true, false], ["Soon", false, false], ["Christmas", false, true]]);
  });
  it("finds notices due within three days", () => {
    expect(noticesDue(list, notices, now).map(x => x.name)).toEqual(["Soon"]);
    expect(noticesDue([h("2026-12-15")], [], now)).toHaveLength(0);
    expect(noticesDue([h("2026-12-14")], [], now)).toHaveLength(1);
  });
  it("says when in words", () => {
    expect(whenLabel("2026-12-11", now)).toBe("Today");
    expect(whenLabel("2026-12-12", now)).toBe("Tomorrow");
    expect(whenLabel("2026-12-14", now)).toBe("In 3 days");
    expect(whenLabel("2026-12-08", now)).toBe("3 days ago");
  });
});
