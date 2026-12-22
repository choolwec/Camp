import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRng } from '../src/lib/rng.js';
import { createStore, memoryAdapter } from '../src/lib/storage.js';
import { todLogic } from '../src/games/truth-or-dare.js';
import { turnOrder, seenDeck } from '../src/games/_engine.js';

const td = JSON.parse(readFileSync(new URL('../src/content/truth-or-dare.json', import.meta.url)));

test('truth or dare: levels, caps, no repeats', () => {
  const g = todLogic({ cards: td.cards, rng: createRng('t') });
  assert.deepEqual(g.levels(), ['chill', 'spicy', 'bold']);
  assert.equal(g.setLevel('wild'), false);
  assert.equal(g.setLevel('bold'), true);
  const seen = new Set();
  for (let i = 0; i < 4; i++) { const c = g.draw('surprise'); assert.equal(c.level, 'bold'); assert.ok(!seen.has(c.id)); seen.add(c.id); }
  // Every bold truth comes up once before any repeats, and Truth never turns into a dare.
  const truths = td.cards.filter((c) => c.level === 'bold' && c.type === 'truth').length;
  const left = truths - [...seen].filter((id) => td.cards.find((c) => c.id === id).type === 'truth').length;
  for (let i = 0; i < left; i++) { const c = g.draw('truth'); assert.equal(c.type, 'truth'); assert.ok(!seen.has(c.id)); seen.add(c.id); }
  const again = g.draw('truth');
  assert.equal(again.type, 'truth'); assert.equal(again.level, 'bold'); assert.ok(seen.has(again.id));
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

test('M5 helpers: mafia roles, fuse, twists, wheel angle', async () => {
  const { mafiaRoles } = await import('../src/games/mafia.js');
  const { fuseMs } = await import('../src/games/pass-the-bomb.js');
  const { twistTurns } = await import('../src/games/story-chain.js');
  const { targetAngle } = await import('../src/games/spin-the-wheel.js');
  for (const n of [4, 6, 9, 12]) {
    const r = mafiaRoles(n, createRng('w' + n));
    assert.equal(r.length, n);
    assert.ok(r.includes('Mafia') && r.includes('Detective'));
  }
  const rng = createRng('f');
  for (let i = 0; i < 50; i++) { const f = fuseMs(rng); assert.ok(f >= 15000 && f < 45000); }
  assert.deepEqual(twistTurns(10), [4, 8]);
  assert.equal(targetAngle(0, 4, 0), 360 - 45);
  assert.ok(targetAngle(2, 8) > 5 * 360);
});
