import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, memoryAdapter } from '../src/lib/storage.js';
import { createLog, activeEvents, teamTotals, standings, stampsFor } from '../src/lib/eventlog.js';
import { createOutbox } from '../src/lib/outbox.js';
import { createSync, memoryTransport, offlineTransport } from '../src/lib/sync.js';
import { generateCodes, buildIndex, lookup, formatCode, ALPHABET } from '../src/lib/teamcode.js';

const rules = { caps: { perReasonPerTeam: { kindness: 40, game: 60 }, perGame: 30 } };
const phone = async (dev, transport) => {
  const store = createStore(memoryAdapter(), dev);
  let t = 1000; const nowFn = () => (t += 10);
  const log = createLog(store, { dev, nowFn });
  await log.load();
  const outbox = createOutbox(store);
  const sync = createSync({ log, outbox, store, transport, nowFn });
  return { log, outbox, sync, store };
};

test('totals: caps, voids, ranking and ties', async () => {
  const ph = await phone('p1', offlineTransport);
  const pts = (team, n, reason, cat, ref) => ph.sync.record({ type: 'points', team, pts: n, reason, ref, meta: { cat } });
  await pts('t1', 25, 'chess', 'game', 'chess');
  await pts('t1', 25, 'chess again', 'game', 'chess');   // game cap 30: only 5 more
  const bad = await pts('t2', 50, 'oops', 'kindness');     // kindness cap 40
  await pts('t2', 20, 'carried water', 'kindness');         // already capped: 0
  await ph.sync.record({ type: 'void', ref: bad.id, reason: 'entered by mistake' });
  await pts('t3', 10, 'quiz', 'game', 'quiz');
  await pts('t3', -5, 'late', 'other');
  const ev = ph.log.all();
  const tot = teamTotals(ev, rules, ['t1', 't2', 't3', 't4']);
  assert.equal(tot.t1.total, 30); assert.equal(tot.t1.capped, 20);
  assert.equal(tot.t2.total, 20);
  assert.equal(tot.t3.total, 5);
  assert.equal(tot.t4.total, 0);
  const rank = standings(ev, rules, ['t1', 't2', 't3', 't4']);
  assert.deepEqual(rank.map((r) => r.team), ['t1', 't2', 't3', 't4']);
  assert.deepEqual(rank.map((r) => r.rank), [1, 2, 3, 4]);
  assert.equal(activeEvents(ev).some((e) => e.type === 'void'), false);
  await ph.log.append({ type: 'stamp', cid: 'c1', ref: 'riverside' });
  await ph.log.append({ type: 'stamp', cid: 'c1', ref: 'riverside' });
  assert.deepEqual(stampsFor(ph.log.all(), 'c1'), ['riverside']);
});

test('two phones converge through a server, in any order', async () => {
  const server = memoryTransport();
  const a = await phone('A', memoryTransport(server.server));
  const b = await phone('B', memoryTransport(server.server));
  await a.sync.record({ type: 'points', team: 't1', pts: 10, reason: 'x', meta: { cat: 'other' } });
  await b.sync.record({ type: 'points', team: 't2', pts: 7, reason: 'y', meta: { cat: 'other' } });
  await b.sync.record({ type: 'stamp', cid: 'c9', ref: 'kitchen' });
  assert.equal((await b.sync.status()).pending, 2);
  await a.sync.run(); await b.sync.run(); await a.sync.run(); await a.sync.run();
  assert.equal((await a.sync.status()).pending, 0);
  assert.deepEqual(a.log.all().map((e) => e.id), b.log.all().map((e) => e.id));
  assert.equal(a.log.size(), 3);
  assert.deepEqual(standings(a.log.all(), {}, ['t1', 't2']), standings(b.log.all(), {}, ['t1', 't2']));
  assert.equal(server.server.records.length, 3);   // no duplicates on the server
});

test('offline: record is kept and sync reports the error, outbox retries', async () => {
  const ph = await phone('O', offlineTransport);
  await ph.sync.record({ type: 'points', team: 't1', pts: 1, reason: 'a', meta: {} });
  const s = await ph.sync.run();
  assert.equal(s.pending, 1); assert.equal(s.lastError, 'offline');
  let calls = 0;
  const flaky = { push: async (r) => { if (++calls === 1) throw new Error('boom'); }, pull: async () => ({ records: [], cursor: 1 }) };
  const ph2 = await phone('F', flaky);
  for (let i = 0; i < 3; i++) await ph2.sync.record({ type: 'points', team: 't1', pts: 1, reason: 'r' + i, meta: {} });
  assert.equal((await ph2.sync.run()).pending, 3);
  assert.equal((await ph2.sync.run()).pending, 0);
  const again = await ph2.log.merge(ph2.log.all());   // merging own records adds nothing
  assert.equal(again.length, 0);
});

test('team codes: deterministic, unique, typo-safe', () => {
  const teams = ['t1', 't2', 't3', 't4', 't5'];
  const a = generateCodes('seed', teams, 8), b = generateCodes('seed', teams, 8);
  assert.deepEqual(a, b);
  assert.equal(new Set(a.map((c) => c.code)).size, 40);
  assert.ok(a.every((c) => c.code.length === 6 && [...c.code].every((ch) => ALPHABET.includes(ch))));
  const idx = buildIndex(a);
  const c = a[10];
  assert.deepEqual(lookup(idx, formatCode(c.code).toLowerCase()), { ok: true, ...c });
  let bad = 0, caught = 0;
  for (let i = 0; i < 5; i++) {
    const ch = ALPHABET[(ALPHABET.indexOf(c.code[i]) + 1) % ALPHABET.length];
    const typo = c.code.slice(0, i) + ch + c.code.slice(i + 1);
    bad++; if (lookup(idx, typo).ok === false) caught++;
  }
  assert.equal(caught, bad);
  assert.equal(lookup(idx, 'AB').reason, 'format');
  assert.equal(lookup(idx, 'ABCDE0').reason, 'format');
});

test('supabase transport: strips fields, skips letters, tracks the cursor', async () => {
  const { supabaseTransport } = await import('../src/lib/supabase-transport.js');
  const calls = [];
  const fetchFn = async (url, o = {}) => { calls.push({ url, o }); return { ok: true, json: async () => [{ id: 'a', received_at: '2026-12-25T10:00:00Z', t: 1, type: 'points' }] }; };
  const tr = supabaseTransport({ url: 'https://x.supabase.co/', key: 'k', fetchFn });
  await tr.push([{ id: 'a', t: 1, dev: 'd', type: 'points', team: 't1', extra: 'no', meta: {} }, { id: 'b', t: 2, dev: 'd', type: 'letter', meta: {} }]);
  const body = JSON.parse(calls[0].o.body);
  assert.equal(body.length, 1); assert.equal(body[0].extra, undefined);
  assert.match(calls[0].url, /on_conflict=id/);
  const r = await tr.pull(null);
  assert.equal(r.cursor, '2026-12-25T10:00:00Z'); assert.equal(r.records[0].received_at, undefined);
  await tr.pull(r.cursor); assert.match(calls[2].url, /received_at=gt\./);
});
