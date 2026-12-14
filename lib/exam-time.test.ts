import { describe, expect, it } from "vitest";
import {
  countdownSpoken, examDeadline, examTimeLimit, fmtCountdown, minutesText, parseTimeLimit, secondsLeft, timeLimitLabel,
  TIME_WARNING_SECONDS,
} from "./exam-view";

describe("exam time limit (Phase 8 A3)", () => {
  it("HR's input: empty is no limit, whole minutes 5–240", () => {
    expect(parseTimeLimit("")).toEqual({ ok: true, minutes: null });
    expect(parseTimeLimit(" 45 ")).toEqual({ ok: true, minutes: 45 });
    expect(parseTimeLimit("4").ok).toBe(false);
    expect(parseTimeLimit("241").ok).toBe(false);
    expect(parseTimeLimit("30.5").ok).toBe(false);
    expect(parseTimeLimit("abc").ok).toBe(false);
  });

  it("older exams and zero have no limit", () => {
    expect(examTimeLimit({})).toBeNull();
    expect(examTimeLimit({ timeLimitMinutes: 0 })).toBeNull();
    expect(timeLimitLabel({})).toBe("No time limit");
    expect(timeLimitLabel({ timeLimitMinutes: 45 })).toBe("Time limit: 45 min");
    expect(minutesText(90)).toBe("1 h 30 min");
    expect(minutesText(120)).toBe("2 h");
  });

  it("the clock runs from Start, never below zero", () => {
    const start = "2026-12-14T10:00:00.000Z";
    const exam = { timeLimitMinutes: 45, candidateStartedAt: start };
    expect(examDeadline({ timeLimitMinutes: 45 })).toBeNull();
    expect(examDeadline(exam)).toBe(Date.parse(start) + 45 * 60_000);
    expect(secondsLeft(exam, Date.parse(start))).toBe(45 * 60);
    expect(secondsLeft(exam, Date.parse(start) + 40 * 60_000)).toBe(TIME_WARNING_SECONDS);
    expect(secondsLeft(exam, Date.parse(start) + 50 * 60_000)).toBe(0);
    expect(secondsLeft({ candidateStartedAt: start }, Date.parse(start))).toBeNull();
  });

  it("countdown text", () => {
    expect(fmtCountdown(2699)).toBe("44:59");
    expect(fmtCountdown(3900)).toBe("1:05:00");
    expect(fmtCountdown(9)).toBe("0:09");
    expect(fmtCountdown(-3)).toBe("0:00");
    expect(countdownSpoken(300)).toBe("5 minutes left");
    expect(countdownSpoken(40)).toBe("Less than a minute left");
  });
});
