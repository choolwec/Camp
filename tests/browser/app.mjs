// End to end: the whole app in a real browser. Joins a team, plays Truth or Dare, checks points, opens every page, then reloads offline.
// Run `node tools/build-precache.mjs` first, and serve the repo root on port 8765.
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const BASE = process.env.BASE || 'http://localhost:8765';
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'allow' });
const page = await context.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && !/favicon/.test(m.text()) && errs.push(m.text()));
let failed = 0; const check = (ok, m) => { if (!ok) { failed++; console.log('FAIL', m); } else console.log('ok', m); };
const text = () => page.locator('body').innerText();
const { generateCodes } = await import(`${process.cwd()}/src/lib/teamcode.js`);
const camp = JSON.parse((await import('node:fs')).readFileSync('src/content/camp.json', 'utf8'));
const code = generateCodes(camp.teamCodeSeed, camp.teams.map((t) => t.id), camp.codesPerTeam)[0].code;

await page.goto(BASE + '/'); await page.waitForSelector('.maphome');
check(await page.locator('iframe.mapfull').count() === 1 && /Join your team/.test(await text()), 'home is the map and asks to join');
await page.locator('.teamchip').click();
await page.getByLabel('Your name').fill('Tester'); await page.getByLabel('Team code').fill(code); await page.getByRole('button', { name: 'Join', exact: true }).click();
await page.waitForSelector('text=Code ');
await page.goto(BASE + '/#/games'); await page.waitForSelector('text=Truth or Dare');
check(/1 playing/.test(await text()), 'joined camper is on the roster');
await page.getByLabel('Player name').fill('Friend'); await page.getByRole('button', { name: 'Add player' }).click();
await page.getByText('Truth or Dare', { exact: true }).first().click();
await page.getByRole('button', { name: 'Start' }).click();
await page.getByRole('button', { name: 'Ready' }).click();
await page.getByRole('button', { name: 'Truth', exact: true }).click();
await page.getByRole('button', { name: /^Done/ }).click();
await page.goto(BASE + '/#/points'); await page.waitForSelector('text=Team points');
check(/\d+ pts|Hidden/.test(await text()), 'points board shows');
const ev = await page.evaluate(async () => { const s = await import('./src/lib/storage.js'); const st = s.createStore(s.pickAdapter()); return st.get('log', []); });
check(ev.some((e) => e.type === 'points' && e.meta.cat === 'game' && e.pts > 0), 'game points were logged');
for (const r of ['home', 'more', 'schedule', 'meals', 'packing', 'rules', 'getting-there', 'places', 'emergency', 'announcements', 'hunt', 'people', 'awards', 'wrapped', 'fire-words', 'letter']) {
  await page.goto(`${BASE}/#/${r}`); await page.waitForTimeout(250);
  check(!/could not open|Something went wrong/.test(await text()) && (await text()).length > 40, `route ${r} opens`);
}
// tap a pin on the map: a card opens, and its button goes to the page
await page.goto(BASE + '/#/home'); await page.waitForSelector('.maphome');
await page.frameLocator('iframe.mapfull').locator('.pin[data-id="D"]').first().click({ force: true });
await page.waitForSelector('.sheet');
check(/Kitchen/.test(await page.locator('.sheet').innerText()), 'tapping the kitchen pin opens its card');
await page.locator('.sheet .tile', { hasText: 'Meals' }).click();
await page.waitForSelector('text=At the Kitchen');
check(/Lunch/.test(await text()), 'the card opens the meals page');
// offline: the service worker should have cached the app
await page.goto(BASE + '/'); await page.waitForTimeout(1500);
await page.evaluate(() => navigator.serviceWorker.ready);
await page.waitForFunction(async () => (await caches.keys()).length > 0, null, { timeout: 15000 }).catch(() => {});
await context.setOffline(true);
await page.reload(); await page.waitForSelector('.maphome', { timeout: 8000 }).catch(() => {});
check((await text()).length > 40 && /Higher Ground starts|NEXT|NOW|DONE|Thanks for coming/i.test(await text()), 'app opens with no network');
await page.goto(BASE + '/#/schedule'); await page.waitForTimeout(400);
check(/Friday/.test(await text()), 'schedule works offline');
check(!errs.length, 'no errors ' + errs.slice(0, 3).join(';'));
await page.screenshot({ path: '/home/user/shots/app-offline.png' });
await browser.close(); process.exit(failed ? 1 : 0);
