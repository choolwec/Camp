// Opens each camp page in a real browser and checks it renders without errors.
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const BASE = process.env.BASE || 'http://localhost:8765/tests/browser/pages.html';
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
let failed = 0;
const cases = [['whats-next', '2026-12-25T07:00', /Depart Lusaka|up next|happening now/i], ['whats-next', '2026-12-25T09:30', /happening now/i], ['whats-next', '2027-01-05T09:00', /Camp is over/], ['schedule', '2026-12-26T09:00', /Sabbath/], ['meals', '2026-12-25T07:00', /Breakfast/], ['packing', '2026-12-25T07:00', /Bedding/], ['rules', '2026-12-25T07:00', /kind/i], ['getting-there', '2026-12-25T07:00', /05:00/], ['emergency', '2026-12-25T07:00', /What to say/], ['announcements', '2026-12-25T09:00', /Welcome/], ['places', '2026-12-25T07:00', /Tents/]];
for (const [pg, at, re] of cases) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`${BASE}?page=${pg}&at=${at}`);
  await page.waitForFunction(() => window.__ok, null, { timeout: 5000 }).catch(() => errs.push('did not load'));
  const text = await page.locator('#app').innerText();
  const ok = re.test(text) && !errs.length;
  if (!ok) { failed++; console.log('FAIL', pg, at, errs.join('; '), text.slice(0, 120)); } else console.log('ok', pg, at);
  await page.screenshot({ path: `/home/user/shots/page-${pg}.png` });
  await page.close();
}
await browser.close(); process.exit(failed ? 1 : 0);
