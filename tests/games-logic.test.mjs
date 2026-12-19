import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRng } from '../src/lib/rng.js';
import { createStore, memoryAdapter } from '../src/lib/storage.js';
import { todLogic } from '../src/games/truth-or-dare.js';
import { turnOrder, seenDeck } from '../src/games/_engine.js';

const td = JSON.parse(readFileSync(new URL('../src/content/truth-or-dare.json', import.meta.url)));

test('truth or dare: levels, caps, passes, no repeats', () => {
  const g = todLogic({ cards: td.cards, rng: createRng('t'), maxLevel: 'bold' });
  assert.deepEqual(g.levels(), ['chill', 'spicy', 'bold']);
  assert.equal(g.setLevel('wild'), false);
  assert.equal(g.setLevel('bold'), true);
  const seen = new Set();
  for (let i = 0; i < 4; i++) { const c = g.draw('surprise'); assert.equal(c.level, 'bold'); assert.ok(!seen.has(c.id)); seen.add(c.id); }
  let n = 4; while (g.draw('truth')) n++;
  assert.equal(n, td.cards.filter((c) => c.level === 'bold').length, 'every bold card drawn exactly once');
  assert.equal(g.draw('dare'), null);
});

test('truth or dare: passes and swap', () => {
  const g = todLogic({ cards: td.cards, rng: createRng('x') });
  assert.equal(g.passesLeft('a'), 2);
  assert.ok(g.pass('a')); assert.ok(g.pass('a')); assert.equal(g.pass('a'), false);
  assert.equal(g.passesLeft('b'), 2);
  const s = g.swapForChill('dare');
  assert.equal(s.level, 'chill'); assert.equal(s.type, 'dare');
  assert.equal(g.points({ level: 'wild' }), 8);
  const again = todLogic({ cards: td.cards, rng: createRng('x'), usedPasses: g.usedPasses() });
  assert.equal(again.passesLeft('a'), 0);
});

test('turn order and persistent seen deck', async () => {
  const ps = ['a', 'b', 'c'].map((id) => ({ id }));
  const o = turnOrder(ps, createRng(1));
  const first = o.current().id;
  o.advance(); o.advance(); o.advance();
  assert.equal(o.current().id, first); assert.equal(o.rounds(), 1);
  o.remove(first); assert.equal(o.size(), 2);
  const store = createStore(memoryAdapter());
  const items = Array.from({ length: 5 }, (_, i) => ({ id: 'i' + i }));
  const ctx = { store, rng: createRng(9) };
  const d1 = await seenDeck(ctx, 'g', items);
  const a = [d1.draw().id, d1.draw().id];
  const d2 = await seenDeck({ store, rng: createRng(10) }, 'g', items);   // new session
  const rest = []; for (let c; (c = d2.draw()); ) rest.push(c.id);
  assert.equal(rest.length, 3);
  assert.ok(rest.every((x) => !a.includes(x)));
});

test('M5 helpers: wolves roles, fuse, twists, wheel angle', async () => {
  const { wolvesRoles } = await import('../src/games/wolves.js');
  const { fuseMs } = await import('../src/games/pass-the-bomb.js');
  const { twistTurns } = await import('../src/games/story-chain.js');
  const { targetAngle } = await import('../src/games/spin-the-wheel.js');
  for (const n of [4, 6, 9, 12]) {
    const r = wolvesRoles(n, createRng('w' + n));
    assert.equal(r.length, n);
    assert.ok(r.includes('Wolf') && r.includes('Seer'));
  }
  const rng = createRng('f');
  for (let i = 0; i < 50; i++) { const f = fuseMs(rng); assert.ok(f >= 15000 && f < 45000); }
  assert.deepEqual(twistTurns(10), [4, 8]);
  assert.equal(targetAngle(0, 4, 0), 360 - 45);
  assert.ok(targetAngle(2, 8) > 5 * 360);
});
