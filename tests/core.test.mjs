import test from 'node:test';
import assert from 'node:assert/strict';
import { newId, deviceId } from '../src/lib/ids.js';
import { createRng, createDeck, hashString } from '../src/lib/rng.js';
import { createStore, memoryAdapter, localStorageAdapter, pickAdapter } from '../src/lib/storage.js';
import * as T from '../src/lib/time.js';

test('ids are time ordered and unique', () => {
  const a = newId(1000), b = newId(2000), c = newId(2000);
  assert.ok(a < b);
  assert.notEqual(b, c);
  assert.equal(a.length, 14);
});

test('rng is deterministic and decks never repeat', () => {
  const r1 = createRng('abc'), r2 = createRng('abc');
  assert.deepEqual([r1.next(), r1.next()], [r2.next(), r2.next()]);
  assert.notEqual(hashString('a'), hashString('b'));
  const items = Array.from({ length: 10 }, (_, i) => ({ id: 'c' + i, odd: i % 2 }));
  const sh = createRng(1).shuffle(items);
  assert.equal(new Set(sh.map((x) => x.id)).size, 10);
  const deck = createDeck(items, createRng(2));
  const drawn = [];
  for (let i = 0; i < 10; i++) drawn.push(deck.draw().id);
  assert.equal(new Set(drawn).size, 10);
  assert.equal(deck.draw(), null);
  const d2 = createDeck(items, createRng(3));
  assert.ok(d2.draw((c) => c.odd).odd === 1);
  assert.equal(d2.remaining((c) => c.odd), 4);
});

test('store: get/set/update serialised, adapters', async () => {
  const st = createStore(memoryAdapter());
  assert.equal(await st.get('x', 5), 5);
  await Promise.all(Array.from({ length: 20 }, () => st.update('n', (v) => v + 1, 0)));
  assert.equal(await st.get('n'), 20);
  await st.set('a/b', { z: 1 });
  assert.deepEqual(await st.keys('a/'), ['a/b']);
  await st.del('a/b');
  assert.equal(await st.get('a/b'), null);
  const fake = new Map();
  const ls = { getItem: (k) => fake.get(k) ?? null, setItem: (k, v) => fake.set(k, v), removeItem: (k) => fake.delete(k), get length() { return fake.size; }, key: (i) => [...fake.keys()][i] };
  const s2 = createStore(localStorageAdapter(ls));
  await s2.set('k', [1]);
  assert.deepEqual(await s2.get('k'), [1]);
  assert.ok(await deviceId(s2));
  assert.equal(await deviceId(s2), await deviceId(s2));
  assert.equal(await st.persist({}), false);
  assert.ok(pickAdapter({}).get);
});

test('time: conversions, schedule, countdown, sabbath', () => {
  const ms = T.toEpoch('2026-12-25', '08:00');
  assert.equal(new Date(ms).toISOString(), '2026-12-25T06:00:00.000Z');
  assert.deepEqual(T.localParts(ms), { date: '2026-12-25', time: '08:00', dow: 5 });
  assert.equal(T.formatDate(ms), '25/12/2026');
  const timed = T.withTimes([
    { id: 'b', day: '2026-12-25', start: '09:00', title: 'B' },
    { id: 'a', day: '2026-12-25', start: '08:00', title: 'A' },
    { id: 'c', day: '2026-12-26', start: '07:00', end: '07:30', title: 'C' },
  ]);
  assert.deepEqual(timed.map((x) => x.id), ['a', 'b', 'c']);
  assert.equal(timed[0].endMs, timed[1].startMs);
  assert.equal(timed[1].endMs - timed[1].startMs, 3600000);
  let r = T.currentAndNext(timed, ms + 30 * 60000);
  assert.equal(r.current.id, 'a'); assert.equal(r.next.id, 'b'); assert.equal(r.before, false);
  r = T.currentAndNext(timed, ms - 1000);
  assert.equal(r.before, true); assert.equal(r.current, null);
  r = T.currentAndNext(timed, T.toEpoch('2026-12-27', '00:00'));
  assert.equal(r.after, true);
  assert.equal(T.countdown(30000), 'less than a minute');
  assert.equal(T.countdown(12 * 60000), '12 min');
  assert.equal(T.countdown(65 * 60000), '1 h 05 min');
  assert.equal(T.countdown(120 * 60000), '2 h');
  assert.equal(T.countdown(26 * 3600000), '1 day 2 h');
  assert.equal(T.countdown(-5), 'now');
  const fri = T.toEpoch('2026-12-26', '12:00');
  assert.equal(T.inWindow(fri, '2026-12-25T18:00', '2026-12-26T18:30'), true);
  assert.equal(T.inWindow(T.toEpoch('2026-12-26', '19:00'), '2026-12-25T18:00', '2026-12-26T18:30'), false);
  assert.equal(T.clockSuspect(Date.UTC(2020, 0, 1), '2026-12-25', '2026-12-27'), true);
  assert.equal(T.clockSuspect(fri, '2026-12-25', '2026-12-27'), false);
  const clk = T.createClock({ nowFn: () => 1000 });
  clk.setSkew(500); assert.equal(clk.now(), 1500);
});

test('registration form checks', async () => {
  const { validateRegistration: v } = await import('../src/lib/registration.js');
  const ok = { name: ' Test  Camper ', age: '19', parent_name: 'Parent Name', parent_phone: '+260 97 000 0000', consent_participation: true };
  const r = v(ok); assert.ok(r.ok); assert.equal(r.row.name, 'Test Camper'); assert.equal(r.row.notes, null);
  assert.equal(v({ ...ok, age: '12' }).ok, false);
  assert.equal(v({ ...ok, parent_phone: 'abc' }).ok, false);
  assert.equal(v({ ...ok, consent_participation: false }).ok, false);
});
