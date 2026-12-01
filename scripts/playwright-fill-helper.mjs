/**
 * Playwright form-fill helper (local script — not run inside Next.js serverless).
 *
 * Usage:
 *   npm install -D playwright
 *   npx playwright install chromium
 *   node scripts/playwright-fill-helper.mjs --url "https://example.com/apply" --map ./fill-map.json
 *
 * fill-map.json shape (from POST /api/form-fill):
 *   { "fields": [ { "selector": "#email", "value": "you@school.edu" }, ... ] }
 *
 * Safety:
 * - Fills fields only
 * - NEVER clicks submit / apply buttons
 * - Leaves the browser open for you to review and submit manually
 */

import { chromium } from "playwright";
import fs from "fs";
import path from "path";

function parseArgs(argv) {
  const out = { url: null, map: null, headed: true };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === "--url") out.url = argv[++i];
    else if (argv[i] === "--map") out.map = argv[++i];
    else if (argv[i] === "--headless") out.headed = false;
  }
  return out;
}

const args = parseArgs(process.argv);
if (!args.url || !args.map) {
  console.error(
    "Usage: node scripts/playwright-fill-helper.mjs --url <applyUrl> --map <fill-map.json>"
  );
  process.exit(1);
}

const mapPath = path.resolve(args.map);
const map = JSON.parse(fs.readFileSync(mapPath, "utf8"));
const fields = map.fields || [];

const browser = await chromium.launch({ headless: !args.headed });
const page = await browser.newPage();
await page.goto(args.url, { waitUntil: "domcontentloaded", timeout: 60000 });

console.log(`Opened ${args.url}`);
console.log(`Attempting to fill ${fields.length} fields (no submit)...`);

for (const field of fields) {
  const { selector, value, label } = field;
  if (!value) continue;
  try {
    if (selector) {
      const el = page.locator(selector).first();
      if (await el.count()) {
        await el.fill(String(value), { timeout: 3000 });
        console.log(`✓ Filled ${selector} (${label || ""})`);
        continue;
      }
    }
    // Fallback: label text
    if (label) {
      const byLabel = page.getByLabel(label, { exact: false });
      if (await byLabel.count()) {
        await byLabel.first().fill(String(value), { timeout: 3000 });
        console.log(`✓ Filled by label "${label}"`);
        continue;
      }
    }
    console.log(`· Skipped (not found): ${label || selector}`);
  } catch (e) {
    console.log(`· Failed ${label || selector}: ${e.message}`);
  }
}

console.log("\nDone filling. Browser left open for YOU to review and submit.");
console.log("Close the window when finished. This script will not click Submit.");

// Keep process alive until user closes browser
await new Promise((resolve) => {
  browser.on("disconnected", resolve);
});
