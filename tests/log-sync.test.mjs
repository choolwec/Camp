import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore, memoryAdapter } from '../src/lib/storage.js';
import { createLog, activeEvents, stampsFor } from '../src/lib/eventlog.js';
import { createOutbox } from '../src/lib/outbox.js';
import { createSync, memoryTransport, offlineTransport } from '../src/lib/sync.js';

const phone = async (dev, transport) => {
  const store = createStore(memoryAdapter(), dev);
  let t = 1000; const nowFn = () => (t += 10);
  const log = createLog(store, { dev, nowFn });
  await log.load();
  const outbox = createOutbox(store);
  const sync = createSync({ log, outbox, store, transport, nowFn });
  return { log, outbox, sync, store };
};

test('voided records drop out and stamps are counted once', async () => {
  const ph = await phone('p1', offlineTransport);
  const bad = await ph.sync.record({ type: 'vote', cid: 'c1', ref: 'aw1', meta: { nominee: 'Oops' } });
  await ph.sync.record({ type: 'void', ref: bad.id, reason: 'entered by mistake' });
  await ph.log.append({ type: 'stamp', cid: 'c1', ref: 'riverside' });
  await ph.log.append({ type: 'stamp', cid: 'c1', ref: 'riverside' });
  assert.equal(activeEvents(ph.log.all()).some((e) => e.type === 'void' || e.id === bad.id), false);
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
