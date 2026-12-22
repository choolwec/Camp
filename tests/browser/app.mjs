// End to end: the whole app in a real browser. Plays Truth or Dare, saves a name, opens every page, then reloads offline.
// Run `node tools/build-precache.mjs` first, and serve the repo root on port 8765.
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const BASE = process.env.BASE || 'http://localhost:8765';
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'allow' });
const page = await context.newPage();
const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => m.type() === 'error' && !/favicon/.test(m.text()) && errs.push(m.text()));
let failed = 0; const check = (ok, m) => { if (!ok) { failed++; console.log('FAIL', m); } else console.log('ok', m); };
const text = () => page.locator('body').innerText();
await page.goto(BASE + '/'); await page.waitForSelector('.today');
// First open asks for a name. Skipping is remembered across a reload.
await page.getByRole('button', { name: 'Skip' }).click(); await page.waitForTimeout(500);
await page.reload(); await page.waitForSelector('.today'); await page.waitForTimeout(800);
if (await page.locator('.sheet').count()) throw new Error('the name question came back after Skip');
check(await page.locator('.nowhero').count() === 1 && await page.locator('.dial .peek img').count() === 1 && !/team/i.test(await page.locator('.ready').innerText().catch(() => '')), 'home is Today with no team step');
await page.locator('.nav a[data-tab="you"]').click(); await page.waitForSelector('.youhead');
await page.goto(BASE + '/#/hunt'); await page.getByLabel('Your name').fill('Tester'); await page.getByRole('button', { name: 'Save my name' }).click();
await page.waitForSelector('text=Collect stamp');
await page.goto(BASE + '/#/games'); await page.waitForSelector('text=Truth or Dare');
check(/1 playing/.test(await text()), 'the named camper is on the roster');
await page.getByRole('button', { name: /playing/ }).click();
await page.getByLabel('Player name').fill('Friend'); await page.getByRole('button', { name: 'Add player' }).click(); await page.getByRole('button', { name: 'Done' }).click();
await page.locator('.poster.big').click();
await page.getByRole('button', { name: 'Start' }).click();
await page.getByRole('button', { name: 'Ready' }).click();
await page.getByRole('button', { name: 'Truth', exact: true }).click();
await page.getByRole('button', { name: /^Done/ }).click();
for (const r of ['team', 'points', 'join', 'home', 'games', 'you', 'more', 'dinner', 'schedule', 'meals', 'packing', 'rules', 'getting-there', 'places', 'emergency', 'announcements', 'hunt', 'people', 'awards', 'wrapped', 'fire-words', 'letter']) {
  await page.goto(`${BASE}/#/${r}`); await page.waitForTimeout(250);
  check(!/could not open|Something went wrong/.test(await text()) && (await text()).length > 40, `route ${r} opens`);
}
// tap a pin on the map: a card opens, and its button goes to the page
await page.goto(BASE + '/#/map'); await page.waitForSelector('.mapscreen'); await page.waitForTimeout(1500);
await page.frameLocator('iframe.mapfull').locator('.pin[data-id="D"]').first().click({ force: true });
await page.waitForSelector('.sheet');
check(/Kitchen/.test(await page.locator('.sheet').innerText()), 'tapping the kitchen pin opens its card');
await page.locator('.sheet .tile', { hasText: 'Meals' }).click();
await page.waitForSelector('.pagetag >> text=Kitchen');
check(/Lunch/.test(await text()), 'the card opens the meals page');
// the full-screen map moves both ways on a small and a large phone
for (const [w, h] of [[320, 568], [430, 932]]) {
  await page.setViewportSize({ width: w, height: h });
  await page.goto(BASE + '/#/games'); await page.goto(BASE + '/#/map'); await page.waitForSelector('.mapscreen'); await page.waitForTimeout(1500);
  const room = await page.frameLocator('iframe.mapfull').locator('.stage').evaluate((s) => ({ x: s.scrollWidth - s.clientWidth, y: s.scrollHeight - s.clientHeight }));
  check(room.x > 80 && room.y > 80, `map scrolls both ways at ${w}x${h} (${room.x}, ${room.y})`);
}
await page.setViewportSize({ width: 390, height: 844 });
// offline: the service worker should have cached the app
await page.goto(BASE + '/'); await page.waitForTimeout(1500);
await page.evaluate(() => navigator.serviceWorker.ready);
await page.waitForFunction(async () => (await caches.keys()).length > 0, null, { timeout: 15000 }).catch(() => {});
await context.setOffline(true);
await page.goto(BASE + '/#/home'); await page.reload(); await page.waitForSelector('.today', { timeout: 8000 }).catch(() => {});
check((await text()).length > 40 && /Higher Ground|Happening now|Up next|Until next time/i.test(await text()), 'app opens with no network');
await page.goto(BASE + '/#/schedule'); await page.waitForTimeout(400);
check(/Friday/.test(await text()), 'schedule works offline');
check(!errs.length, 'no errors ' + errs.slice(0, 3).join(';'));
await page.screenshot({ path: '/home/user/shots/app-offline.png' });
await browser.close(); process.exit(failed ? 1 : 0);
