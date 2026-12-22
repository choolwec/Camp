// An installed phone must pick up a new version the next time it is opened with signal.
// Changes one content file, rebuilds, reloads, then restores it.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const BASE = process.env.BASE || 'http://localhost:8765';
const file = 'src/content/announcements.json', original = readFileSync(file, 'utf8');
const build = () => execFileSync('node', ['tools/build-precache.mjs']);
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const context = await browser.newContext(); const page = await context.newPage();
let ok = false;
try {
  build();
  await page.goto(BASE + '/#/announcements'); await page.getByRole('button', { name: 'Skip' }).click(); await page.evaluate(() => navigator.serviceWorker.ready); await page.waitForTimeout(1500);
  writeFileSync(file, original.replace('Gala dinner: Denim & Flames', 'Updated headline check'));
  build();
  await page.reload(); await page.waitForTimeout(3000);
  await context.setOffline(true);
  await page.reload(); await page.waitForTimeout(1000);
  ok = /Updated headline check/.test(await page.locator('body').innerText());
} finally { writeFileSync(file, original); build(); await browser.close(); }
console.log(ok ? 'ok installed app updates, then works offline' : 'FAIL installed app did not update');
process.exit(ok ? 0 : 1);
