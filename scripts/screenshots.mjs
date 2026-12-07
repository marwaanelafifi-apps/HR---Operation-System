/**
 * OpsHub screenshot harness.
 *
 * Usage:
 *   node --no-warnings scripts/screenshots.mjs [--phase 5a] [--pages shell,perf,...]
 *
 * --phase   Output folder: docs/screenshots/phase-{value}  (default: 5a)
 * --pages   Comma-separated page keys to capture; omit to capture all for the phase.
 *           Phase 5a keys: shell, leads, deals, broker
 *           Phase 5b keys: perf
 *
 * Env vars:
 *   BASE        Server URL (default: http://localhost:3000)
 *   PW_CHANNEL  Playwright browser channel (default: "chrome"; set "" for bundled Chromium)
 *
 * Run against the dev server for speed:
 *   npm run dev            (in another terminal, wait for "ready")
 *   node --no-warnings scripts/screenshots.mjs --phase 5b --pages perf
 *
 * Or against a production build:
 *   npm run build
 *   npx next start -p 3000
 *   node --no-warnings scripts/screenshots.mjs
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

/** Signs in as a seeded demo employee inside this browser context. */
async function signInAs(page, employeeId, extraStorage = {}) {
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  const employees = SEED_EMPLOYEES.map(e => (e.id === employeeId ? { ...e, mustChangePassword: false } : e));
  await page.evaluate(({ id, list, extra }) => {
    localStorage.clear();
    localStorage.setItem("opshub_employees", JSON.stringify(list));
    localStorage.setItem("opshub_session", JSON.stringify({ employeeId: id, expiresAt: new Date(Date.now() + 3600e3).toISOString() }));
    for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, v);
  }, { id: employeeId, list: employees, extra: extraStorage });
}

async function shot(page, name) {
  await page.waitForTimeout(800);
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
      await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
      await shot(page, "desktop-expanded-home");

      await page.keyboard.press("Control+k");
      await page.keyboard.type("om");
      await shot(page, "desktop-command-palette");
      await page.keyboard.press("Escape");

      await page.getByRole("button", { name: /^Notifications/ }).click();
      await shot(page, "desktop-notifications");
      await page.keyboard.press("Escape");

      await page.getByRole("button", { name: "Collapse sidebar" }).click();
      await page.goto(`${BASE}/hr`, { waitUntil: "networkidle" });
      await shot(page, "desktop-collapsed-hr");

      await page.getByRole("button", { name: "Expand sidebar" }).click();
      await page.waitForTimeout(400);
      await page.evaluate(() => document.documentElement.classList.add("dark"));
      await shot(page, "desktop-dark-hr");
      await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
      await page.evaluate(() => document.documentElement.classList.add("dark"));
      await shot(page, "desktop-dark-home");
    }

    if (want("leads")) {
      await page.goto(`${BASE}/leads`, { waitUntil: "networkidle" });
      await shot(page, "desktop-expanded-leads");
    }

    if (want("deals")) {
      await page.goto(`${BASE}/client-lifecycle?tab=deals`, { waitUntil: "networkidle" });
      await shot(page, "desktop-expanded-deals");
    }

    await ctx.close();
  }

  if (want("broker")) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await signInAs(page, "ahmed-khalil");
    await page.goto(`${BASE}/crm/tasks`, { waitUntil: "networkidle" });
    await shot(page, "desktop-broker-tasks");
    await ctx.close();

    // Mobile broker
    const mCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const mPage = await mCtx.newPage();
    await signInAs(mPage, "ahmed-khalil");
    await mPage.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await shot(mPage, "mobile-broker-home");
    await mPage.goto(`${BASE}/leads`, { waitUntil: "networkidle" });
    await shot(mPage, "mobile-broker-leads");
    await mPage.getByRole("button", { name: "More" }).click();
    await shot(mPage, "mobile-broker-menu-sheet");
    await mCtx.close();

    // Mobile manager
    const mmCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const mmPage = await mmCtx.newPage();
    await signInAs(mmPage, "omar-nasser");
    await mmPage.goto(`${BASE}/client-lifecycle`, { waitUntil: "networkidle" });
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

    await page.goto(`${BASE}/crm/performance`, { waitUntil: "networkidle" });
    await shot(page, "desktop-perf-light");

    await page.getByRole("button", { name: "Month" }).click();
    await page.waitForTimeout(600);
    await shot(page, "desktop-perf-month-light");

    await page.locator("select").selectOption("all");
    await page.waitForTimeout(500);
    await shot(page, "desktop-perf-all-employees-light");

    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await page.goto(`${BASE}/crm/performance`, { waitUntil: "networkidle" });
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await shot(page, "desktop-perf-dark");

    await ctx.close();
  }

  // Mobile 390px — compact calendar must not scroll
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await signInAs(page, "omar-nasser");

    await page.goto(`${BASE}/crm/performance`, { waitUntil: "networkidle" });
    await shot(page, "mobile-perf-light");

    await page.getByRole("button", { name: "Month" }).click();
    await page.waitForTimeout(600);
    await shot(page, "mobile-perf-month-light");

    await page.locator("select").selectOption("all");
    await page.waitForTimeout(500);
    await shot(page, "mobile-perf-all-employees-light");

    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await page.goto(`${BASE}/crm/performance`, { waitUntil: "networkidle" });
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await shot(page, "mobile-perf-dark");

    await page.getByRole("button", { name: "Month" }).click();
    await page.waitForTimeout(600);
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await shot(page, "mobile-perf-month-dark");

    await ctx.close();
  }
}

// ── Runner ────────────────────────────────────────────────────────────────────
async function run() {
  const browser = await chromium.launch({ headless: true, ...(CHANNEL ? { channel: CHANNEL } : {}) });

  if (PHASE === "5a") {
    await runPhase5a(browser);
  } else if (PHASE === "5b") {
    if (PAGES === null || PAGES.has("perf")) await runPerfScreenshots(browser);
  } else {
    console.error(`Unknown phase: ${PHASE}. Known: 5a, 5b`);
    process.exit(1);
  }

  await browser.close();
  console.log(`\nDone. Screenshots in docs/screenshots/phase-${PHASE}/`);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
