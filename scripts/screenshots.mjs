/**
 * Phase 5a screenshots: leads, deals, shell (desktop expanded/collapsed/dark, command palette,
 * notifications) and mobile (broker bottom nav + menu sheet).
 *
 * Requires a running build and Playwright (not a project dependency):
 *   npm run build && npx next start -p 3100
 *   npm install --no-save playwright
 *   BASE=http://localhost:3100 node scripts/screenshots.mjs
 * Uses the installed Google Chrome (channel "chrome"); set PW_CHANNEL="" to use Playwright's own.
 * Output: docs/screenshots/phase-5a/
 *
 * Screenshot harness only: it signs in by writing a session into ITS OWN throwaway browser
 * profile and, there, skips the seed account's first-login password change (the seed list comes
 * from lib/mock-data.ts, hashes only). No password is used and nothing leaves that browser.
 * Run with: node --no-warnings scripts/screenshots.mjs
 */
import { chromium } from "playwright";
import { mkdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath, pathToFileURL } from "url";
import { register } from "module";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const BASE = process.env.BASE ?? "http://localhost:3000";
const OUT = join(ROOT, "docs", "screenshots", "phase-5a");
const CHANNEL = process.env.PW_CHANNEL ?? "chrome";
mkdirSync(OUT, { recursive: true });

// The seeded employee list (with hashed demo credentials) from lib/mock-data.ts. Node strips the
// TypeScript; this hook resolves the "@/" path alias.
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
  await page.waitForTimeout(700);
  await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: false });
  console.log(`  saved ${name}.png`);
}

async function run() {
  const browser = await chromium.launch({ headless: true, ...(CHANNEL ? { channel: CHANNEL } : {}) });

  // ── Desktop, CEO (every group) ──
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await signInAs(page, "karim-mansour");

    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await shot(page, "desktop-expanded-home");

    await page.goto(`${BASE}/leads`, { waitUntil: "networkidle" });
    await shot(page, "desktop-expanded-leads");

    await page.goto(`${BASE}/client-lifecycle?tab=deals`, { waitUntil: "networkidle" });
    await shot(page, "desktop-expanded-deals");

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
    // Inject dark mode via class rather than clicking the button (avoids timing/selector flakiness)
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await shot(page, "desktop-dark-hr");
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await shot(page, "desktop-dark-home");
    await ctx.close();
  }

  // ── Desktop, Broker (fewer groups, urgent-lead badge) ──
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await signInAs(page, "ahmed-khalil");
    await page.goto(`${BASE}/crm/tasks`, { waitUntil: "networkidle" });
    await shot(page, "desktop-broker-tasks");
    await ctx.close();
  }

  // ── Mobile, Broker (bottom nav) ──
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await signInAs(page, "ahmed-khalil");
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await shot(page, "mobile-broker-home");
    await page.goto(`${BASE}/leads`, { waitUntil: "networkidle" });
    await shot(page, "mobile-broker-leads");
    await page.getByRole("button", { name: "More" }).click();
    await shot(page, "mobile-broker-menu-sheet");
    await ctx.close();
  }

  // ── Mobile, Sales Manager (no bottom nav; Lead Ask banner + chat dock if an agent is ready) ──
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await signInAs(page, "omar-nasser");
    await page.goto(`${BASE}/client-lifecycle`, { waitUntil: "networkidle" });
    await shot(page, "mobile-manager-pipeline");
    await ctx.close();
  }

  await browser.close();
  console.log(`\nDone. Screenshots in docs/screenshots/phase-5a/`);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
