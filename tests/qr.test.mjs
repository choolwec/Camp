import test from 'node:test';
import assert from 'node:assert/strict';
import { crc32, pack, parse, createAssembler, qrSvg, qrMatrix, scan, b64urlEncode, b64urlDecode } from '../src/lib/qrcodec.js';

test('crc32 known vector and base64url unicode round trip', () => {
  assert.equal(crc32('The quick brown fox jumps over the lazy dog').toString(16), '414fa339');
  const s = 'Zambia \u2013 K1,500 \u00e9';
  assert.equal(b64urlDecode(b64urlEncode(s)), s);
});

test('packets: single, multi-chunk out of order, duplicates, corruption', () => {
  const big = { rows: Array.from({ length: 60 }, (_, i) => ({ t: 't' + (i % 5), pts: i, note: 'n'.repeat(10) })) };
  const frames = pack('lb', big, { maxChunk: 200 });
  assert.ok(frames.length > 3);
  assert.ok(frames.every((f) => f.length < 260));
  const asm = createAssembler();
  const order = [...frames].reverse();
  let res;
  for (const f of order) res = asm.add(f);
  assert.equal(res.state, 'complete'); assert.deepEqual(res.data, big); assert.equal(res.kind, 'lb');
  assert.equal(asm.add(frames[0]).state, 'duplicate');
  const asm2 = createAssembler();
  assert.equal(asm2.add(frames[0]).state, 'partial');
  assert.equal(asm2.add(frames[0]).state, 'duplicate');
  const broken = frames[1].replace(/.$/, (c) => (c === '0' ? '1' : '0'));
  assert.deepEqual(asm2.add(broken), { state: 'bad', reason: 'crc' });
  assert.equal(asm2.add('hello').state, 'bad');
  const one = pack('an', { id: 'a1', title: 'Dinner moved' });
  assert.equal(one.length, 1);
  assert.equal(parse(one[0]).ok, true);
  assert.throws(() => pack('zz', {}));
});

test('QR draws and scans back (end to end through jsQR)', async () => {
  const text = pack('an', { id: 'a1', title: 'Movie night at 19:00 in the main shelter' })[0];
  const svg = qrSvg(text);
  assert.ok(svg.startsWith('<svg') && svg.includes('<path'));
  const { n, isDark } = qrMatrix(text);
  const scale = 6, margin = 4, size = (n + margin * 2) * scale;
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = Math.floor(y / scale) - margin, c = Math.floor(x / scale) - margin;
    if (r >= 0 && c >= 0 && r < n && c < n && isDark(r, c)) { const i = (y * size + x) * 4; data[i] = data[i + 1] = data[i + 2] = 0; }
  }
  assert.equal(await scan({ data, width: size, height: size }), text);
  assert.equal(await scan({ data: new Uint8ClampedArray(100 * 100 * 4).fill(255), width: 100, height: 100 }), null);
});

test('offline sharing: events, leaderboard, news and PIN round trip through packets', async () => {
  const L = await import('../src/features/offline-share-logic.js');
  const ev = (i, o = {}) => ({ id: 'id' + i, t: 1000 + i, dev: 'phoneA', type: 'points', team: 't1', cid: 'c1', who: 'Ann', pts: 5, reason: 'Game', ref: 'g' + i, meta: { cat: 'game' }, ...o });
  const events = [...Array(25)].map((_, i) => ev(i)), extra = [ev(99, { type: 'vote', pts: null, ref: 'aw1', meta: { nominee: 'Ruth' } })];
  const unshared = L.unsharedEvents([...events, ...extra, ev(100, { dev: 'other' })], 'phoneA', ['id0']);
  assert.equal(unshared.length, 25);
  const packets = L.packEvents(unshared);
  assert.ok(packets.length > 1);
  const rx = L.createReceiver(); let last;
  for (const p of packets.reverse()) last = rx.add(p);
  assert.equal(last.state, 'ev'); assert.equal(last.events.length, 25);
  assert.deepEqual(last.events.find((e) => e.id === 'id5'), events[5]);
  assert.equal(last.events.find((e) => e.id === 'id99')?.meta.nominee, 'Ruth');
  // bad rows are dropped
  const bad = L.createReceiver().add(pack('ev', { r: [['x', 1, 'd', 'points', 't1', null, null, 99999, '', null, '']] })[0]);
  assert.equal(bad.events.length, 0); assert.equal(bad.dropped, 1);
  const camp = { teams: [{ id: 't1' }, { id: 't2' }] };
  const lb = L.createReceiver().add(L.packLeaderboard(events, {}, camp, 5, 1));
  assert.equal(lb.state, 'lb'); assert.equal(lb.snap.rows[0].team, 't1'); assert.equal(lb.snap.rows[0].total, 125);
  const news = L.createReceiver().add(L.packNews({ id: 'n1', t: 1, title: 'Hello', body: 'World' }));
  assert.equal(news.item.title, 'Hello');
  const h = await L.hashPin('1234');
  assert.equal(await L.checkPin({ leaderPinHash: h }, ' 1234 '), true);
  assert.equal(await L.checkPin({ leaderPinHash: h }, '9999'), false);
  assert.equal(await L.checkPin({}, '1234'), false);
});
