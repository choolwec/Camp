// Pure rules for the camp life layer: joining a team, the stamp hunt, badges, Awards Night and Camp Wrapped.
// Everything is computed from the event log. Nothing here touches the screen.
import { generateCodes, buildIndex, lookup } from '../lib/teamcode.js';
import { activeEvents, standings, stampsFor, metFor } from '../lib/eventlog.js';

export function teamCodeIndex(camp) {
  return buildIndex(generateCodes(camp.teamCodeSeed, camp.teams.map((t) => t.id), camp.codesPerTeam || 9));
}

// Checks a typed team code. Returns {ok, team} or {ok:false, reason}.
export function joinWithCode(camp, input, index = teamCodeIndex(camp)) {
  const r = lookup(index, input);
  if (!r.ok) return { ok: false, reason: { format: 'Codes have 6 letters and numbers.', check: 'That code has a typing mistake. Check it and try again.', unknown: 'That code is not one of ours.' }[r.reason] };
  return { ok: true, team: camp.teams.find((t) => t.id === r.teamId), code: r.code };
}

// Normalises what a camper types as a codeword.
export const normaliseCodeword = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

// Returns {ok, station, already} for a typed codeword.
export function redeem(hunt, events, cid, input) {
  const w = normaliseCodeword(input);
  const station = hunt.stations.find((s) => normaliseCodeword(s.codeword) === w);
  if (!w || !station) return { ok: false, reason: 'That codeword does not match a station.' };
  const already = stampsFor(events, cid).includes(station.id);
  return { ok: true, station, already };
}

export const BADGES = [
  { id: 'explorer', name: 'Explorer', test: (s) => s.stamps >= 3, text: 'Found 3 stations' },
  { id: 'pathfinder', name: 'Pathfinder', test: (s) => s.stamps >= 6, text: 'Found 6 stations' },
  { id: 'master', name: 'Higher Ground Master', test: (s, c) => s.stamps >= c.stations, text: 'Found every station' },
  { id: 'friend', name: 'Friend Maker', test: (s) => s.met >= 5, text: 'Met 5 people' },
  { id: 'connector', name: 'Connector', test: (s) => s.met >= 15, text: 'Met 15 people' },
  { id: 'player', name: 'Team Player', test: (s) => s.games >= 5, text: 'Finished 5 game turns' },
  { id: 'voice', name: 'Firelight Voice', test: (s) => s.words >= 1, text: 'Shared at the fire' },
];

export function camperStats(events, cid, camp, hunt) {
  const ev = activeEvents(events).filter((e) => e.cid === cid);
  return {
    stamps: stampsFor(events, cid).length, met: metFor(events, cid).length,
    games: ev.filter((e) => e.type === 'points' && e.meta?.cat === 'game').length,
    points: ev.filter((e) => e.type === 'points').reduce((a, e) => a + (e.pts || 0), 0),
    words: ev.filter((e) => e.type === 'letter' && e.meta?.kind === 'fire').length,
    letters: ev.filter((e) => e.type === 'letter' && e.meta?.kind === 'letter').length,
    stations: hunt.stations.length,
  };
}
export const badgesEarned = (stats) => BADGES.filter((b) => b.test(stats, { stations: stats.stations })).map(({ id, name, text }) => ({ id, name, text }));

// The leaderboard. Before the reveal time the top three are hidden so Awards Night keeps its surprise.
export function board(events, rules, camp, nowMs, revealMs) {
  const rows = standings(events, rules, camp.teams.map((t) => t.id)).map((r) => ({ ...r, team: camp.teams.find((t) => t.id === r.team) || { id: r.team, name: r.team } }));
  const hidden = nowMs < revealMs;
  return { hidden, rows: hidden ? rows.map((r) => (r.rank <= 3 ? { ...r, total: null, hidden: true } : r)) : rows };
}

// Awards Night: votes are events of type "vote" with ref = award id and meta.nominee = a name.
export function tallyAwards(events, awards) {
  return awards.items.map((a) => {
    const counts = new Map();
    const seenVoter = new Set();
    for (const e of activeEvents(events)) {
      if (e.type !== 'vote' || e.ref !== a.id) continue;
      const k = `${e.cid}|${e.ref}`; if (seenVoter.has(k)) continue; seenVoter.add(k); // one vote per camper per award
      const n = String(e.meta?.nominee || '').trim(); if (n) counts.set(n, (counts.get(n) || 0) + 1);
    }
    const ranked = [...counts].sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]));
    return { ...a, ranked, winner: ranked[0] ? ranked[0][0] : null };
  });
}

// Camp Wrapped: a short personal summary.
export function wrapped(events, cid, camp, hunt, name) {
  const s = camperStats(events, cid, camp, hunt);
  return { name, ...s, badges: badgesEarned(s) };
}
