// Moving votes, news and cards between phones with no network: everything travels as QR codes.
// Pure functions. The screens in offline-pages.js call these.
import { pack, createAssembler } from '../lib/qrcodec.js';

const SHAREABLE = new Set(['vote', 'void']);
// Compact row: [id, t, dev, type, team, cid, who, pts, reason, ref, cat]
export const toRow = (e) => [e.id, e.t, e.dev, e.type, e.team, e.cid, e.who, e.pts, e.reason, e.ref, e.meta?.cat || (e.meta?.nominee ? 'n:' + e.meta.nominee : e.meta?.name ? 'm:' + e.meta.name : '')];
export function fromRow(r) {
  const [id, t, dev, type, team, cid, who, pts, reason, ref, cat] = r;
  const meta = {};
  if (typeof cat === 'string') { if (cat.startsWith('n:')) meta.nominee = cat.slice(2); else if (cat.startsWith('m:')) meta.name = cat.slice(2); else if (cat) meta.cat = cat; }
  return { id, t, dev, type, team, cid, who, pts, reason, ref, meta };
}
const validRow = (r) => Array.isArray(r) && r.length === 11 && typeof r[0] === 'string' && r[0].length <= 40 && Number.isFinite(r[1]) && SHAREABLE.has(r[3]) && r[7] === null;

// Events to send: ones made on this phone (dev) that have not been marked as shared.
export const unsharedEvents = (events, dev, sharedIds = []) => { const s = new Set(sharedIds); return events.filter((e) => e.dev === dev && SHAREABLE.has(e.type) && !s.has(e.id)); };
export const packEvents = (events, maxChunk = 380) => (events.length ? pack('ev', { r: events.map(toRow) }, { maxChunk }) : []);

export const packNews = (n) => pack('an', { id: n.id, t: n.t, ti: String(n.title).slice(0, 80), b: String(n.body).slice(0, 300), lv: n.level || 'info' })[0];

// Feed scanned text. Returns what happened so the screen can say it: {state:'partial'|'bad'|'duplicate'|'ev'|'an'|'card', ...}
export function createReceiver() {
  const asm = createAssembler();
  return {
    add(text) {
      const r = asm.add(text);
      if (r.state !== 'complete') return r;
      const d = r.data || {};
      if (r.kind === 'ev') {
        const rows = (Array.isArray(d.r) ? d.r : []).filter(validRow);
        return { state: 'ev', events: rows.map(fromRow), dropped: (d.r || []).length - rows.length };
      }
      if (r.kind === 'an') return { state: 'an', item: { id: String(d.id || ''), t: d.t, title: String(d.ti || ''), body: String(d.b || ''), level: d.lv || 'info', team: null } };
      if (r.kind === 'card') return { state: 'card', cid: d.c, name: d.n };
      return { state: 'bad', reason: 'kind' };
    },
  };
}

// Leader PIN: the camp config holds only a hash. SHA-256 of "kuzipa26:" + pin.
export async function hashPin(pin, subtle = globalThis.crypto?.subtle) {
  const bytes = new TextEncoder().encode('kuzipa26:' + String(pin).trim());
  const d = new Uint8Array(await subtle.digest('SHA-256', bytes));
  return [...d].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export async function checkPin(camp, pin) { return Boolean(camp.leaderPinHash) && (await hashPin(pin)) === camp.leaderPinHash; }
