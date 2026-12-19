// The append-only event log: single source of truth for points, stamps, badges and votes.
// Totals are always computed from it, never stored. Merging is by id, so it is idempotent.
import { newId } from './ids.js';

const byTime = (a, b) => a.t - b.t || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function createLog(store, { dev = 'local', key = 'log', nowFn = Date.now } = {}) {
  let events = [];
  const ids = new Set();
  const save = () => store.set(key, events);
  const add = (rec) => { if (ids.has(rec.id)) return false; ids.add(rec.id); events.push(rec); return true; };
  return {
    async load() {
      events = []; ids.clear();
      for (const r of await store.get(key, [])) add(r);
      return events.length;
    },
    async append(p) {
      const rec = {
        id: p.id || newId(nowFn()), t: p.t ?? nowFn(), dev, type: p.type,
        team: p.team ?? null, cid: p.cid ?? null, who: p.who ?? null,
        pts: p.pts ?? null, reason: p.reason ?? '', ref: p.ref ?? null, meta: p.meta ?? {},
      };
      add(rec);
      await save();
      return rec;
    },
    // Returns the records that were new.
    async merge(records) {
      const fresh = records.filter((r) => r && r.id && add(r));
      if (fresh.length) await save();
      return fresh;
    },
    all: () => events.slice().sort(byTime),
    active: () => activeEvents(events),
    size: () => events.length,
  };
}

// Events with void records and the records they cancel removed.
export function activeEvents(events) {
  const voided = new Set(events.filter((e) => e.type === 'void').map((e) => e.ref));
  return events.filter((e) => e.type !== 'void' && !voided.has(e.id)).sort(byTime);
}

// Points per team. Caps apply to positive awards only, in time order, so every phone computes the same answer.
export function teamTotals(events, rules = {}, teamIds = []) {
  const caps = rules.caps || {};
  const perCat = caps.perReasonPerTeam || {};
  const perGame = caps.perGame ?? Infinity;
  const out = {};
  for (const id of teamIds) out[id] = { total: 0, byCat: {}, capped: 0, reasons: new Set() };
  const usedCat = {}, usedRef = {};
  for (const e of activeEvents(events)) {
    if (e.type !== 'points' || !e.team || typeof e.pts !== 'number') continue;
    const t = (out[e.team] ||= { total: 0, byCat: {}, capped: 0, reasons: new Set() });
    const cat = e.meta?.cat || 'other';
    let pts = e.pts;
    if (pts > 0) {
      let room = Infinity;
      const ck = `${e.team}|${cat}`;
      if (perCat[cat] !== undefined) room = Math.min(room, perCat[cat] - (usedCat[ck] || 0));
      if (cat === 'game' && e.ref) room = Math.min(room, perGame - (usedRef[`${e.team}|${e.ref}`] || 0));
      pts = Math.max(0, Math.min(pts, room));
      t.capped += e.pts - pts;
      usedCat[ck] = (usedCat[ck] || 0) + pts;
      if (cat === 'game' && e.ref) usedRef[`${e.team}|${e.ref}`] = (usedRef[`${e.team}|${e.ref}`] || 0) + pts;
    }
    t.total += pts;
    t.byCat[cat] = (t.byCat[cat] || 0) + pts;
    if (pts > 0) t.reasons.add(e.reason);
  }
  return out;
}

// Ranked list. Ties on points are broken by the number of different reasons, then shared.
export function standings(events, rules = {}, teamIds = []) {
  const totals = teamTotals(events, rules, teamIds);
  const rows = Object.entries(totals)
    .map(([team, t]) => ({ team, total: t.total, distinct: t.reasons.size, capped: t.capped, byCat: t.byCat }))
    .sort((a, b) => b.total - a.total || b.distinct - a.distinct || (a.team < b.team ? -1 : 1));
  let rank = 0, prev = null;
  rows.forEach((r, i) => {
    if (!prev || prev.total !== r.total || prev.distinct !== r.distinct) rank = i + 1;
    r.rank = rank; prev = r;
  });
  return rows;
}

export const stampsFor = (events, cid) => [...new Set(activeEvents(events).filter((e) => e.type === 'stamp' && e.cid === cid).map((e) => e.ref))];
export const badgesFor = (events, cid) => [...new Set(activeEvents(events).filter((e) => e.type === 'badge' && e.cid === cid).map((e) => e.ref))];
export const metFor = (events, cid) => [...new Set(activeEvents(events).filter((e) => e.type === 'met' && e.cid === cid).map((e) => e.ref))];
