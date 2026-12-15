/**
 * Exam timer paused while locked (decision 2026-12-15): from the lock until a manager unlocks it the
 * clock stands still; after the unlock the candidate continues with exactly the time left at the lock.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { examDeadline, examTimerPaused, pausedMsAfterUnlock, secondsLeft } from "./exam-view";

const mem = new Map<string, string>();
const ls = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => { mem.set(k, v); },
  removeItem: (k: string) => { mem.delete(k); },
  clear: () => mem.clear(),
  key: (i: number) => [...mem.keys()][i] ?? null,
  get length() { return mem.size; },
};
vi.stubGlobal("localStorage", ls);
vi.stubGlobal("window", { localStorage: ls, dispatchEvent: () => true, addEventListener: () => undefined, removeEventListener: () => undefined });

const store = await import("./job-applications-store");

const START = Date.parse("2026-12-15T10:00:00.000Z");
const min = (n: number) => n * 60_000;
const iso = (ms: number) => new Date(ms).toISOString();

describe("exam timer: pure rules", () => {
  const started = { timeLimitMinutes: 45, candidateStartedAt: iso(START) };

  it("an unlocked exam runs as before; old exams without pausedMs are unchanged", () => {
    expect(examTimerPaused(started)).toBe(false);
    expect(secondsLeft(started, START + min(10))).toBe(35 * 60);
    expect(examDeadline(started)).toBe(START + min(45));
  });

  it("while locked the clock stands still at the moment of locking", () => {
    const locked = { ...started, lockedAt: iso(START + min(20)) };
    expect(examTimerPaused(locked)).toBe(true);
    expect(secondsLeft(locked, START + min(20))).toBe(25 * 60);
    expect(secondsLeft(locked, START + min(90))).toBe(25 * 60); // an hour later: still 25 min
    expect(secondsLeft(locked, START + min(600))).toBe(25 * 60); // never times out while locked
  });

  it("an unlock adds the locked time, so the candidate resumes with the time they had left", () => {
    const locked = { ...started, lockedAt: iso(START + min(20)) };
    const unlockAt = START + min(80);
    const pausedMs = pausedMsAfterUnlock(locked, unlockAt);
    expect(pausedMs).toBe(min(60));
    const resumed = { ...started, pausedMs };
    expect(secondsLeft(resumed, unlockAt)).toBe(25 * 60);
    expect(secondsLeft(resumed, unlockAt + min(5))).toBe(20 * 60);
    expect(examDeadline(resumed)).toBe(START + min(45) + min(60));
  });

  it("a second lock and unlock adds up; nonsense values are ignored", () => {
    const second = { ...started, pausedMs: min(60), lockedAt: iso(START + min(90)) }; // 15 min used after the first unlock
    expect(secondsLeft(second, START + min(200))).toBe(15 * 60);
    expect(pausedMsAfterUnlock(second, START + min(100))).toBe(min(70));
    expect(secondsLeft({ ...started, pausedMs: -5 }, START)).toBe(45 * 60);
    expect(pausedMsAfterUnlock({ ...started }, START + min(5))).toBe(0); // not locked: nothing to add
  });

  it("an exam without a time limit has no timer to pause", () => {
    const untimed = { candidateStartedAt: iso(START), lockedAt: iso(START + min(5)) };
    expect(examTimerPaused(untimed)).toBe(false);
    expect(secondsLeft(untimed, START + min(30))).toBeNull();
  });
});

describe("exam timer: lock and unlock through the store", () => {
  beforeEach(() => {
    mem.clear();
    vi.useFakeTimers();
    vi.setSystemTime(START - min(60));
  });
  afterEach(() => { vi.useRealTimers(); });

  it("lock at 20 min, manager unlocks an hour later, candidate has the same 25 min left", () => {
    const app = {
      id: "app-1", exams: [{
        id: "ex-1", token: "tok-1", title: "Sales exam", instructions: "", notes: "", scheduledAt: iso(START),
        questions: [{ question: "Q1" }, { question: "Q2" }], timeLimitMinutes: 45, lockEnabled: true, allowedExits: 0,
      }],
    };
    localStorage.setItem("opshub_job_applications_v1", JSON.stringify([app]));

    vi.setSystemTime(START);
    store.startExam("tok-1");
    vi.setSystemTime(START + min(20));
    const locked = store.recordExamViolation("tok-1", "left_page", ["draft answer", ""]);
    expect(locked?.lockedAt).toBeTruthy();
    expect(secondsLeft(locked!, Date.now())).toBe(25 * 60);

    vi.setSystemTime(START + min(80));
    expect(secondsLeft(store.getExamByToken("tok-1")!.exam, Date.now())).toBe(25 * 60);
    store.unlockExam("app-1", "ex-1");

    const after = store.getExamByToken("tok-1")!.exam;
    expect(after.lockedAt).toBeUndefined();
    expect(after.pausedMs).toBe(min(60));
    expect(examTimerPaused(after)).toBe(false);
    expect(secondsLeft(after, Date.now())).toBe(25 * 60);
    expect(after.questions[0].answer).toBe("draft answer");
    vi.setSystemTime(START + min(85));
    expect(secondsLeft(store.getExamByToken("tok-1")!.exam, Date.now())).toBe(20 * 60);
  });
});
