// Plays games in a real browser. Needs Playwright and Chrome: node tests/browser/play.mjs [gameId ...]
// Serve the repo first, e.g. python3 -m http.server 8765 (from the repo root).
const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const BASE = process.env.BASE || 'http://localhost:8765/tests/browser/harness.html';
const ALL = (process.env.GAMES || 'truth-or-dare,would-you-rather,most-likely-to,never-have-i-ever,two-truths-and-a-lie,hot-seat,finish-the-sentence').split(',');
const SMOKE = ['who-am-i','charades','hum-the-tune','wolves','odd-one-out','pass-the-bomb','quiz','story-chain','draw-and-pass','spin-the-wheel','categories','team-challenge','quick-tools'];
const games = process.argv.slice(2).length ? process.argv.slice(2) : ALL;
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
let failed = 0;
const check = (ok, msg) => { if (!ok) { failed++; console.log('  FAIL', msg); } };

for (const id of games) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/favicon|404/.test(m.text()) && errs.push(m.text()));
  await page.goto(`${BASE}?game=${id}`);
  await page.waitForFunction(() => window.__ok);
  const click = async (name) => { const b = page.getByRole('button', { name, exact: true }); if (await b.count()) { await b.first().click(); return true; } return false; };
  const texts = [];
  const grab = async () => { const t = await page.locator('.prompt .text').allInnerTexts(); if (t.length) texts.push(t.join(' | ')); };

  if (id === 'truth-or-dare') {
    await click('Start'); await click('Ready');
    for (let i = 0; i < 3; i++) { await click(i % 2 ? 'Dare' : 'Truth'); await grab(); if (i === 1) { await click('Swap for a Chill card'); await grab(); } await page.getByRole('button', { name: /^Done/ }).click(); await click('Ready'); }
    const awards = await page.evaluate(() => window.__awards);
    check(awards.length === 3, `3 awards recorded, got ${awards.length}`);
    check(awards.every((a) => a.team && a.pts > 0 && a.cat === 'game'), 'awards carry team, points and category');
    // passes: use two, third is disabled
    await click('Truth');
    await page.getByRole('button', { name: /^Pass/ }).first().click();
    await page.getByRole('button', { name: /^Pass/ }).first().click();
    check(await page.getByRole('button', { name: /^Pass/ }).first().isDisabled(), 'third pass is disabled');
    check(new Set(texts).size === texts.length, 'no repeated cards');
    // level change
    await page.getByRole('button', { name: /^Done/ }).click(); await click('Ready');
    await page.getByRole('button', { name: 'Bold' }).click();
    check((await page.locator('.level').first().innerText()).includes('Bold'), 'level switched to Bold');
    await click('Surprise me'); await grab();
    check(texts.length >= 5, 'cards were shown');
  } else if (SMOKE.includes(id)) {
    await page.waitForTimeout(300);
    for (const n of ['Start', 'Ready', 'Next', 'Got it', 'Pass']) { await click(n); await page.waitForTimeout(100); }
    check((await page.locator('#app').innerText()).length > 20, 'renders content');
  } else {
    await click('Start');
    for (let i = 0; i < 30; i++) {
      if (await click('Ready')) {}
      await grab();
      if (await page.getByText('That is every card!').count()) break;
      if (!(await click('Next'))) { if (!(await click('Ready'))) break; }
    }
    const uniq = new Set(texts);
    check(texts.length >= 5, `${texts.length} cards seen`);
    check(uniq.size === texts.length, 'no repeated cards');
  }
  check(errs.length === 0, 'no console errors: ' + errs.join('; '));
  console.log(`${id}: ${failed ? 'see failures' : 'ok'} (${texts.length} cards)`);
  await page.screenshot({ path: `/home/user/shots/game-${id}.png` });
  await page.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
