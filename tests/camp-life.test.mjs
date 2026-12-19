import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateCodes } from '../src/lib/teamcode.js';
import { joinWithCode, redeem, camperStats, badgesEarned, board, tallyAwards, wrapped } from '../src/features/camp-life-logic.js';
const rd = (n) => JSON.parse(readFileSync(new URL(`../src/content/${n}.json`, import.meta.url)));
const camp = rd('camp'), hunt = rd('hunt'), rules = rd('rules'), awards = rd('awards');
let n = 0;
const ev = (o) => ({ id: 'e' + ++n, t: n, dev: 'd', team: null, cid: null, who: null, pts: null, reason: '', ref: null, meta: {}, ...o });

test('team codes: valid joins, bad ones are explained', () => {
  const code = generateCodes(camp.teamCodeSeed, camp.teams.map((t) => t.id), camp.codesPerTeam)[0];
  const ok = joinWithCode(camp, code.code.toLowerCase());
  assert.ok(ok.ok); assert.equal(ok.team.id, code.teamId);
  assert.equal(joinWithCode(camp, 'ABC').ok, false);
  const typo = code.code.slice(0, 5) + (code.code[5] === 'A' ? 'B' : 'A');
  assert.match(joinWithCode(camp, typo).reason, /typing mistake|not one of ours/);
});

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

test('board hides the top three before the reveal', () => {
  const events = camp.teams.map((t, i) => ev({ type: 'points', team: t.id, pts: (i + 1) * 10, reason: 'r' + i, meta: { cat: 'kindness' } }));
  const hiddenB = board(events, rules, camp, 1, 100);
  assert.ok(hiddenB.hidden);
  assert.ok(hiddenB.rows.filter((r) => r.rank <= 3).every((r) => r.total === null));
  assert.ok(hiddenB.rows.filter((r) => r.rank > 3).every((r) => typeof r.total === 'number'));
  assert.ok(board(events, rules, camp, 200, 100).rows.every((r) => typeof r.total === 'number'));
});

test('awards: one vote per camper per award, winner by count', () => {
  const a = awards.items[0].id;
  const events = [ev({ type: 'vote', cid: 'c1', ref: a, meta: { nominee: 'Ruth' } }), ev({ type: 'vote', cid: 'c1', ref: a, meta: { nominee: 'Sam' } }), ev({ type: 'vote', cid: 'c2', ref: a, meta: { nominee: 'Ruth' } })];
  const t = tallyAwards(events, awards).find((x) => x.id === a);
  assert.equal(t.winner, 'Ruth'); assert.deepEqual(t.ranked, [['Ruth', 2]]);
});
