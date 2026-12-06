/**
 * Phase 3 screenshots: captures Home, Leads, HR, /dev/ui in light and dark modes.
 * Requires: dev server on http://localhost:3000
 *   npm run dev
 *   node scripts/screenshots.mjs
 * Output: docs/screenshots/phase-3/
 */
import { chromium } from "playwright";
import { mkdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, "..");
const BASE = "http://localhost:3000";
const OUT = join(ROOT, "docs", "screenshots", "phase-3");
mkdirSync(OUT, { recursive: true });

const PAGES = [
  { name: "home", path: "/" },
  { name: "leads", path: "/leads" },
  { name: "hr", path: "/hr" },
  { name: "dev-ui", path: "/dev/ui" },
];

async function run() {
  const browser = await chromium.launch({ headless: true });

  for (const mode of ["light", "dark"]) {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      colorScheme: mode,
    });
    const page = await ctx.newPage();

    // Navigate to login first to establish session
    await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });

    for (const { name, path } of PAGES) {
      await page.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
      await page.waitForTimeout(1500);
      const file = join(OUT, `${name}-${mode}.png`);
      await page.screenshot({ path: file, fullPage: false });
      console.log(`  saved ${name}-${mode}.png`);
    }

    await ctx.close();
  }

  await browser.close();
  console.log(`\nDone — screenshots in docs/screenshots/phase-3/`);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
