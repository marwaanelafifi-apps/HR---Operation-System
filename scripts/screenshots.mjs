/**
 * OpsHub screenshot harness.
 *
 * Usage:
 *   node --no-warnings scripts/screenshots.mjs [--phase 5a] [--pages shell,perf,...]
 *
 * --phase   Output folder: docs/screenshots/phase-{value}  (default: 5a)
 * --pages   Comma-separated page keys to capture; omit to capture all for the phase.
 *           Phase 5a keys: shell, leads, deals, broker
 *           Phase 7 keys: shell, chat, supplies, profile (Step A re-checks), public (Step B)
 *           Phase 5b keys: perf, meetings, approvals, lifecycle, targets, requests
 *           Phase 6 keys:  lifecycle, targets, requests (Team Pipeline re-check), admin (Settings),
 *                          recruitment (HR › Recruitment, synthetic data from scripts/fixtures/recruitment-fixture.mjs)
 *
 * Env vars:
 *   BASE        Server URL (default: http://localhost:3000)
 *   PW_CHANNEL  Playwright browser channel (default: "chrome"; set "" for bundled Chromium)
 *
 * Run against the dev server for speed (screenshots) then npm run build as final gate:
 *   npm run dev            (in another terminal, wait for "ready")
 *   BASE=http://localhost:3000 node --no-warnings scripts/screenshots.mjs --phase 5b --pages perf
 *
 * Screenshot harness only: signs in by writing a session directly into localStorage of its
 * own throwaway browser profile; no password is used and nothing leaves that browser.
 * Requires Playwright (not a project dep): npm install --no-save playwright
 */
import { chromium } from "playwright";
import { mkdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import { register } from "module";

// ── CLI args ─────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
function argVal(flag) {
  const i = args.indexOf(flag);
  return i !== -1 ? args[i + 1] ?? "" : null;
}
const PHASE = argVal("--phase") ?? "5a";
const PAGES_ARG = argVal("--pages");
const PAGES = PAGES_ARG ? new Set(PAGES_ARG.split(",").map(s => s.trim())) : null; // null = all

// ── Setup ────────────────────────────────────────────────────────────────────
const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const BASE = process.env.BASE ?? "http://localhost:3000";
const OUT = join(ROOT, "docs", "screenshots", `phase-${PHASE}`);
const CHANNEL = process.env.PW_CHANNEL ?? "chrome";
mkdirSync(OUT, { recursive: true });

const rootUrl = pathToFileURL(ROOT + "/").href;
register("data:text/javascript," + encodeURIComponent(
  `export async function resolve(s, c, n) { return s.startsWith("@/") ? n(new URL(s.slice(2) + ".ts", ${JSON.stringify(rootUrl)}).href, c) : n(s, c); }`,
));
const { employees: SEED_EMPLOYEES } = await import(new URL("lib/mock-data.ts", rootUrl).href);

// nav() uses "load" so dev-server HMR websockets don't block "networkidle".
// A 1.5 s settle delay gives React time to hydrate before we interact.
async function nav(page, url) {
  await page.goto(url, { waitUntil: "load", timeout: 90000 });
  await page.waitForTimeout(1500);
}

/** Signs in as a seeded demo employee inside this browser context. */
async function signInAs(page, employeeId, extraStorage = {}) {
  await nav(page, `${BASE}/login`);
  const employees = SEED_EMPLOYEES.map(e => (e.id === employeeId ? { ...e, mustChangePassword: false } : e));
  await page.evaluate(({ id, list, extra }) => {
    localStorage.clear();
    localStorage.setItem("opshub_employees", JSON.stringify(list));
    localStorage.setItem("opshub_session", JSON.stringify({ employeeId: id, expiresAt: new Date(Date.now() + 3600e3).toISOString() }));
    for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, v);
  }, { id: employeeId, list: employees, extra: extraStorage });
}

async function shot(page, name) {
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: false });
  console.log(`  saved ${name}.png`);
}

function want(key) {
  return PAGES === null || PAGES.has(key);
}

// ── Page suites ───────────────────────────────────────────────────────────────

/** Phase 5a: shell, leads, deals, broker CRM */
async function runPhase5a(browser) {
  if (want("shell") || want("leads") || want("deals")) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await signInAs(page, "karim-mansour");

    if (want("shell")) {
      await nav(page, `${BASE}/`);
      await shot(page, "desktop-expanded-home");

      await page.keyboard.press("Control+k");
      await page.keyboard.type("om");
      await shot(page, "desktop-command-palette");
      await page.keyboard.press("Escape");

      await page.getByRole("button", { name: /^Notifications/ }).click();
      await shot(page, "desktop-notifications");
      await page.keyboard.press("Escape");

      await page.getByRole("button", { name: "Collapse sidebar" }).click();
      await nav(page, `${BASE}/hr`);
      await shot(page, "desktop-collapsed-hr");

      await page.getByRole("button", { name: "Expand sidebar" }).click();
      await page.waitForTimeout(400);
      await page.evaluate(() => document.documentElement.classList.add("dark"));
      await shot(page, "desktop-dark-hr");
      await nav(page, `${BASE}/`);
      await page.evaluate(() => document.documentElement.classList.add("dark"));
      await shot(page, "desktop-dark-home");
    }

    if (want("leads")) {
      await nav(page, `${BASE}/leads`);
      await shot(page, "desktop-expanded-leads");
    }

    if (want("deals")) {
      await nav(page, `${BASE}/client-lifecycle?tab=deals`);
      await shot(page, "desktop-expanded-deals");
    }

    await ctx.close();
  }

  if (want("broker")) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await signInAs(page, "ahmed-khalil");
    await nav(page, `${BASE}/crm/tasks`);
    await shot(page, "desktop-broker-tasks");
    await ctx.close();

    // Mobile broker
    const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const mPage = await mCtx.newPage();
    await signInAs(mPage, "ahmed-khalil");
    await nav(mPage, `${BASE}/`);
    await shot(mPage, "mobile-broker-home");
    await nav(mPage, `${BASE}/leads`);
    await shot(mPage, "mobile-broker-leads");
    await mPage.getByRole("button", { name: "More" }).click();
    await shot(mPage, "mobile-broker-menu-sheet");
    await mCtx.close();

    // Mobile manager
    const mmCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const mmPage = await mmCtx.newPage();
    await signInAs(mmPage, "omar-nasser");
    await nav(mmPage, `${BASE}/client-lifecycle`);
    await shot(mmPage, "mobile-manager-pipeline");
    await mmCtx.close();
  }
}

/** Phase 5b: Team Performance */
async function runPerfScreenshots(browser) {
  // Desktop, Sales Manager, light + dark + month view + all-employees
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await signInAs(page, "omar-nasser");

    await nav(page, `${BASE}/crm/performance`);
    await shot(page, "desktop-perf-light");

    await page.getByRole("button", { name: "Month" }).click();
    await page.waitForTimeout(800);
    await shot(page, "desktop-perf-month-light");

    await page.locator("select").selectOption("all");
    await page.waitForTimeout(600);
    await shot(page, "desktop-perf-all-employees-light");

    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await nav(page, `${BASE}/crm/performance`);
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await shot(page, "desktop-perf-dark");

    await ctx.close();
  }

  // Mobile 390px — compact calendar must not scroll
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await signInAs(page, "omar-nasser");

    await nav(page, `${BASE}/crm/performance`);
    await shot(page, "mobile-perf-light");

    await page.getByRole("button", { name: "Month" }).click();
    await page.waitForTimeout(800);
    await shot(page, "mobile-perf-month-light");

    await page.locator("select").selectOption("all");
    await page.waitForTimeout(600);
    await shot(page, "mobile-perf-all-employees-light");

    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await nav(page, `${BASE}/crm/performance`);
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await shot(page, "mobile-perf-dark");

    await page.getByRole("button", { name: "Month" }).click();
    await page.waitForTimeout(800);
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await shot(page, "mobile-perf-month-dark");

    await ctx.close();
  }
}

/** Logs any sideways scroll (page or main) — mobile must have none. */
async function checkOverflow(page, label) {
  const o = await page.evaluate(() => {
    const main = document.getElementById("main-content");
    const inner = main?.firstElementChild;
    return {
      doc: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      main: main ? main.scrollWidth - main.clientWidth : 0,
      inner: inner ? inner.scrollWidth - inner.clientWidth : 0,
      // The outermost element that sticks out past the inner container, so a failure names its cause.
      culprit: (() => {
        if (!inner || inner.scrollWidth <= inner.clientWidth) return "";
        const edge = inner.getBoundingClientRect().right;
        const clipped = el => { for (let p = el.parentElement; p && p !== inner; p = p.parentElement) { if (getComputedStyle(p).overflowX !== "visible") return true; } return false; };
        for (const el of inner.querySelectorAll("*")) {
          if (clipped(el)) continue;
          const r = el.getBoundingClientRect();
          if (r.right > edge + 1 && r.width > 0) return `${el.tagName.toLowerCase()}.${String(el.className).split(" ").slice(0, 4).join(".")} (${Math.round(r.right - edge)}px)`;
        }
        return "";
      })(),
    };
  });
  const bad = o.doc > 0 || o.main > 0 || o.inner > 0;
  console.log(`  overflow ${label}: page ${o.doc}px, main ${o.main}px, inner ${o.inner}px${bad ? `  <-- SIDEWAYS SCROLL${o.culprit ? ` from ${o.culprit}` : ""}` : ""}`);
}

/**
 * Opens a dialog through `open()`, closes it with `close` ("Escape" or "button" = the dialog's
 * Close button) and reports whether focus went back to `opener` (a locator for the element the
 * user started from: a button, or the trigger of the menu the item was in).
 */
async function checkFocusReturn(page, label, opener, open, close = "Escape") {
  // Start from a closed page: an open dialog hides the page, and the locator would match inside it.
  for (let i = 0; i < 3 && await page.getByRole("dialog").count(); i++) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);
  }
  const handle = await opener.elementHandle();
  await open();
  await page.waitForTimeout(400);
  if (close === "Escape") {
    // The first Esc may only close a picker inside the dialog (its own Esc behaviour).
    for (let i = 0; i < 3 && await page.getByRole("dialog").count(); i++) {
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);
    }
  } else await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).last().click();
  await page.waitForTimeout(400);
  const ok = await page.evaluate(el => document.activeElement === el, handle);
  const on = await page.evaluate(() => { const a = document.activeElement; return a ? `${a.tagName.toLowerCase()} "${(a.getAttribute("aria-label") || a.textContent || "").trim().slice(0, 40)}"` : "none"; });
  console.log(`  focus after ${close === "Escape" ? "Esc" : "Close"} ${label}: ${ok ? "returned to opener" : `NOT returned (on ${on})  <-- FOCUS LOST`}`);
}

/** Edits the demo request store in this throwaway profile, then tells the app to reload it. */
async function editRequests(page, fn) {
  await page.evaluate(fnSrc => {
    const k = "opshub-demo-requests-v1";
    const s = JSON.parse(localStorage.getItem(k) ?? "{\"visits\":[]}");
    const iso = n => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
    new Function("s", "iso", fnSrc)(s, iso);
    localStorage.setItem(k, JSON.stringify(s));
    window.dispatchEvent(new Event("opshub-requests-changed"));
  }, `(${fn.toString()})(s, iso)`);
  await page.waitForTimeout(500);
}

/** Phase 5b B3: Meetings (broker) and Meeting Approvals (CEO). */
async function runMeetingsScreenshots(browser) {
  const seedAgenda = (s, iso) => {
    const mine = s.visits.filter(v => v.employeeName === "Ahmed Khalil");
    const walid = mine.find(v => v.clientName === "Walid Elbadry");
    if (walid) Object.assign(walid, { startedAt: new Date(Date.now() - 25 * 60e3).toISOString(), startLocation: { lat: 30.0277, lng: 31.7366, accuracy: 12 } });
    const noura = mine.find(v => v.clientName === "Noura Elshamy");
    if (noura) Object.assign(noura, { status: "approved", decisionNote: "Approved." });
    if (!s.visits.some(v => v.id === "omr-shot-1")) {
      const base = { employeeName: "Ahmed Khalil", employeeRole: "Broker", submittedAt: "Dec 7, 2026, 4:12 PM", checkInPreference: "office" };
      s.visits.unshift(
        { ...base, id: "omr-shot-1", clientName: "Mona Fathy", clientNumber: "01277889900", date: iso(4), time: "14:00", zone: "Mostakbal City", projectName: "Azure Residence", meetingLocation: "https://www.google.com/maps/place/Azure+Residence/@30.03,31.62", notes: "Second viewing with her husband.", status: "approved" },
        { ...base, id: "omr-shot-2", clientName: "Karim Adel", clientNumber: "01555667788", date: iso(3), time: "12:30", zone: "New Capital", projectName: "Il Bosco City", meetingLocation: "https://maps.app.goo.gl/abc123", notes: "", status: "pending" },
      );
    }
  };

  const seedQueue = (s, iso) => {
    const open = s.visits.filter(v => v.status === "approved" && !v.closed && !v.startedAt);
    if (open[0]) Object.assign(open[0], { status: "reschedule_pending", rescheduleDate: iso(2), rescheduleTime: "15:00", rescheduleReason: "Client asked to move it to the afternoon after work.", rescheduleRequestedAt: "Dec 8, 2026, 9:10 AM" });
    if (open[1]) Object.assign(open[1], { status: "cancellation_pending", cancelReason: "Client travelled to Alexandria and postponed the visit to next month.", cancelRequestedAt: "Dec 8, 2026, 8:40 AM" });
  };

  const dark = page => page.evaluate(() => document.documentElement.classList.add("dark"));
  const geo = { permissions: ["geolocation"], geolocation: { latitude: 30.0279, longitude: 31.7361, accuracy: 15 } };
  const desktop = { viewport: { width: 1440, height: 900 }, ...geo };
  const mobile = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, ...geo };

  if (want("meetings")) {
    for (const [kind, opts] of [["desktop", desktop], ["mobile", mobile]]) {
      const ctx = await browser.newContext(opts);
      const page = await ctx.newPage();
      await signInAs(page, "ahmed-khalil");
      await nav(page, `${BASE}/meetings`);
      await editRequests(page, seedAgenda);
      await nav(page, `${BASE}/meetings`);
      await page.waitForTimeout(1500);
      await checkOverflow(page, `${kind} meetings`);
      await shot(page, `${kind}-meetings-light`);
      if (kind === "mobile") {
        await page.evaluate(() => window.scrollTo(0, 600));
        await shot(page, `${kind}-meetings-light-scrolled`);
        await page.evaluate(() => window.scrollTo(0, 0));
      }

      await page.getByRole("button", { name: "Details for Midtown East Tower" }).first().click();
      await shot(page, `${kind}-meetings-details-light`);
      await page.keyboard.press("Escape");

      await page.getByRole("button", { name: "New meeting" }).first().click();
      await page.getByRole("button", { name: "Send for approval" }).click();
      await shot(page, `${kind}-meetings-form-errors-light`);
      await page.keyboard.press("Escape");

      await dark(page);
      await shot(page, `${kind}-meetings-dark`);
      await page.getByRole("button", { name: "Details for Midtown East Tower" }).first().click();
      await shot(page, `${kind}-meetings-details-dark`);
      await ctx.close();
    }
  }

  if (want("approvals")) {
    for (const [kind, opts] of [["desktop", desktop], ["mobile", mobile]]) {
      const ctx = await browser.newContext(opts);
      const page = await ctx.newPage();
      await signInAs(page, "karim-mansour");
      await nav(page, `${BASE}/approvals`);
      await editRequests(page, seedQueue);
      await checkOverflow(page, `${kind} approvals`);
      await shot(page, `${kind}-approvals-light`);

      await page.getByRole("button", { name: "Approve", exact: true }).first().click();
      await shot(page, `${kind}-approvals-override-light`);
      await page.getByRole("button", { name: "Back" }).first().click();

      await page.getByRole("button", { name: "Decline", exact: true }).first().click();
      await page.getByRole("dialog").getByRole("button", { name: /Decline request|Keep/ }).click();
      await shot(page, `${kind}-approvals-decline-light`);
      await page.keyboard.press("Escape");

      await page.getByRole("button", { name: "All details" }).first().click();
      await shot(page, `${kind}-approvals-details-light`);
      await page.keyboard.press("Escape");

      await dark(page);
      await shot(page, `${kind}-approvals-dark`);
      await page.getByRole("button", { name: "Reschedules" }).click();
      await shot(page, `${kind}-approvals-reschedules-dark`);
      await ctx.close();
    }
  }
}

/** Phase 5b B5/B6: Team Pipeline tabs (Sales Manager), a DatePicker open state, and Sales Targets. */
async function runLifecycleScreenshots(browser) {
  const dark = page => page.evaluate(() => document.documentElement.classList.add("dark"));
  const desktop = { viewport: { width: 1440, height: 900 } };
  const mobile = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const TABS = ["requests", "meetings", "deals", "targets"];

  /** Logs page errors and console errors so dev-overlay "Issues" are visible in the run output. */
  const logErrors = (page, kind) => {
    page.on("pageerror", e => console.log(`  ${kind} pageerror: ${String(e.message).slice(0, 240)}`));
    page.on("console", async m => {
      if (m.type() !== "error") return;
      const args = await Promise.all(m.args().slice(1).map(a => a.jsonValue().catch(() => "?")));
      const where = m.text().startsWith("Failed to load resource") ? ` (${m.location().url})` : "";
      console.log(`  ${kind} console error: ${m.text().slice(0, 120)} ${JSON.stringify(args).slice(0, 300)}${where}`);
    });
  };

  if (want("lifecycle")) {
    for (const [kind, opts] of [["desktop", desktop], ["mobile", mobile]]) {
      const ctx = await browser.newContext(opts);
      const page = await ctx.newPage();
      logErrors(page, kind);
      await signInAs(page, "omar-nasser");

      for (const tab of TABS) {
        await nav(page, `${BASE}/client-lifecycle?tab=${tab}`);
        await checkOverflow(page, `${kind} lifecycle ${tab}`);
        await shot(page, `${kind}-lifecycle-${tab}-light`);
      }

      // Changing tab must write ?tab= (desktop: tab strip; mobile: the Select).
      await nav(page, `${BASE}/client-lifecycle`);
      if (kind === "desktop") {
        await page.getByRole("tab", { name: "Meetings" }).click();
      } else {
        await page.getByRole("combobox", { name: "Section" }).click();
        await shot(page, `${kind}-lifecycle-section-select-light`);
        await page.getByRole("option", { name: "Meetings" }).click();
      }
      await page.waitForTimeout(500);
      console.log(`  ${kind} tab switch -> ${new URL(page.url()).search}`);

      await page.getByRole("button", { name: /^Details for/ }).first().click();
      await shot(page, `${kind}-lifecycle-meeting-details-light`);
      await page.keyboard.press("Escape");

      // DatePicker open state inside the New Deal dialog, after two keyboard moves.
      await nav(page, `${BASE}/client-lifecycle?tab=deals`);
      await page.getByRole("button", { name: "New Deal" }).first().click();
      await page.locator('[role="dialog"] button[aria-haspopup="dialog"]').first().click();
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowDown");
      await checkOverflow(page, `${kind} datepicker open`);
      await shot(page, `${kind}-datepicker-open-light`);
      await page.keyboard.press("Escape");
      const formStillOpen = await page.getByRole("heading", { name: "New Deal" }).isVisible();
      console.log(`  ${kind} Esc closes only the calendar: ${formStillOpen ? "yes" : "NO - form closed too"}`);
      await page.locator('[role="dialog"] button[aria-haspopup="dialog"]').first().click();
      await dark(page);
      await shot(page, `${kind}-datepicker-open-dark`);
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");

      for (const tab of TABS) {
        await nav(page, `${BASE}/client-lifecycle?tab=${tab}`);
        await dark(page);
        await shot(page, `${kind}-lifecycle-${tab}-dark`);
      }
      await ctx.close();
    }
  }

  if (want("targets")) {
    for (const [kind, opts] of [["desktop", desktop], ["mobile", mobile]]) {
      const ctx = await browser.newContext(opts);
      const page = await ctx.newPage();
      logErrors(page, kind);
      await signInAs(page, "omar-nasser");
      await nav(page, `${BASE}/sales-target`);
      await checkOverflow(page, `${kind} targets`);
      await shot(page, `${kind}-targets-light`);
      if (kind === "mobile") {
        await page.evaluate(() => window.scrollTo(0, 700));
        await shot(page, `${kind}-targets-light-scrolled`);
        await page.evaluate(() => window.scrollTo(0, 0));
      }

      await page.getByRole("button", { name: "Year", exact: true }).click();
      await checkOverflow(page, `${kind} targets year`);
      await shot(page, `${kind}-targets-year-light`);

      await page.getByRole("button", { name: "Next year" }).click();
      await shot(page, `${kind}-targets-empty-light`);
      await page.getByRole("button", { name: "Previous year" }).click();

      await dark(page);
      await shot(page, `${kind}-targets-year-dark`);
      await page.getByRole("button", { name: "Month", exact: true }).click();
      await shot(page, `${kind}-targets-month-dark`);
      await ctx.close();
    }
  }
}

/** Phase 5b B2: Client Requests (broker's own list; Sales Manager's team view), detail Sheet, form, empty filter. */
async function runRequestsScreenshots(browser) {
  const dark = page => page.evaluate(() => document.documentElement.classList.add("dark"));
  const desktop = { viewport: { width: 1440, height: 900 } };
  const mobile = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

  for (const [kind, opts] of [["desktop", desktop], ["mobile", mobile]]) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    page.on("pageerror", e => console.log(`  ${kind} pageerror: ${String(e.message).slice(0, 240)}`));
    page.on("console", m => { if (m.type() === "error") console.log(`  ${kind} console error: ${m.text().slice(0, 200)}`); });

    // Broker: own requests only, no salesperson filter.
    await signInAs(page, "ahmed-khalil");
    await nav(page, `${BASE}/crm/requests`);
    await checkOverflow(page, `${kind} requests broker`);
    await shot(page, `${kind}-requests-broker-light`);
    const brokerHasAgentFilter = await page.getByRole("combobox", { name: "Salesperson" }).count();
    console.log(`  ${kind} broker sees salesperson filter: ${brokerHasAgentFilter ? "YES - wrong" : "no"}`);

    await page.getByRole("button", { name: /^Details for/ }).first().click();
    await checkOverflow(page, `${kind} requests sheet`);
    await shot(page, `${kind}-requests-sheet-light`);
    await dark(page);
    await shot(page, `${kind}-requests-sheet-dark`);
    await page.keyboard.press("Escape");
    await shot(page, `${kind}-requests-broker-dark`);

    // New request: submit empty to show the missing-field messages.
    await nav(page, `${BASE}/crm/requests`);
    await page.getByRole("button", { name: "New request" }).first().click();
    await page.getByRole("button", { name: "Log request" }).click();
    await checkOverflow(page, `${kind} requests form`);
    await shot(page, `${kind}-requests-form-errors-light`);
    await page.keyboard.press("Escape");

    // Search with no match.
    await page.getByRole("searchbox", { name: "Search requests" }).fill("zzzz");
    await shot(page, `${kind}-requests-empty-filter-light`);

    // Sales Manager: whole team.
    await signInAs(page, "omar-nasser");
    await nav(page, `${BASE}/crm/requests`);
    await page.getByRole("combobox", { name: "Salesperson" }).click();
    await page.getByRole("option", { name: "All salespeople" }).click();
    await page.waitForTimeout(400);
    await checkOverflow(page, `${kind} requests team`);
    await shot(page, `${kind}-requests-team-light`);
    if (kind === "desktop") {
      await page.getByRole("button", { name: "Budget" }).click();
      await shot(page, `${kind}-requests-team-sorted-budget-light`);
    }
    await page.getByRole("button", { name: /^Details for/ }).first().click();
    await shot(page, `${kind}-requests-team-sheet-light`);
    await page.keyboard.press("Escape");
    await dark(page);
    await shot(page, `${kind}-requests-team-dark`);
    await ctx.close();
  }
}

/** Phase 6a: Settings (/admin), every tab, desktop + 390 px, light + dark, plus key states. */
const ADMIN_TABS = ["users", "permissions", "departments", "audit", "zones", "locks", "projects", "task-rules"];
async function runAdminScreenshots(browser) {
  const dark = page => page.evaluate(() => document.documentElement.classList.add("dark"));
  const light = page => page.evaluate(() => document.documentElement.classList.remove("dark"));
  const full = async (page, name) => {
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: true });
    console.log(`  saved ${name}.png`);
  };
  const desktop = { viewport: { width: 1440, height: 900 } };
  const mobile = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

  for (const [kind, opts] of [["desktop", desktop], ["mobile", mobile]]) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    page.on("pageerror", e => console.log(`  ${kind} pageerror: ${String(e.message).slice(0, 240)}`));
    page.on("console", m => { if (m.type() === "error") console.log(`  ${kind} console error: ${m.text().slice(0, 200)}`); });
    await signInAs(page, "karim-mansour");

    for (const tab of ADMIN_TABS) {
      await nav(page, `${BASE}/admin?tab=${tab}`);
      await checkOverflow(page, `${kind} admin ${tab}`);
      await full(page, `${kind}-admin-${tab}-light`);
      await dark(page);
      await checkOverflow(page, `${kind} admin ${tab} dark`);
      await full(page, `${kind}-admin-${tab}-dark`);
      await light(page);
    }

    // States: add-user dialog, unsaved task rules, legacy redirect.
    await nav(page, `${BASE}/admin?tab=users`);
    await page.getByRole("button", { name: "Add user" }).first().click();
    await checkOverflow(page, `${kind} admin user form`);
    await shot(page, `${kind}-admin-users-form-light`);
    await page.keyboard.press("Escape");

    // Focus goes back to what opened the dialog (button, and the row menu for a menu item).
    const addUser = page.getByRole("button", { name: "Add user" }).first();
    await checkFocusReturn(page, `${kind} admin add user`, addUser, () => addUser.click());
    await checkFocusReturn(page, `${kind} admin add user (close button)`, addUser, () => addUser.click(), "button");
    const rowMenu = page.getByRole("button", { name: /^More actions for / }).filter({ visible: true }).first();
    await checkFocusReturn(page, `${kind} admin reset link (menu item)`, rowMenu, async () => {
      await rowMenu.click();
      await page.getByRole("menuitem", { name: /reset link/i }).click();
    });

    await nav(page, `${BASE}/admin?tab=task-rules`);
    await page.getByRole("button", { name: /^Raise client requests/ }).click();
    await checkOverflow(page, `${kind} admin task rules dirty`);
    await shot(page, `${kind}-admin-task-rules-unsaved-light`);
    if (kind === "desktop") {
      await page.getByRole("tab", { name: "Users" }).click();
      const asked = await page.getByRole("alertdialog").or(page.getByRole("dialog")).count();
      console.log(`  ${kind} leaving unsaved task rules asks first: ${asked ? "yes" : "NO - edits lost"}`);
      await shot(page, `${kind}-admin-unsaved-guard-light`);
      await page.keyboard.press("Escape");
    }

    await nav(page, `${BASE}/crm/settings`);
    console.log(`  ${kind} /crm/settings lands on: ${new URL(page.url()).pathname}${new URL(page.url()).search}`);
    await ctx.close();
  }
}

/** Phase 6b: Recruitment (/hr?tab=recruitment) with the synthetic fixture: list, board, links,
 *  application detail (every tab), dialogs; desktop + 390 px, light + dark. */
async function runRecruitmentScreenshots(browser) {
  const { recruitmentFixture } = await import(new URL("scripts/fixtures/recruitment-fixture.mjs", rootUrl).href);
  const { apps, links } = recruitmentFixture();
  const storage = { opshub_job_applications_v1: JSON.stringify(apps), opshub_job_app_links_v1: JSON.stringify(links) };
  const RICH = "japp_fx_omar01RA7Q2K1M";
  const ACCEPTED = "japp_fx_sara02TQ8W3N5B";
  const PASSED = "japp_fx_layla08ZX3C5V8B";
  const dark = page => page.evaluate(() => document.documentElement.classList.add("dark"));
  const light = page => page.evaluate(() => document.documentElement.classList.remove("dark"));
  const full = async (page, name) => {
    await page.waitForTimeout(500);
    await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: true });
    console.log(`  saved ${name}.png`);
  };
  /** Light and dark of the current state, each with an overflow check. */
  const both = async (page, kind, name, fullPage = true) => {
    for (const mode of ["light", "dark"]) {
      if (mode === "dark") await dark(page);
      await checkOverflow(page, `${kind} ${name} ${mode}`);
      if (fullPage) await full(page, `${kind}-recruitment-${name}-${mode}`);
      else await shot(page, `${kind}-recruitment-${name}-${mode}`);
    }
    await light(page);
  };
  const desktop = { viewport: { width: 1440, height: 900 } };
  const mobile = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

  for (const [kind, opts] of [["desktop", desktop], ["mobile", mobile]]) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    page.on("pageerror", e => console.log(`  ${kind} pageerror: ${String(e.message).slice(0, 240)}`));
    page.on("console", m => { if (m.type() === "error") console.log(`  ${kind} console error: ${m.text().slice(0, 200)}`); });
    await signInAs(page, "karim-mansour", storage);
    const openDetail = id => nav(page, `${BASE}/hr?tab=recruitment&application=${id}`);
    /** Header action: a button from sm up, inside the "Actions" menu on phones. */
    const headerAction = async name => {
      const direct = page.locator("header").getByRole("button", { name, exact: true });
      if (await direct.count() && await direct.first().isVisible()) return direct.first().click();
      const menu = page.getByRole("button", { name: /^(Actions|More actions)$/ }).first();
      await menu.click();
      await page.getByRole("menuitem", { name }).click();
    };
    const closeDialog = async () => { await page.keyboard.press("Escape"); await page.waitForTimeout(300); };

    // List, board, links
    await nav(page, `${BASE}/hr?tab=recruitment`);
    await both(page, kind, "list");
    await page.getByRole("button", { name: "Board", exact: true }).click();
    await both(page, kind, "board");
    await page.getByRole("button", { name: "List", exact: true }).click();
    await page.getByRole("tab", { name: /^Application links/ }).click();
    await both(page, kind, "links");
    await page.getByRole("button", { name: "New link" }).first().click();
    await both(page, kind, "link-form", false);
    await closeDialog();

    // Detail: every tab
    await openDetail(RICH);
    await both(page, kind, "detail-profile");
    await page.getByRole("button", { name: "Reveal the national ID, front side" }).click();
    await shot(page, `${kind}-recruitment-detail-id-revealed-light`);
    for (const tab of ["Interviews", "Exams", "Comms", "Notes"]) {
      await page.getByRole("tab", { name: new RegExp(`^${tab}`) }).click();
      await both(page, kind, `detail-${tab.toLowerCase()}`);
    }
    if (kind === "mobile") {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.getByRole("button", { name: "Actions", exact: true }).click();
      await both(page, kind, "detail-actions-menu", false);
      await closeDialog();
    }

    // Dialogs
    await page.getByRole("tab", { name: /^Interviews/ }).click();
    await page.getByRole("button", { name: "Complete", exact: true }).click();
    await both(page, kind, "dialog-complete-interview", false);
    await closeDialog();
    await headerAction("Schedule exam");
    await both(page, kind, "dialog-schedule-exam", false);
    await closeDialog();
    await headerAction("Accept");
    await both(page, kind, "dialog-accept", false);
    await closeDialog();
    await headerAction("Reject");
    await both(page, kind, "dialog-reject", false);
    await closeDialog();

    await openDetail(PASSED);
    await headerAction("Schedule round 2");
    await both(page, kind, "dialog-schedule-interview", false);
    await closeDialog();

    await openDetail(ACCEPTED);
    await page.getByRole("button", { name: "Create employee profile" }).first().click();
    await both(page, kind, "dialog-onboard", false);
    await closeDialog();

    // Focus goes back to what opened each dialog.
    await openDetail(RICH);
    const accept = kind === "desktop"
      ? page.locator("header").getByRole("button", { name: "Accept", exact: true })
      : page.getByRole("button", { name: "Actions", exact: true });
    await checkFocusReturn(page, `${kind} recruitment accept`, accept, () => headerAction("Accept"));
    await checkFocusReturn(page, `${kind} recruitment accept (close button)`, accept, () => headerAction("Accept"), "button");
    if (kind === "desktop") {
      const more = page.getByRole("button", { name: "More actions", exact: true });
      await checkFocusReturn(page, `${kind} recruitment delete (menu item)`, more, async () => {
        await more.click();
        await page.getByRole("menuitem", { name: "Delete application" }).click();
      });
    }
    await page.getByRole("tab", { name: /^Interviews/ }).click();
    const complete = page.getByRole("button", { name: "Complete", exact: true }).first();
    await checkFocusReturn(page, `${kind} recruitment complete interview`, complete, () => complete.click());

    await ctx.close();
  }
}

/** Phase 6c: the Chats button lives in the top bar; nothing floats over page content.
 *  Recruitment list (long table) and the broker home with the bottom nav, chats closed and open. */
async function runShellChatScreenshots(browser) {
  const dark = page => page.evaluate(() => document.documentElement.classList.add("dark"));
  const light = page => page.evaluate(() => document.documentElement.classList.remove("dark"));
  const desktop = { viewport: { width: 1440, height: 900 } };
  const mobile = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  for (const [kind, opts] of [["desktop", desktop], ["mobile", mobile]]) {
    for (const [who, url] of [["karim-mansour", "/hr?tab=recruitment"], ["ahmed-khalil", "/leads"]]) {
      const ctx = await browser.newContext(opts);
      const page = await ctx.newPage();
      page.on("pageerror", e => console.log(`  ${kind} pageerror: ${String(e.message).slice(0, 240)}`));
      await signInAs(page, who);
      await nav(page, `${BASE}${url}`);
      // Anything fixed in the bottom-right quarter (besides the bottom nav) would cover content.
      const floating = await page.evaluate(() => [...document.querySelectorAll("body *")].filter(el => {
        const cs = getComputedStyle(el);
        if (cs.position !== "fixed" || el.closest("nav")) return false;
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.right > innerWidth * 0.6 && r.bottom > innerHeight * 0.6;
      }).map(el => el.getAttribute("aria-label") || el.className.toString().slice(0, 40)));
      console.log(`  ${kind} ${who} fixed bottom-right elements: ${floating.length ? floating.join(" | ") + "  <-- COVERS CONTENT" : "none"}`);
      const tag = who === "ahmed-khalil" ? "broker" : "manager";
      await shot(page, `${kind}-shell-${tag}-chat-closed-light`);
      const launcher = page.getByRole("button", { name: /^Chats/ });
      await launcher.click();
      await checkOverflow(page, `${kind} ${tag} chats open`);
      await shot(page, `${kind}-shell-${tag}-chat-open-light`);
      await dark(page);
      await shot(page, `${kind}-shell-${tag}-chat-open-dark`);
      await light(page);
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);
      const back = await page.evaluate(() => document.activeElement?.hasAttribute("data-chat-launcher"));
      console.log(`  ${kind} ${tag} Esc closes chats and focuses the Chats button: ${back ? "yes" : "NO"}`);
      await ctx.close();
    }
  }
}

/** Light + dark captures of the current state with an overflow check each (Phase 6c suites). */
async function captureBoth(page, kind, name, fullPage = true) {
  for (const mode of ["light", "dark"]) {
    await page.evaluate(m => document.documentElement.classList.toggle("dark", m === "dark"), mode);
    await checkOverflow(page, `${kind} ${name} ${mode}`);
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(OUT, `${kind}-${name}-${mode}.png`), fullPage });
    console.log(`  saved ${kind}-${name}-${mode}.png`);
  }
  await page.evaluate(() => document.documentElement.classList.remove("dark"));
}

const VIEWPORTS_6C = [
  ["desktop", { viewport: { width: 1440, height: 900 } }],
  ["mobile", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }],
];

async function newPage6c(browser, opts, kind, who) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  page.on("pageerror", e => console.log(`  ${kind} pageerror: ${String(e.message).slice(0, 240)}`));
  page.on("console", m => { if (m.type() === "error") console.log(`  ${kind} console error: ${m.text().slice(0, 200)}`); });
  await signInAs(page, who);
  return { ctx, page };
}

/** Opens a dialog with `open`, captures it, closes it with Esc. */
async function dialogShot(page, kind, name, open) {
  await open();
  await page.waitForTimeout(400);
  await captureBoth(page, kind, name, false);
  for (let i = 0; i < 3 && await page.getByRole("dialog").count(); i++) { await page.keyboard.press("Escape"); await page.waitForTimeout(300); }
}

/** Phase 6c: HR (/hr) every tab except Recruitment (its own suite) and their dialogs. */
async function runHRScreenshots(browser) {
  for (const [kind, opts] of VIEWPORTS_6C) {
    const { ctx, page } = await newPage6c(browser, opts, kind, "karim-mansour");
    const tab = async t => nav(page, `${BASE}/hr?tab=${t}`);
    await tab("employees"); await captureBoth(page, kind, "hr-employees");
    await dialogShot(page, kind, "hr-add-employee", () => page.getByRole("button", { name: "Add employee" }).first().click());
    const add = page.getByRole("button", { name: "Add employee" }).first();
    await checkFocusReturn(page, `${kind} hr add employee`, add, () => add.click());
    await tab("approvals"); await captureBoth(page, kind, "hr-approvals");
    const approve = page.getByRole("button", { name: /^Approve / }).filter({ visible: true }).first();
    if (await approve.count()) await dialogShot(page, kind, "hr-approve-dialog", () => approve.click());
    const decline = page.getByRole("button", { name: /^Decline / }).filter({ visible: true }).first();
    if (await decline.count()) {
      await decline.click(); await page.waitForTimeout(300);
      await page.getByRole("dialog").getByRole("button", { name: "Decline request" }).click();
      await captureBoth(page, kind, "hr-decline-needs-reason", false);
      await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    }
    await page.getByRole("button", { name: /^All \d/ }).click();
    const firstRow = kind === "desktop" ? page.locator("tbody tr").first() : page.locator("ul li button").first();
    await dialogShot(page, kind, "hr-request-sheet", () => firstRow.click());
    await tab("office-schedule"); await captureBoth(page, kind, "hr-office-schedule");
    await page.getByRole("radio", { name: "Every Saturday off" }).check();
    await captureBoth(page, kind, "hr-office-schedule-unsaved", false);
    if (kind === "desktop") {
      await page.getByRole("tab", { name: "Holidays" }).click(); await page.waitForTimeout(400);
      console.log(`  ${kind} leaving unsaved Office & Schedule asks first: ${await page.getByRole("dialog").count() ? "yes" : "NO - edits lost"}`);
      await page.keyboard.press("Escape");
    }
    await tab("holidays"); await captureBoth(page, kind, "hr-holidays");
    await dialogShot(page, kind, "hr-add-holiday", () => page.getByRole("button", { name: "Add holiday" }).first().click());
    await dialogShot(page, kind, "hr-remove-holiday", () => page.getByRole("button", { name: /^Remove / }).filter({ visible: true }).first().click());
    const move = page.getByRole("button", { name: /^Move .* to another date$/ }).filter({ visible: true }).first();
    if (await move.count()) await dialogShot(page, kind, "hr-move-holiday", () => move.click());
    await tab("announcements"); await captureBoth(page, kind, "hr-announcements");
    await dialogShot(page, kind, "hr-compose-announcement", () => page.getByRole("button", { name: "New announcement" }).first().click());
    const h1s = await page.locator("h1").count();
    console.log(`  ${kind} /hr h1 count: ${h1s}${h1s === 1 ? "" : "  <-- expected 1"}`);
    await ctx.close();
  }
}

/** Phase 6c: Employee Profile, HR view (every tab, dialogs) and own view. */
/** Profile sections: tabs from 768 px, a Select below (Phase 6e). */
async function pickProfileTab(page, kind, label) {
  if (kind === "desktop") { await page.getByRole("tab", { name: new RegExp(`^${label}`) }).click(); return; }
  await page.locator("#profile-section").click(); await page.waitForTimeout(200);
  await page.getByRole("option", { name: new RegExp(`^${label}`) }).click(); await page.waitForTimeout(200);
}

async function runProfileScreenshots(browser) {
  for (const [kind, opts] of VIEWPORTS_6C) {
    const { ctx, page } = await newPage6c(browser, opts, kind, "karim-mansour");
    await nav(page, `${BASE}/profile?employeeId=ahmed-khalil`);
    console.log(`  ${kind} HR view breadcrumb: ${(await page.locator('nav[aria-label="Breadcrumb"]').innerText()).replace(/\s+/g, " ")}`);
    for (const t of ["Overview", "Documents", "Attendance", "Requests", "Probation", "Activity"]) {
      await pickProfileTab(page, kind, t); await page.waitForTimeout(300);
      await captureBoth(page, kind, `profile-hr-${t.toLowerCase()}`);
    }
    await pickProfileTab(page, kind, "Documents");
    const docMenu = page.getByRole("button", { name: /^More actions for / }).first();
    await dialogShot(page, kind, "profile-delete-document", async () => { await docMenu.click(); await page.getByRole("menuitem", { name: /Delete from the checklist/ }).click(); });
    await dialogShot(page, kind, "profile-add-document", () => page.getByRole("button", { name: "Add document" }).click());
    await dialogShot(page, kind, "profile-edit", () => page.getByRole("button", { name: "Edit", exact: true }).click());
    const edit = page.getByRole("button", { name: "Edit", exact: true });
    await checkFocusReturn(page, `${kind} profile edit`, edit, () => edit.click());
    await pickProfileTab(page, kind, "Overview");
    await dialogShot(page, kind, "profile-assign-equipment", () => page.getByRole("button", { name: "Assign item" }).click());
    await ctx.close();

    // Check-ins on this device, so the own Attendance tab can be compared with the Attendance page.
    const own = await newPage6c(browser, opts, kind, "ahmed-khalil");
    await own.page.evaluate(fx => { for (const [k, v] of Object.entries(fx)) localStorage.setItem(k, v); }, attendanceFixture("ahmed-khalil"));
    await nav(own.page, `${BASE}/profile`);
    await captureBoth(own.page, kind, "profile-own-overview");
    for (const t of ["Documents", "Attendance", "Requests"]) {
      await pickProfileTab(own.page, kind, t); await own.page.waitForTimeout(300);
      await captureBoth(own.page, kind, `profile-own-${t.toLowerCase()}`);
    }
    console.log(`  ${kind} own view hides HR tabs: ${await own.page.getByRole(kind === "desktop" ? "tab" : "option", { name: /^(Probation|Activity)/ }).count() === 0 ? "yes" : "NO"}`);
    await own.ctx.close();

    // Phase 6e A4: a Sales Manager opens a team member (work information only) and someone outside the team.
    const sm = await newPage6c(browser, opts, kind, "omar-nasser");
    await nav(sm.page, `${BASE}/profile?employeeId=ahmed-khalil`);
    await captureBoth(sm.page, kind, "profile-manager-team");
    const current = await sm.page.locator('nav[aria-label="Primary"] [aria-current="page"], aside [aria-current="page"]').count();
    console.log(`  ${kind} manager view: h1 ${await sm.page.locator("h1").count()}, tabs ${await sm.page.getByRole("tab").count()}, sidebar items marked current ${current}, breadcrumb "${(await sm.page.locator('nav[aria-label="Breadcrumb"]').innerText().catch(() => "")).replace(/\s+/g, " ")}"`);
    await nav(sm.page, `${BASE}/profile?employeeId=layla-hassan`);
    await captureBoth(sm.page, kind, "profile-manager-denied");
    console.log(`  ${kind} denied view: h1 ${await sm.page.locator("h1").count()}, Go back ${await sm.page.getByRole("button", { name: "Go back" }).count()}`);
    await sm.ctx.close();
  }
}

/** Phase 6c: My requests (/requests): each form, validation, history, old-URL redirects. */
async function runMyRequestsScreenshots(browser) {
  for (const [kind, opts] of VIEWPORTS_6C) {
    const { ctx, page } = await newPage6c(browser, opts, kind, "ahmed-khalil");
    for (const t of ["leave", "excuse", "letter", "history"]) {
      await nav(page, `${BASE}/requests?tab=${t}`);
      await captureBoth(page, kind, `requests-${t}`);
      if (t !== "history") {
        await page.locator("form button[type=submit]").first().click();
        await captureBoth(page, kind, `requests-${t}-missing`);
      }
    }
    const row = kind === "desktop" ? page.locator("tbody tr").first() : page.locator("ul li button").first();
    if (await row.count()) await dialogShot(page, kind, "requests-history-sheet", () => row.click());
    if (kind === "desktop") {
      for (const [from, want] of [["/requests/excuse?tab=vacation", "/requests?tab=vacation"], ["/requests/excuse?tab=attendance", "/attendance"]]) {
        await nav(page, `${BASE}${from}`);
        const u = new URL(page.url());
        console.log(`  ${from} lands on ${u.pathname}${u.search}${`${u.pathname}${u.search}`.startsWith(want) ? "" : "  <-- expected " + want}`);
      }
    }
    await ctx.close();
  }
}

/**
 * Phase 6d fixture: an office pin and this month's check-ins for one person (in this throwaway profile).
 * Day 1 is an older stamp that names nobody; every third day is late.
 */
function attendanceFixture(employeeId, now = new Date()) {
  const pad = n => String(n).padStart(2, "0");
  const out = { "opshub-demo-company-location": JSON.stringify({ name: "Demo office", radius: "150", lat: 30.0444, lng: 31.2357 }) };
  for (let d = 1; d < now.getDate(); d++) {
    const date = new Date(now.getFullYear(), now.getMonth(), d);
    if (date.getDay() === 5) continue; // Friday off
    if (d % 7 === 4) continue; // an absence now and then
    const late = d % 3 === 0;
    const at = (h, m) => new Date(now.getFullYear(), now.getMonth(), d, h, m).toISOString();
    const who = d === 1 ? {} : { employeeId };
    out[`opshub-demo-attendance-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(d)}`] = JSON.stringify({
      checkIn: { at: at(late ? 11 : 10, late ? 35 : 52), distance: 38, accuracy: 16, waived: false, kind: "office", ...who },
      checkOut: { at: at(19, 4), distance: 41, accuracy: 18, waived: false, kind: "office", ...who },
      ...(late ? { deductionNote: "Traffic on the ring road" } : {}),
    });
  }
  return out;
}

const OFFICE_GEO = { geolocation: { latitude: 30.0445, longitude: 31.2358, accuracy: 15 }, permissions: ["geolocation"] };

/** Phase 6d: Attendance (employee view): Today, check-in, Month, day sheet, late dialog. */
async function runAttendanceScreenshots(browser) {
  for (const [kind, opts] of VIEWPORTS_6C) {
    const ctx = await browser.newContext({ ...opts, ...OFFICE_GEO });
    const page = await ctx.newPage();
    page.on("pageerror", e => console.log(`  ${kind} pageerror: ${String(e.message).slice(0, 240)}`));
    page.on("console", m => { if (m.type() === "error") console.log(`  ${kind} console error: ${m.text().slice(0, 200)}`); });
    await signInAs(page, "ahmed-khalil", attendanceFixture("ahmed-khalil"));
    await nav(page, `${BASE}/attendance`);
    await captureBoth(page, kind, "attendance-today");
    await page.getByRole("button", { name: /^Check in/ }).first().click();
    await page.waitForTimeout(1500);
    for (let i = 0; i < 3 && await page.getByRole("dialog").count(); i++) { await captureBoth(page, kind, "attendance-checkin-dialog", false); await page.keyboard.press("Escape"); await page.waitForTimeout(300); }
    await captureBoth(page, kind, "attendance-checked-in");
    await page.getByRole("tab", { name: "Month" }).click(); await page.waitForTimeout(800);
    console.log(`  ${kind} month tab in URL: ${new URL(page.url()).searchParams.get("tab") === "month" ? "yes" : "NO"}`);
    await captureBoth(page, kind, "attendance-month");
    const lateDay = page.getByRole("button", { name: /min late/ }).first();
    if (await lateDay.count()) {
      await dialogShot(page, kind, "attendance-day-sheet", () => lateDay.click());
      await checkFocusReturn(page, `${kind} attendance day sheet`, lateDay, () => lateDay.click());
    }
    console.log(`  ${kind} /attendance h1 count: ${await page.locator("h1").count()}`);
    // Phase 6e: the own profile shows the same month figures as Attendance (critique PF-F1).
    const firstDeduction = async () => ((await page.locator("main").innerText()).match(/−[\d.]+d/) ?? ["none"])[0];
    const onAttendance = await firstDeduction();
    await nav(page, `${BASE}/profile?tab=attendance`);
    const onProfile = await firstDeduction();
    console.log(`  ${kind} deductions: Attendance ${onAttendance}, profile ${onProfile}${onAttendance === onProfile ? "" : "  <-- MISMATCH"}`);
    await ctx.close();

    // Late arrival: a fixed clock on a working Thursday at 11:47, no excuse that day.
    const late = await browser.newContext({ ...opts, ...OFFICE_GEO });
    const lp = await late.newPage();
    await lp.clock.install({ time: new Date(2026, 11, 10, 11, 47) });
    // Nour: the demo seed gives Ahmed an approved excuse for "today", which (correctly) covers the lateness.
    await signInAs(lp, "nour-adel", attendanceFixture("nour-adel", new Date(2026, 11, 10)));
    await nav(lp, `${BASE}/attendance`);
    await lp.getByRole("button", { name: /^Check in/ }).first().click();
    await lp.waitForTimeout(1500);
    if (await lp.getByRole("dialog").count()) {
      await captureBoth(lp, kind, "attendance-late-dialog", false);
      await lp.keyboard.press("Escape"); await lp.waitForTimeout(300);
      console.log(`  ${kind} late dialog closes with Esc: ${await lp.getByRole("dialog").count() ? "NO" : "yes"}`);
    } else {
      console.log(`  ${kind} late dialog did not open  <-- check`);
      console.log(`  ${kind} page says: ${(await lp.locator("main").innerText()).replace(/\s+/g, " ").slice(0, 400)}`);
    }
    await late.close();
  }
}

/** Phase 6d: Finance: attendance per employee (only stamps that name them), day sheet, all employees, supplies. */
async function runFinanceScreenshots(browser) {
  for (const [kind, opts] of VIEWPORTS_6C) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    page.on("pageerror", e => console.log(`  ${kind} pageerror: ${String(e.message).slice(0, 240)}`));
    page.on("console", m => { if (m.type() === "error") console.log(`  ${kind} console error: ${m.text().slice(0, 200)}`); });
    await signInAs(page, "layla-hassan", attendanceFixture("ahmed-khalil"));
    await nav(page, `${BASE}/finance`);
    await captureBoth(page, kind, "finance-attendance");
    await page.locator("#finance-employee").click(); await page.waitForTimeout(300);
    await page.getByRole("option", { name: /^Ahmed Khalil/ }).click(); await page.waitForTimeout(600);
    await captureBoth(page, kind, "finance-ahmed");
    const day = page.getByRole("button", { name: /min late/ }).first();
    if (await day.count()) await dialogShot(page, kind, "finance-day-sheet", () => day.click());
    const show = kind === "desktop" ? page.getByRole("button", { name: /^Show/ }).first() : page.locator("ul li button[aria-current]").first();
    if (await show.count()) { await show.click(); await page.waitForTimeout(600); }
    for (const [tab, key] of [[/Month end/, "month-end"], [/Salaries/, "salaries"]]) {
      await page.getByRole("tab", { name: tab }).click(); await page.waitForTimeout(800);
      console.log(`  ${kind} ${key} tab in URL: ${new URL(page.url()).searchParams.get("tab") === key ? "yes" : "NO"}`);
      await captureBoth(page, kind, `finance-${key}`);
    }
    await page.getByRole("tab", { name: /Supplies/ }).click(); await page.waitForTimeout(800);
    console.log(`  ${kind} supplies tab in URL: ${new URL(page.url()).searchParams.get("tab") === "supplies" ? "yes" : "NO"}`);
    await captureBoth(page, kind, "finance-supplies");
    console.log(`  ${kind} /finance h1 count: ${await page.locator("h1").count()}`);
    await ctx.close();
  }
}

/** Phase 6e: synthetic supply requests (urgent, in progress, done with cost, cancelled) from two people. */
function suppliesFixture(now = new Date()) {
  const at = (daysAgo, h) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, h, 15).toISOString();
  const req = (id, who, name, role, items, urgency, status, daysAgo, extra = {}) => ({
    id, employeeId: who, employeeName: name, employeeRole: role, items, urgency, status, adminNote: "",
    updatedById: "", updatedByName: "", createdAt: at(daysAgo, 10), updatedAt: at(daysAgo, 12), ...extra,
  });
  return { opshub_office_supplies_v1: JSON.stringify([
    req("supply-fx-1", "ahmed-khalil", "Ahmed Khalil", "Broker", [{ name: "Blue pens", quantity: "10", notes: "Pilot G2 if possible" }, { name: "A4 paper", quantity: "2 reams", notes: "" }], "Urgent", "New", 0),
    req("supply-fx-2", "nour-adel", "Nour Adel", "Broker", [{ name: "Phone charger", quantity: "1", notes: "USB-C, 25 W" }], "Normal", "In Progress", 2, { updatedByName: "Youssef Tarek" }),
    req("supply-fx-3", "ahmed-khalil", "Ahmed Khalil", "Broker", [{ name: "Stapler", quantity: "1", notes: "" }, { name: "Staples", quantity: "3 boxes", notes: "" }, { name: "Sticky notes", quantity: "5", notes: "yellow" }], "Normal", "Done", 6, { cost: 350, updatedByName: "Youssef Tarek" }),
    req("supply-fx-4", "nour-adel", "Nour Adel", "Broker", [{ name: "Desk lamp", quantity: "1", notes: "" }], "Normal", "Cancelled", 9, { adminNote: "We have spare lamps in the store room.", updatedByName: "Youssef Tarek" }),
  ]) };
}

/** Phase 6e: Office Supplies for the office team (manage + cost) and for a requester. */
async function runSuppliesScreenshots(browser) {
  for (const [kind, opts] of VIEWPORTS_6C) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    page.on("pageerror", e => console.log(`  ${kind} pageerror: ${String(e.message).slice(0, 240)}`));
    page.on("console", m => { if (m.type() === "error") console.log(`  ${kind} console error: ${m.text().slice(0, 200)}`); });
    await signInAs(page, "youssef-tarek", suppliesFixture());
    await nav(page, `${BASE}/office-supplies`);
    await captureBoth(page, kind, "supplies-manager");
    console.log(`  ${kind} /office-supplies h1 count: ${await page.locator("h1").count()}`);
    await dialogShot(page, kind, "supplies-form-errors", async () => {
      await page.getByRole("button", { name: "New request" }).first().click(); await page.waitForTimeout(300);
      await page.locator("#supply-item-0-qty").fill("");
      await page.getByRole("button", { name: "Add another item" }).click();
      await page.locator("#supply-item-1-notes").fill("blue");
      await page.getByRole("button", { name: "Send request" }).click();
    });
    const open = kind === "desktop" ? page.getByRole("button", { name: /^Details of Nour Adel/ }).first() : page.locator("ul li button").nth(1);
    await dialogShot(page, kind, "supplies-details", () => open.click());
    await checkFocusReturn(page, `${kind} supplies details`, open, () => open.click());
    await page.getByRole("tab", { name: /^In progress/ }).click(); await page.waitForTimeout(400);
    console.log(`  ${kind} tab in URL: ${new URL(page.url()).searchParams.get("tab") === "in-progress" ? "yes" : "NO"}`);
    if (kind === "desktop") {
      await page.getByRole("combobox", { name: /^Status of Nour Adel/ }).click(); await page.waitForTimeout(200);
      await page.getByRole("option", { name: "Done" }).click(); await page.waitForTimeout(300);
      await page.locator("#supply-cost").fill("-5");
      await page.getByRole("button", { name: "Mark done" }).click();
      await captureBoth(page, kind, "supplies-cost-error", false);
      await page.locator("#supply-cost").fill("420");
      await page.getByRole("button", { name: "Mark done" }).click(); await page.waitForTimeout(400);
      console.log(`  ${kind} after Done: ${(await page.getByRole("status").first().innerText().catch(() => "")).trim()}`);
    }
    await page.getByRole("tab", { name: /^Cancelled/ }).click(); await page.waitForTimeout(300);
    await page.getByRole("tab", { name: /^New/ }).click(); await page.waitForTimeout(300);
    await page.locator('input[type="search"]').first().fill("nothing-matches");
    await captureBoth(page, kind, "supplies-no-match", false);
    await ctx.close();

    const own = await newPage6c(browser, opts, kind, "ahmed-khalil");
    await own.page.evaluate(v => localStorage.setItem("opshub_office_supplies_v1", v), suppliesFixture().opshub_office_supplies_v1);
    await nav(own.page, `${BASE}/office-supplies`);
    await captureBoth(own.page, kind, "supplies-requester");
    console.log(`  ${kind} requester sees others: ${await own.page.getByText("Nour Adel").count() ? "YES <-- check" : "no"}; status selects: ${await own.page.getByRole("combobox", { name: /^Status of/ }).count()}`);
    await own.page.evaluate(() => localStorage.setItem("opshub_office_supplies_v1", "[]"));
    await nav(own.page, `${BASE}/office-supplies`);
    await captureBoth(own.page, kind, "supplies-empty", false);
    await own.ctx.close();
  }
}

/** Phase 6e: a DM (Karim ↔ Ahmed) over two days with a photo-less thread, and a group made by Omar. */
function chatFixture(now = new Date()) {
  const t = (daysAgo, h, m) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, h, m).toISOString();
  const members = [{ id: "karim-mansour", name: "Karim Mansour" }, { id: "ahmed-khalil", name: "Ahmed Khalil" }];
  const msg = (id, conv, who, name, text, at, readBy) => ({ id, conversationId: conv, senderId: who, senderName: name, text, sentAt: at, readBy });
  const dm = [
    msg("fx-m1", "chat-fx-dm", "ahmed-khalil", "Ahmed Khalil", "Good morning. The Haddad family confirmed the visit.", t(1, 9, 2), ["ahmed-khalil", "karim-mansour"]),
    msg("fx-m2", "chat-fx-dm", "ahmed-khalil", "Ahmed Khalil", "Meeting at 4 at the New Capital site.", t(1, 9, 3), ["ahmed-khalil", "karim-mansour"]),
    msg("fx-m3", "chat-fx-dm", "karim-mansour", "Karim Mansour", "Great. Bring the payment plan sheet.", t(1, 9, 20), ["karim-mansour", "ahmed-khalil"]),
    msg("fx-m4", "chat-fx-dm", "ahmed-khalil", "Ahmed Khalil", "Done. They want a second visit next week.", t(0, 8, 45), ["ahmed-khalil"]),
  ];
  const group = [
    msg("fx-g1", "chat-fx-group", "omar-nasser", "Omar Nasser", "Team: targets review at 5 today.", t(0, 7, 30), ["omar-nasser"]),
  ];
  return {
    opshub_chat_conversations_v1: JSON.stringify([
      { id: "chat-fx-dm", kind: "direct", name: "", members, createdAt: t(3, 9, 0), createdById: "ahmed-khalil", createdByName: "Ahmed Khalil", lastMessageAt: dm[3].sentAt, lastMessageText: dm[3].text, lastMessageSenderId: "ahmed-khalil" },
      { id: "chat-fx-group", kind: "group", name: "Sales Team", members: [...members, { id: "omar-nasser", name: "Omar Nasser" }], createdAt: t(5, 9, 0), createdById: "omar-nasser", createdByName: "Omar Nasser", lastMessageAt: group[0].sentAt, lastMessageText: group[0].text, lastMessageSenderId: "omar-nasser" },
    ]),
    "opshub_chat_messages_v1_chat-fx-dm": JSON.stringify(dm),
    "opshub_chat_messages_v1_chat-fx-group": JSON.stringify(group),
  };
}

/** Phase 6e: /chat: list, open thread, send (must show at once), an incoming message while open. */
async function runChatScreenshots(browser) {
  for (const [kind, opts] of VIEWPORTS_6C) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    page.on("pageerror", e => console.log(`  ${kind} pageerror: ${String(e.message).slice(0, 240)}`));
    page.on("console", m => { if (m.type() === "error") console.log(`  ${kind} console error: ${m.text().slice(0, 200)}`); });
    await signInAs(page, "karim-mansour", chatFixture());
    await nav(page, `${BASE}/chat`);
    await captureBoth(page, kind, "chat-list", false);
    console.log(`  ${kind} /chat h1 count: ${await page.locator("h1").count()}`);
    await page.getByRole("button", { name: /Ahmed Khalil/ }).first().click(); await page.waitForTimeout(500);
    await captureBoth(page, kind, "chat-thread", false);
    const composer = page.locator("textarea").first();
    await composer.fill("Sent from the screenshot check");
    await composer.press("Enter"); await page.waitForTimeout(500);
    console.log(`  ${kind} sent message shows in the open thread: ${await page.getByText("Sent from the screenshot check", { exact: true }).count() ? "yes" : "NO  <-- CH-F1"}`);
    await composer.fill("line one");
    await composer.press("Shift+Enter");
    console.log(`  ${kind} Shift+Enter keeps the draft: ${(await composer.inputValue()).includes("\n") ? "yes" : "NO"}`);
    await composer.fill("");
    await page.evaluate(() => {
      const key = "opshub_chat_messages_v1_chat-fx-dm";
      const list = JSON.parse(localStorage.getItem(key) ?? "[]");
      list.push({ id: "fx-incoming", conversationId: "chat-fx-dm", senderId: "ahmed-khalil", senderName: "Ahmed Khalil", text: "Incoming while the thread is open", sentAt: new Date().toISOString(), readBy: ["ahmed-khalil"] });
      localStorage.setItem(key, JSON.stringify(list));
      window.dispatchEvent(new Event("opshub_chat_changed"));
    });
    await page.waitForTimeout(500);
    const readBy = await page.evaluate(() => JSON.parse(localStorage.getItem("opshub_chat_messages_v1_chat-fx-dm") ?? "[]").find(m => m.id === "fx-incoming")?.readBy ?? []);
    console.log(`  ${kind} incoming message shows: ${await page.getByText("Incoming while the thread is open", { exact: true }).count() ? "yes" : "NO"}; marked read: ${readBy.includes("karim-mansour") ? "yes" : "NO"}`);
    await captureBoth(page, kind, "chat-after-send", false);
    if (PHASE === "7") await chatPhase7Checks(page, kind);
    await ctx.close();
  }
}

/** Phase 7 A5 / A6: a failed save, the message menu, and a thread inside the top-bar panel. */
async function chatPhase7Checks(page, kind) {
  // A5: storage full → the message shows its error, the draft stays, and it is never "Sent".
  await page.evaluate(() => {
    const orig = Storage.prototype.setItem;
    window.__restoreSetItem = () => { Storage.prototype.setItem = orig; };
    Storage.prototype.setItem = function (k, v) {
      if (String(k).startsWith("opshub_chat_messages")) throw new DOMException("full", "QuotaExceededError");
      return orig.call(this, k, v);
    };
  });
  const composer = page.locator("textarea").first();
  await composer.fill("This one cannot be saved");
  await composer.press("Enter"); await page.waitForTimeout(500);
  const failedShown = await page.getByText(/^Not sent: this browser's storage is full/).count();
  console.log(`  ${kind} A5 failed save shows an error: ${failedShown ? "yes" : "NO"}; draft kept: ${(await composer.inputValue()) === "This one cannot be saved" ? "yes" : "NO"}`);
  await captureBoth(page, kind, "chat-send-failed", false);
  await page.evaluate(() => window.__restoreSetItem());
  await composer.fill("");
  // A5: the message menu on my own message.
  const menu = page.locator("div.group\\/msg", { hasText: "Sent from the screenshot check" }).getByRole("button", { name: /^Actions for the message/ });
  await menu.click({ force: true }); await page.waitForTimeout(300);
  console.log(`  ${kind} A5 menu items: ${(await page.getByRole("menuitem").allInnerTexts()).join(" | ")}`);
  await captureBoth(page, kind, "chat-message-menu", false);
  await page.keyboard.press("Escape");
  // A6: the top-bar panel uses the same thread.
  await nav(page, `${BASE}/leads`);
  await page.getByRole("button", { name: /^Chats/ }).click(); await page.waitForTimeout(400);
  await page.getByRole("dialog", { name: "Chats" }).getByRole("button", { name: /Ahmed Khalil/ }).first().click(); await page.waitForTimeout(500);
  await captureBoth(page, kind, "chat-panel-thread", false);
  await page.locator("[role=dialog][aria-label=Chats] textarea").focus();
  await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  const backToList = await page.getByRole("dialog", { name: "Chats" }).getByRole("heading", { name: "Chats" }).count();
  await page.getByRole("dialog", { name: "Chats" }).locator("input").first().focus();
  await page.keyboard.press("Escape"); await page.waitForTimeout(300);
  const focused = await page.evaluate(() => document.activeElement?.hasAttribute("data-chat-launcher"));
  console.log(`  ${kind} A6 panel Esc: thread → list ${backToList ? "yes" : "NO"}; list → closed, focus on Chats button ${focused ? "yes" : "NO"}`);
}

/**
 * Phase 7 Step B: sign-in and public pages, every state, desktop + 390 px, light + dark, with an
 * overflow check each. Data: scripts/fixtures/public-fixture.mjs (+ the recruitment fixture).
 * Controls are found by role / type so the suite runs against the old and the new pages alike.
 */
async function runPublicScreenshots(browser) {
  const { recruitmentFixture } = await import(new URL("scripts/fixtures/recruitment-fixture.mjs", rootUrl).href);
  const { publicFixture } = await import(new URL("scripts/fixtures/public-fixture.mjs", rootUrl).href);
  const fx = publicFixture(SEED_EMPLOYEES, recruitmentFixture());
  const step = async (label, fn) => {
    try { await fn(); } catch (e) { console.log(`  ${label}: FAILED ${String(e.message).split("\n")[0].slice(0, 200)}`); }
  };
  const fresh = async (page, extra = {}) => {
    await nav(page, `${BASE}/login`);
    await page.evaluate(({ storage, extra }) => {
      localStorage.clear();
      sessionStorage.clear();
      for (const [k, v] of Object.entries({ ...storage, ...extra })) localStorage.setItem(k, v);
    }, { storage: fx.storage, extra });
  };
  const button = (page, name) => page.getByRole("button", { name }).first();

  for (const [kind, opts] of VIEWPORTS_6C) {
    const ctx = await browser.newContext({ ...opts, permissions: [] });
    const page = await ctx.newPage();
    page.on("pageerror", e => console.log(`  ${kind} pageerror: ${String(e.message).slice(0, 240)}`));
    page.on("console", m => { if (m.type() === "error" && !/tile|leaflet|ERR_/i.test(m.text())) console.log(`  ${kind} console error: ${m.text().slice(0, 200)}`); });

    // ── Sign in ──
    await step(`${kind} login`, async () => {
      await fresh(page);
      await nav(page, `${BASE}/login`);
      await captureBoth(page, kind, "login");
      await page.locator("input[type=email]").fill("nobody@example.com");
      await page.locator("input[type=password]").first().fill("wrong-password-1");
      await page.locator("button[type=submit]").click();
      await page.waitForTimeout(2500);
      await captureBoth(page, kind, "login-error");
      await nav(page, `${BASE}/login?ended=1`);
      await captureBoth(page, kind, "login-ended");
    });
    await step(`${kind} forgot`, async () => {
      await nav(page, `${BASE}/forgot-password`);
      await captureBoth(page, kind, "forgot");
      await page.locator("input[type=email]").fill("someone@example.com");
      await page.locator("button[type=submit]").click();
      await page.waitForTimeout(800);
      await captureBoth(page, kind, "forgot-sent");
    });
    await step(`${kind} change password`, async () => {
      await fresh(page, { opshub_session: JSON.stringify({ employeeId: fx.mustChange, expiresAt: new Date(Date.now() + 3600e3).toISOString() }) });
      await nav(page, `${BASE}/change-password`);
      await captureBoth(page, kind, "change-password");
      const pw = page.locator("input[type=password]");
      if (await pw.count() >= 3) {
        await pw.nth(0).fill("Wrong-current-1");
        await pw.nth(1).fill("short1");
        await pw.nth(2).fill("short2");
        await captureBoth(page, kind, "change-password-typing");
        await page.locator("button[type=submit]").click();
        await page.waitForTimeout(1500);
        await captureBoth(page, kind, "change-password-error");
      }
    });

    // ── Welcome link ──
    await step(`${kind} welcome`, async () => {
      await fresh(page);
      await nav(page, `${BASE}/welcome/${fx.welcome.valid.token}`);
      await captureBoth(page, kind, "welcome-verify");
      await page.locator("input:visible").first().fill("wrong@example.com");
      await button(page, /verify|continue/i).click();
      await page.waitForTimeout(600);
      await captureBoth(page, kind, "welcome-verify-error");
      await page.locator("input:visible").first().fill(fx.welcomeEmail);
      await button(page, /verify|continue/i).click();
      await page.waitForTimeout(800);
      await captureBoth(page, kind, "welcome-details");
      const next = page.getByRole("button", { name: /^(continue|next)/i });
      if (await next.count()) { await next.first().click(); await page.waitForTimeout(600); }
      const pw = page.locator("input[type=password]");
      if (await pw.count()) {
        await pw.nth(0).fill("Weak");
        await captureBoth(page, kind, "welcome-password");
      }
      for (const state of ["expired", "used"]) {
        await nav(page, `${BASE}/welcome/${fx.welcome[state].token}`);
        await captureBoth(page, kind, `welcome-${state}`);
      }
      await nav(page, `${BASE}/welcome/wel_no_such_token`);
      await captureBoth(page, kind, "welcome-invalid");
    });

    // ── Apply ── (every step, errors, a fresh graduate without jobs, review, success)
    await step(`${kind} apply`, async () => {
      await fresh(page);
      await nav(page, `${BASE}/apply/${fx.applyLinks.open}`);
      await captureBoth(page, kind, "apply");
      const next = () => page.getByRole("button", { name: /^next/i }).click();
      const pick = async (id, option) => {
        await page.locator(`#${id}`).click();
        await page.getByRole("option", { name: option, exact: true }).click();
        await page.waitForTimeout(150);
      };
      const png = { name: "photo.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAeUlEQVR4nO3PwQkAIBDAsNvUcXy6skP4CEKhA6Szzv664YIGtKABLWhACxrQgga0oAEtaEALGtCCBrSgAS1oQAsa0IIGtKABLWhACxrQgga0oAEtaEALGtCCBrSgAS1oQAsa0IIGtKABLWhACxrQgga0oAEtaEALHrumOFFaqCgy4gAAAABJRU5ErkJggg==", "base64") };
      if (!(await page.getByRole("button", { name: /^next/i }).count())) return; // old single-page form
      await next(); await page.waitForTimeout(500);
      await captureBoth(page, kind, "apply-step1-errors");
      await page.locator("#ap-photo").setInputFiles(png);
      await page.locator("#ap-name").fill("Mariam Hassan Ali");
      await page.locator("#ap-email").fill(`mariam.${kind}@example.com`);
      await page.locator("#ap-phone").fill("01055554444");
      await pick("ap-dob-day", "14"); await pick("ap-dob-month", "March"); await pick("ap-dob-year", "2001");
      await pick("ap-gender", "Female"); await pick("ap-marital", "Single");
      await page.locator("#ap-address").fill("Sheikh Zayed, Giza");
      await page.waitForTimeout(400);
      await captureBoth(page, kind, "apply-step1-filled");
      await next(); await page.waitForTimeout(500);
      await pick("ap-years", "Fresh graduate");
      await captureBoth(page, kind, "apply-step2-fresh");
      await next(); await page.waitForTimeout(500);
      await pick("ap-qual", "Bachelor");
      await page.locator("#ap-uni").fill("Cairo University");
      await page.locator("#ap-gpa").fill("Very good");
      await pick("ap-heard", "LinkedIn");
      await page.locator("#ap-certs").fill("None");
      await page.locator("#ap-hobby").fill("Swimming"); await page.keyboard.press("Enter");
      await captureBoth(page, kind, "apply-step3");
      await next(); await page.waitForTimeout(500);
      await page.locator("#ap-id-front").setInputFiles(png);
      await page.locator("#ap-id-back").setInputFiles(png);
      await page.locator("#ap-cv").setInputFiles({ name: "Mariam_Hassan_CV.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF") });
      await page.waitForTimeout(600);
      await captureBoth(page, kind, "apply-step4");
      await next(); await page.waitForTimeout(500);
      await captureBoth(page, kind, "apply-review");
      await page.getByRole("button", { name: /send application/i }).click();
      await page.waitForTimeout(800);
      await captureBoth(page, kind, "apply-success");
    });
    await step(`${kind} apply closed`, async () => {
      await nav(page, `${BASE}/apply/${fx.applyLinks.expired}`);
      await captureBoth(page, kind, "apply-expired");
      await nav(page, `${BASE}/apply/app_no_such_link`);
      await captureBoth(page, kind, "apply-invalid");
    });

    // ── Application status ──
    await step(`${kind} status`, async () => {
      await nav(page, `${BASE}/apply/status`);
      await captureBoth(page, kind, "status");
      for (const [name, q] of [["status-interview", fx.refs.interview], ["status-accepted", fx.refs.accepted], ["status-not-found", "ZZZZ9999"]]) {
        await nav(page, `${BASE}/apply/status`);
        await page.locator("input:visible").first().fill(q);
        await page.locator("button[type=submit]").click();
        await page.waitForTimeout(800);
        await captureBoth(page, kind, name);
      }
    });

    // ── Exam ──
    await step(`${kind} exam`, async () => {
      await fresh(page);
      await nav(page, `${BASE}/exam/${fx.exams.fresh}`);
      await captureBoth(page, kind, "exam-verify");
      await page.locator("input:visible").first().fill(fx.candidateEmail);
      await button(page, /verify|continue/i).click();
      await page.waitForTimeout(800);
      await captureBoth(page, kind, "exam-rules");
      const ack = page.getByRole("checkbox");
      if (await ack.count()) await ack.first().check();
      await button(page, /start exam/i).click();
      await page.waitForTimeout(1200);
      const area = page.locator("textarea:visible");
      if (await area.count()) { await area.first().fill("I explain what the payment plan includes before talking about price."); await page.waitForTimeout(1200); }
      await captureBoth(page, kind, "exam-question", false);
      const early = page.getByRole("button", { name: /^submit exam$/i }).last();
      if (await early.count()) {
        await early.click(); await page.waitForTimeout(500);
        await captureBoth(page, kind, "exam-submit-confirm", false);
        await page.keyboard.press("Escape"); await page.waitForTimeout(300);
      }
      for (const state of ["locked", "submitted"]) {
        await fresh(page);
        await nav(page, `${BASE}/exam/${fx.exams[state]}`);
        await captureBoth(page, kind, `exam-${state}`);
      }
      await nav(page, `${BASE}/exam/exam_no_such_token`);
      await captureBoth(page, kind, "exam-invalid");
    });

    // ── Live tracking ──
    await step(`${kind} tracking`, async () => {
      const sessionFor = who => ({ opshub_session: JSON.stringify({ employeeId: who, expiresAt: new Date(Date.now() + 3600e3).toISOString() }) });
      await fresh(page);
      await nav(page, `${BASE}/tracking/${fx.visits.live}`);
      await captureBoth(page, kind, "tracking-signed-out", false);
      await fresh(page, sessionFor("adam-wael"));
      await nav(page, `${BASE}/tracking/${fx.visits.live}`);
      await captureBoth(page, kind, "tracking-denied", false);
      await fresh(page, sessionFor("karim-mansour"));
      for (const state of ["live", "stale", "none"]) {
        // The live reading must be seconds old when the page opens (the suite runs for minutes).
        if (state === "live") await page.evaluate(id => {
          const k = "opshub-demo-requests-v1";
          const st = JSON.parse(localStorage.getItem(k));
          const v = st.visits.find(x => x.id === id);
          v.liveLocation.updatedAt = new Date(Date.now() - 15e3).toISOString();
          localStorage.setItem(k, JSON.stringify(st));
        }, fx.visits.live);
        await nav(page, `${BASE}/tracking/${fx.visits[state]}`);
        await page.waitForTimeout(2500);
        await captureBoth(page, kind, `tracking-${state}`, false);
      }
    });

    await ctx.close();
  }
}


// ── Phase 8 ──────────────────────────────────────────────────────────────────

const AXE_PATH = join(ROOT, "node_modules", "axe-core", "axe.min.js");
const APP_ROUTES = [
  "/", "/attendance", "/requests", "/meetings", "/crm/tasks", "/crm/requests", "/crm/performance", "/leads", "/deals",
  "/sales-target", "/client-lifecycle", "/approvals", "/hr", "/hr?tab=recruitment", "/hr?tab=approvals", "/finance",
  "/office-supplies", "/chat", "/announcements", "/notifications", "/profile", "/admin", "/admin?tab=permissions",
  "/admin?tab=company", "/admin?tab=task-rules",
];

/**
 * Phase 8: every changed page, desktop + 390 px, light + dark, overflow logged by captureBoth.
 * Keys: exam (A3 time limit), apply (A4 draft + A5 month/year selects), contact (A1 footer + Settings › Company),
 * arabic (A6 typed Arabic in chat and a lead note), pages (Deals, Notifications, Leads, Settings › Users after B1/B2).
 * The contact step POSTs to the running server with SETTINGS_KEY (the server's OPSHUB_SETTINGS_KEY); skipped without it.
 */
async function runPhase8Screenshots(browser) {
  const { recruitmentFixture } = await import(new URL("scripts/fixtures/recruitment-fixture.mjs", rootUrl).href);
  const { publicFixture } = await import(new URL("scripts/fixtures/public-fixture.mjs", rootUrl).href);
  const fx = publicFixture(SEED_EMPLOYEES, recruitmentFixture());
  const step = async (label, fn) => {
    try { await fn(); } catch (e) { console.log(`  ${label}: FAILED ${String(e.message).split("\n")[0].slice(0, 200)}`); }
  };
  const seed = async (page, extra = {}) => {
    await nav(page, `${BASE}/login`);
    await page.evaluate(({ storage, extra }) => {
      localStorage.clear(); sessionStorage.clear();
      for (const [k, v] of Object.entries({ ...storage, ...extra })) localStorage.setItem(k, v);
    }, { storage: fx.storage, extra });
  };

  if (want("contact")) {
    const key = process.env.SETTINGS_KEY ?? "";
    const res = !key ? { ok: false, status: "SETTINGS_KEY not given, skipped" } : await fetch(`${BASE}/api/settings/company`, {
      method: "POST", headers: { "content-type": "application/json", "x-opshub-settings-key": key },
      body: JSON.stringify({ supportPhone: "01000000000", supportEmail: "hr@example.com", updatedBy: "Screenshots" }),
    }).catch(e => ({ ok: false, status: String(e.message) }));
    console.log(`  contact: POST ${res.ok ? "saved" : `refused (${res.status})`}`);
  }

  for (const [kind, opts] of VIEWPORTS_6C) {
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage();
    page.on("pageerror", e => console.log(`  ${kind} pageerror: ${String(e.message).slice(0, 240)}`));

    if (want("exam")) {
      await step(`${kind} exam rules`, async () => {
        await seed(page);
        await nav(page, `${BASE}/exam/${fx.exams.timed}`);
        await page.locator("input").first().fill(fx.candidateEmail);
        await page.locator("form button[type=submit], button:has-text('Continue')").first().click();
        await page.waitForTimeout(1200);
        await captureBoth(page, kind, "p8-exam-rules-time-limit");
      });
      await step(`${kind} exam countdown`, async () => {
        await seed(page);
        await nav(page, `${BASE}/exam/${fx.exams.warning}`);
        await captureBoth(page, kind, "p8-exam-countdown-warning", false);
      });
      await step(`${kind} exam time up`, async () => {
        await seed(page);
        await nav(page, `${BASE}/exam/${fx.exams.timeup}`);
        await captureBoth(page, kind, "p8-exam-time-up");
      });
      await step(`${kind} exam locked, timer paused`, async () => {
        await seed(page);
        await nav(page, `${BASE}/exam/${fx.exams.lockedTimed}`);
        const paused = await page.getByTestId("exam-timer-paused").textContent().catch(() => null);
        console.log(`  ${kind} locked exam: ${paused ? `"${paused.trim()}"` : "NO PAUSED LINE  <-- CHECK"}`);
        await captureBoth(page, kind, "p8-exam-locked-timer-paused");
      });
    }

    if (want("apply")) {
      await step(`${kind} apply draft`, async () => {
        const savedAt = new Date().toISOString();
        const form = { fullName: "Mariam Adel", email: "mariam@example.com", phone: "01012345678", birthDate: "1998-04-12",
          gender: "Female", maritalStatus: "Single", militaryStatus: "", address: "١٢ شارع التسعين، القاهرة الجديدة",
          jobTitle: "Sales Executive", yearsOfExperience: "2", isFreelance: false, qualification: "", university: "", gpa: "", certificates: "", howDidYouHear: "" };
        const draft = { savedAt, step: 1, form, hobbies: [], work: [{ companyName: "Nile Homes", jobTitle: "Sales agent", from: "2023-02", to: "2022-06", responsibilities: "" }] };
        await seed(page, { [`opshub_apply_draft:${fx.applyLinks.open}`]: JSON.stringify(draft) });
        await nav(page, `${BASE}/apply/${fx.applyLinks.open}`);
        await captureBoth(page, kind, "p8-apply-draft-restored");
        await page.getByRole("button", { name: /^(next|continue)/i }).first().click().catch(() => {});
        await page.waitForTimeout(800);
        await captureBoth(page, kind, "p8-apply-month-year-error");
      });
    }

    if (want("contact")) {
      await step(`${kind} footer contact`, async () => {
        await seed(page);
        await nav(page, `${BASE}/apply/status`);
        await captureBoth(page, kind, "p8-footer-contact");
      });
    }
    await ctx.close();
  }

  // Signed-in pages
  for (const [kind, opts] of VIEWPORTS_6C) {
    if (want("contact")) {
      await step(`${kind} settings company`, async () => {
        const { ctx, page } = await newPage6c(browser, opts, kind, "karim-mansour");
        await nav(page, `${BASE}/admin?tab=company`);
        await captureBoth(page, kind, "p8-settings-company");
        await ctx.close();
      });
    }
    if (want("pages")) {
      const { ctx, page } = await newPage6c(browser, opts, kind, "karim-mansour");
      for (const [name, url] of [["deals", "/client-lifecycle?tab=deals"], ["notifications", "/notifications"], ["leads", "/leads"], ["settings-users", "/admin?tab=users"], ["settings-roles", "/admin?tab=permissions"]]) {
        await step(`${kind} ${name}`, async () => { await nav(page, `${BASE}${url}`); await captureBoth(page, kind, `p8-${name}`, false); });
      }
      await ctx.close();
    }
    if (want("arabic")) {
      await step(`${kind} arabic chat`, async () => {
        const ctx = await browser.newContext(opts);
        const page = await ctx.newPage();
        await signInAs(page, "karim-mansour", chatFixture());
        await nav(page, `${BASE}/chat`);
        await page.getByRole("button", { name: /Ahmed Khalil/ }).first().click();
        await page.waitForTimeout(800);
        const box = page.locator("textarea").first();
        await box.fill("صباح الخير يا عمر، الاجتماع مع العميل الساعة ٣ في التجمع. Please confirm.");
        await box.press("Enter");
        await page.waitForTimeout(800);
        await captureBoth(page, kind, "p8-chat-arabic", false);
        await ctx.close();
      });
    }
  }
}

/**
 * Phase 8 B1: accessibility audit of every page (axe-core WCAG 2.1 A/AA in light and dark, one h1,
 * keyboard focus visible on the first 30 Tab stops, reduced motion, sideways overflow at 390 px).
 * Writes docs/screenshots/phase-8/a11y-report.json and prints a summary per rule.
 */
async function runA11yAudit(browser) {
  const { readFileSync, writeFileSync } = await import("fs");
  const axeSource = readFileSync(AXE_PATH, "utf8");
  const { recruitmentFixture } = await import(new URL("scripts/fixtures/recruitment-fixture.mjs", rootUrl).href);
  const { publicFixture } = await import(new URL("scripts/fixtures/public-fixture.mjs", rootUrl).href);
  const fx = publicFixture(SEED_EMPLOYEES, recruitmentFixture());
  const report = [];
  const audit = async (page, label) => {
    const r = await page.evaluate(async src => {
      if (!window.axe) { const s = document.createElement("script"); s.textContent = src; document.head.appendChild(s); }
      const res = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] }, resultTypes: ["violations"] });
      return {
        h1: document.querySelectorAll("h1").length,
        violations: res.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 5).map(n => n.target.join(" ")), html: v.nodes.slice(0, 3).map(n => `${n.html.slice(0, 200)} :: ${(n.any[0]?.message ?? n.all[0]?.message ?? "").slice(0, 120)}`), count: v.nodes.length })),
      };
    }, axeSource);
    report.push({ label, ...r });
    const v = r.violations.map(x => `${x.id}(${x.count})`).join(", ");
    console.log(`  a11y ${label}: h1=${r.h1}${r.h1 !== 1 ? "  <-- H1" : ""}  ${v ? `axe: ${v}  <-- AXE` : "axe: clean"}`);
  };
  const keyboard = async (page, label) => {
    await page.evaluate(() => { (document.activeElement)?.blur?.(); window.scrollTo(0, 0); document.body.focus(); });
    const missing = [];
    let stops = 0;
    for (let i = 0; i < 30; i++) {
      await page.keyboard.press("Tab");
      const f = await page.evaluate(() => {
        const a = document.activeElement;
        if (!a || a === document.body || a.tagName === "NEXTJS-PORTAL") return null; // the dev overlay is not part of the app
        const cs = getComputedStyle(a);
        const ring = (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow && cs.boxShadow !== "none");
        const rect = a.getBoundingClientRect();
        return { ring, hidden: rect.width === 0 || rect.height === 0, name: `${a.tagName.toLowerCase()} "${(a.getAttribute("aria-label") || a.textContent || a.getAttribute("placeholder") || "").trim().slice(0, 30)}"` };
      });
      if (!f) continue;
      stops++;
      if (!f.ring || f.hidden) missing.push(`${f.name}${f.hidden ? " (invisible)" : ""}`);
    }
    report.push({ label: `${label} keyboard`, stops, missing });
    console.log(`  keyboard ${label}: ${stops} stops${missing.length ? `, no visible focus on: ${[...new Set(missing)].slice(0, 6).join("; ")}  <-- FOCUS` : ", focus visible on all"}`);
  };
  const motion = async (page, label) => {
    const n = await page.evaluate(() => [...document.querySelectorAll("*")].filter(el => {
      const cs = getComputedStyle(el);
      const anim = cs.animationName !== "none" && parseFloat(cs.animationDuration) > 0.01 && cs.animationIterationCount !== "0";
      return anim;
    }).map(el => el.className?.toString().slice(0, 60)));
    if (n.length) console.log(`  motion ${label}: ${n.length} animated element(s) with reduced motion: ${n.slice(0, 3).join(" | ")}  <-- MOTION`);
    report.push({ label: `${label} motion`, animated: n.length });
  };

  // Signed-in pages: CEO / Owner sees nearly everything; the broker adds the CRM task pages.
  for (const who of ["karim-mansour", "ahmed-khalil"]) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await signInAs(page, who);
    const only = process.env.A11Y_ROUTES ? process.env.A11Y_ROUTES.split(",") : null; // narrow a re-run
    const routes = (who === "karim-mansour" ? APP_ROUTES : ["/", "/crm/tasks", "/leads", "/meetings", "/attendance", "/profile"]).filter(r => !only || only.includes(r));
    for (const r of routes) {
      try {
        await nav(page, `${BASE}${r}`);
        for (const mode of ["light", "dark"]) {
          await page.evaluate(m => document.documentElement.classList.toggle("dark", m === "dark"), mode);
          await page.waitForTimeout(300);
          await audit(page, `${who} ${r} ${mode}`);
        }
        await page.evaluate(() => document.documentElement.classList.remove("dark"));
        await keyboard(page, `${who} ${r}`);
        await motion(page, `${who} ${r}`);
      } catch (e) { console.log(`  a11y ${who} ${r}: FAILED ${String(e.message).split("\n")[0].slice(0, 160)}`); }
    }
    await ctx.close();
    // Phones: sideways overflow on every page.
    const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const mp = await m.newPage();
    await signInAs(mp, who);
    for (const r of routes) { try { await nav(mp, `${BASE}${r}`); await checkOverflow(mp, `${who} ${r} 390`); } catch { /* reported above */ } }
    await m.close();
  }

  // Public pages (no session).
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await nav(page, `${BASE}/login`);
  await page.evaluate(storage => { localStorage.clear(); for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v); }, fx.storage);
  const pub = ["/login", "/forgot-password", `/apply/${fx.applyLinks.open}`, "/apply/status", `/exam/${fx.exams.fresh}`, `/welcome/${fx.welcome.valid.token}`, `/apply/${fx.applyLinks.expired}`];
  for (const r of pub.filter(() => !process.env.A11Y_ROUTES || process.env.A11Y_ROUTES.includes("public"))) {
    try {
      await nav(page, `${BASE}${r}`);
      for (const mode of ["light", "dark"]) {
        await page.emulateMedia({ colorScheme: mode });
        await page.waitForTimeout(300);
        await audit(page, `public ${r} ${mode}`);
      }
      await page.emulateMedia({ colorScheme: "light" });
      await keyboard(page, `public ${r}`);
    } catch (e) { console.log(`  a11y public ${r}: FAILED ${String(e.message).split("\n")[0].slice(0, 160)}`); }
  }
  await ctx.close();

  writeFileSync(join(OUT, "a11y-report.json"), JSON.stringify(report, null, 2));
  const byRule = {};
  for (const r of report) for (const v of r.violations ?? []) (byRule[v.id] ??= { impact: v.impact, help: v.help, pages: [] }).pages.push(r.label);
  console.log("\n  axe summary by rule:");
  for (const [id, v] of Object.entries(byRule)) console.log(`   ${id} [${v.impact}] ${v.help} — ${v.pages.length} page-mode(s): ${v.pages.slice(0, 4).join(" | ")}`);
  console.log(`  pages with h1 != 1: ${report.filter(r => r.h1 !== undefined && r.h1 !== 1).map(r => `${r.label} (${r.h1})`).join(" | ") || "none"}`);
}

/**
 * Phase 8 Home accessibility exception: Home for CEO / Owner and Broker, desktop + 390 px, light + dark,
 * with the overflow check. HOME_SHOT=before|after (default after) names the files, so one run before the
 * change and one after give a side-by-side set: <kind>-p8-home-<role>-<stage>-<mode>.png.
 */
async function runHomeScreenshots(browser) {
  const stage = process.env.HOME_SHOT === "before" ? "before" : "after";
  for (const [role, who] of [["ceo", "karim-mansour"], ["broker", "ahmed-khalil"]]) {
    for (const [kind, opts] of VIEWPORTS_6C) {
      const { ctx, page } = await newPage6c(browser, opts, kind, who);
      try {
        await nav(page, `${BASE}/`);
        await page.waitForTimeout(800);
        await captureBoth(page, kind, `p8-home-${role}-${stage}`);
      } catch (e) { console.log(`  home ${role} ${kind}: FAILED ${String(e.message).split("\n")[0].slice(0, 160)}`); }
      await ctx.close();
    }
  }
}

// ── Runner ────────────────────────────────────────────────────────────────────
async function run() {
  const browser = await chromium.launch({ headless: true, ...(CHANNEL ? { channel: CHANNEL } : {}) });

  if (PHASE === "5a") {
    await runPhase5a(browser);
  } else if (PHASE === "5b") {
    if (PAGES === null || PAGES.has("perf")) await runPerfScreenshots(browser);
    if (PAGES === null || PAGES.has("meetings") || PAGES.has("approvals")) await runMeetingsScreenshots(browser);
    if (PAGES === null || PAGES.has("lifecycle") || PAGES.has("targets")) await runLifecycleScreenshots(browser);
    if (PAGES === null || PAGES.has("requests")) await runRequestsScreenshots(browser);
  } else if (PHASE === "6") {
    // 6a re-checks the Team Pipeline leftovers with the 5b suites.
    if (PAGES === null || PAGES.has("lifecycle") || PAGES.has("targets")) await runLifecycleScreenshots(browser);
    // "client-requests" reruns the 5b Client Requests suite; "requests" is My requests (6c).
    if (PAGES === null || PAGES.has("client-requests")) await runRequestsScreenshots(browser);
    if (PAGES === null || PAGES.has("admin")) await runAdminScreenshots(browser);
    if (PAGES === null || PAGES.has("hr")) await runHRScreenshots(browser);
    if (PAGES === null || PAGES.has("profile")) await runProfileScreenshots(browser);
    if (PAGES === null || PAGES.has("requests")) await runMyRequestsScreenshots(browser);
    if (PAGES === null || PAGES.has("recruitment")) await runRecruitmentScreenshots(browser);
    if (PAGES === null || PAGES.has("shell")) await runShellChatScreenshots(browser);
    if (PAGES === null || PAGES.has("attendance")) await runAttendanceScreenshots(browser);
    if (PAGES === null || PAGES.has("finance")) await runFinanceScreenshots(browser);
    if (PAGES === null || PAGES.has("supplies")) await runSuppliesScreenshots(browser);
    if (PAGES === null || PAGES.has("chat")) await runChatScreenshots(browser);
  } else if (PHASE === "7") {
    // Step A re-checks the Phase 6 suites it touched; "public" is Step B (sign-in and public pages).
    if (PAGES === null || PAGES.has("shell")) await runShellChatScreenshots(browser);
    if (PAGES === null || PAGES.has("chat")) await runChatScreenshots(browser);
    if (PAGES === null || PAGES.has("supplies")) await runSuppliesScreenshots(browser);
    if (PAGES === null || PAGES.has("profile")) await runProfileScreenshots(browser);
    if (PAGES === null || PAGES.has("public")) await runPublicScreenshots(browser);
  } else if (PHASE === "8") {
    if (PAGES === null || PAGES.has("public")) await runPublicScreenshots(browser);
    if (PAGES === null || ["exam", "apply", "contact", "pages", "arabic"].some(k => PAGES.has(k))) await runPhase8Screenshots(browser);
    if (PAGES === null || PAGES.has("home")) await runHomeScreenshots(browser);
    if (PAGES === null || PAGES.has("a11y")) await runA11yAudit(browser);
  } else {
    console.error(`Unknown phase: ${PHASE}. Known: 5a, 5b, 6, 7, 8`);
    process.exit(1);
  }

  await browser.close();
  console.log(`\nDone. Screenshots in docs/screenshots/phase-${PHASE}/`);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
