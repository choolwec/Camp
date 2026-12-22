import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { redeem, camperStats, badgesEarned, tallyAwards, wrapped } from '../src/features/camp-life-logic.js';
const rd = (n) => JSON.parse(readFileSync(new URL(`../src/content/${n}.json`, import.meta.url)));
const camp = rd('camp'), hunt = rd('hunt'), awards = rd('awards');
let n = 0;
const ev = (o) => ({ id: 'e' + ++n, t: n, dev: 'd', team: null, cid: null, who: null, pts: null, reason: '', ref: null, meta: {}, ...o });

test('stamp hunt: redeem, repeat and wrong codewords', () => {
  const s = hunt.stations[0];
  const r = redeem(hunt, [], 'c1', ' ' + s.codeword.toLowerCase() + ' ');
  assert.ok(r.ok && !r.already && r.station.id === s.id);
  const again = redeem(hunt, [ev({ type: 'stamp', cid: 'c1', ref: s.id })], 'c1', s.codeword);
  assert.ok(again.already);
  assert.equal(redeem(hunt, [], 'c1', 'nonsense').ok, false);
});

test('badges and wrapped come from the log', () => {
  const events = [...hunt.stations.slice(0, 3).map((s) => ev({ type: 'stamp', cid: 'c1', ref: s.id })), ...[1, 2, 3, 4, 5].map((i) => ev({ type: 'met', cid: 'c1', ref: 'x' + i }))];
  const w = wrapped(events, 'c1', camp, hunt, 'A');
  assert.deepEqual(w.badges.map((b) => b.id).sort(), ['explorer', 'friend']);
  assert.equal(badgesEarned(camperStats([], 'c1', camp, hunt)).length, 0);
});

test('awards: one vote per camper per award, winner by count', () => {
  const a = awards.items[0].id;
  const events = [ev({ type: 'vote', cid: 'c1', ref: a, meta: { nominee: 'Ruth' } }), ev({ type: 'vote', cid: 'c1', ref: a, meta: { nominee: 'Sam' } }), ev({ type: 'vote', cid: 'c2', ref: a, meta: { nominee: 'Ruth' } })];
  const t = tallyAwards(events, awards).find((x) => x.id === a);
  assert.equal(t.winner, 'Ruth'); assert.deepEqual(t.ranked, [['Ruth', 2]]);
});

test('awards: spelling and spacing do not split a nominee', () => {
  const a = awards.items[0].id;
  const votes = ['John', 'john ', 'JOHN', 'Mary', 'Mary'].map((n, i) => ev({ type: 'vote', cid: 'c' + i, ref: a, meta: { nominee: n } }));
  assert.equal(tallyAwards(votes, awards).find((x) => x.id === a).winner, 'John');
});
