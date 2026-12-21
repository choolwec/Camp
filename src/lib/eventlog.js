// The append-only event log: single source of truth for stamps, badges, friends and votes.
// Counts are always computed from it, never stored. Merging is by id, so it is idempotent.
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

export const stampsFor = (events, cid) => [...new Set(activeEvents(events).filter((e) => e.type === 'stamp' && e.cid === cid).map((e) => e.ref))];
export const badgesFor = (events, cid) => [...new Set(activeEvents(events).filter((e) => e.type === 'badge' && e.cid === cid).map((e) => e.ref))];
export const metFor = (events, cid) => [...new Set(activeEvents(events).filter((e) => e.type === 'met' && e.cid === cid).map((e) => e.ref))];
