/**
 * Synthetic data for the Phase 7 public-pages screenshot suite (sign-in, welcome, apply,
 * application status, exam, live tracking). Every person and place here is invented or
 * comes from the demo seed in lib/mock-data.ts.
 *
 * publicFixture(seedEmployees, recruitment, now?) → localStorage entries (key → JSON string)
 * plus the tokens / ids each state needs.
 */

export function publicFixture(seedEmployees, recruitment, now = new Date()) {
  const ago = ms => new Date(now.getTime() - ms).toISOString();
  const day = 86400e3;

  // Welcome links: valid (sent an hour ago), expired (sent 10 days ago, TTL is 7), used (already set up).
  const welcome = {
    valid: { id: "nour-adel", token: "wel_fixture_valid" },
    expired: { id: "lina-samy", token: "wel_fixture_expired" },
    used: { id: "rania-maged", token: "wel_fixture_used" },
  };
  // The person who must change their password after the first sign-in.
  const mustChange = "hana-ibrahim";
  const employees = seedEmployees.map(e => {
    if (e.id === welcome.valid.id) return { ...e, phone: "01011112222", welcomeToken: welcome.valid.token, welcomeTokenCreatedAt: ago(3600e3) };
    if (e.id === welcome.expired.id) return { ...e, welcomeToken: welcome.expired.token, welcomeTokenCreatedAt: ago(10 * day) };
    if (e.id === welcome.used.id) return { ...e, welcomeToken: welcome.used.token, welcomeTokenCreatedAt: ago(2 * day), welcomeTokenUsedAt: ago(day) };
    if (e.id === mustChange) return { ...e, mustChangePassword: true };
    // Tracking viewers (a manager; a marketeer who may not see it) are signed in normally.
    if (e.id === "karim-mansour" || e.id === "adam-wael") return { ...e, mustChangePassword: false };
    return e;
  });

  // Exams: one fresh (not started), one locked by proctoring; the fixture's own exam is already submitted.
  const { apps, links } = recruitment;
  const base = apps[0];
  const freshExam = {
    id: "exam_fx_fresh", token: "exam_fixture_fresh", title: "Sales aptitude test",
    instructions: "Answer every question in your own words. Short, specific answers are best.",
    questions: [
      { question: "A client says the price is too high. What do you say first?", answer: "" },
      { question: "Describe a deal you closed and what made it work.", answer: "" },
      { question: "How do you follow up with a lead who stopped answering?", answer: "" },
      { question: "Which compounds in New Cairo would you suggest to a family with a 6M EGP budget, and why?", answer: "" },
    ],
    scheduledAt: ago(-day), lockEnabled: true, allowedExits: 2, violations: [],
  };
  const lockedExam = {
    ...freshExam, id: "exam_fx_locked", token: "exam_fixture_locked",
    candidateStartedAt: ago(3600e3), lockedAt: ago(3000e3),
    violations: [{ at: ago(3300e3), type: "tab_hidden" }, { at: ago(3200e3), type: "window_blur" }, { at: ago(3000e3), type: "fullscreen_exit" }],
  };
  // Phase 8 A3: timed exams: not started (45 min), started with under 5 minutes left, and past its time.
  const timed = (id, over) => ({ ...freshExam, id: `exam_fx_${id}`, token: `exam_fixture_${id}`, lockEnabled: false, timeLimitMinutes: 45, ...over });
  const timedExams = [
    timed("timed", {}),
    timed("warning", { candidateStartedAt: ago(41 * 60e3), questions: freshExam.questions.map((q, i) => ({ ...q, answer: i === 0 ? "I ask what they are comparing it with, then show the payment plan." : "" })) }),
    timed("timeup", { candidateStartedAt: ago(50 * 60e3), questions: freshExam.questions.map((q, i) => ({ ...q, answer: i === 0 ? "I ask what they are comparing it with." : "" })) }),
    // Locked 18 min after Start, an hour ago: the timer is paused with 27:00 left.
    timed("lockedtimed", { lockEnabled: true, candidateStartedAt: ago(78 * 60e3), lockedAt: ago(60 * 60e3), candidateSubmittedAt: ago(60 * 60e3),
      violations: [{ at: ago(62 * 60e3), type: "left_page" }, { at: ago(61 * 60e3), type: "window_blur" }, { at: ago(60 * 60e3), type: "fullscreen_exit" }] }),
  ];
  const appsOut = apps.map((a, i) => (i === 0 ? { ...a, exams: [...a.exams, freshExam, lockedExam, ...timedExams] } : a));

  const localDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  // Live tracking: a started meeting with a reading 20 s old, one 12 minutes old, one with none.
  const visit = (id, over) => ({
    id, employeeId: "ahmed-khalil", employeeName: "Ahmed Khalil", employeeRole: "Broker",
    clientName: "Mona Fawzy", clientNumber: "01234567890", date: localDate, time: "12:00",
    zone: "New Cairo", projectName: "Mountain View iCity", meetingLocation: "Mountain View iCity sales centre",
    notes: "", status: "approved", submittedAt: ago(2 * day), startedAt: ago(40 * 60e3), ...over,
  });
  const at = (lat, lng, msAgo) => ({ lat, lng, at: ago(msAgo) });
  const visits = [
    visit("omr_fixture_live", {
      liveLocation: { lat: 30.0283, lng: 31.4913, updatedAt: ago(20e3), accuracy: 18 },
      liveTrail: [at(30.0201, 31.4702, 600e3), at(30.0236, 31.4788, 400e3), at(30.0262, 31.4861, 200e3), at(30.0283, 31.4913, 20e3)],
    }),
    visit("omr_fixture_stale", {
      clientName: "Tarek Samir", liveLocation: { lat: 30.0444, lng: 31.2357, updatedAt: ago(12 * 60e3), accuracy: 40 },
      liveTrail: [at(30.0444, 31.2357, 12 * 60e3)],
    }),
    visit("omr_fixture_none", { clientName: "Dina Hosny" }),
  ];

  return {
    storage: {
      opshub_employees: JSON.stringify(employees),
      opshub_job_applications_v1: JSON.stringify(appsOut),
      opshub_job_app_links_v1: JSON.stringify(links),
      "opshub-demo-requests-v1": JSON.stringify({ visits, excuses: [], excuseBalances: [] }),
    },
    welcome,
    welcomeEmail: employees.find(e => e.id === welcome.valid.id)?.email ?? "",
    mustChange,
    candidateEmail: base.email,
    exams: { fresh: freshExam.token, locked: lockedExam.token, submitted: base.exams[0]?.token, timed: "exam_fixture_timed", warning: "exam_fixture_warning", timeup: "exam_fixture_timeup", lockedTimed: "exam_fixture_lockedtimed" },
    refs: { interview: base.id.slice(-8).toUpperCase(), accepted: apps[1].id.slice(-8).toUpperCase() },
    applyLinks: { open: "app_fixture_sales_open", expired: "app_fixture_ops_expired" },
    visits: { live: "omr_fixture_live", stale: "omr_fixture_stale", none: "omr_fixture_none" },
  };
}
