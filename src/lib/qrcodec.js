// Packets passed between phones as QR codes, plus QR drawing and scanning.
import qrcode from '../vendor/qrcode.mjs';

const enc = new TextEncoder(), dec = new TextDecoder();
export const VERSION = 'K1';
export const KINDS = ['lb', 'an', 'ev', 'card'];

let table = null;
export function crc32(str) {
  if (!table) {
    table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; }
  }
  let c = 0xFFFFFFFF;
  for (const b of enc.encode(str)) c = table[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
const hex8 = (n) => n.toString(16).padStart(8, '0');

export function b64urlEncode(str) {
  let bin = '';
  for (const b of enc.encode(str)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function b64urlDecode(s) {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return dec.decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function pack(kind, obj, { maxChunk = 450 } = {}) {
  if (!KINDS.includes(kind)) throw new Error(`unknown packet kind ${kind}`);
  const payload = b64urlEncode(JSON.stringify(obj));
  const mid = hex8(crc32(payload)).slice(0, 6);
  const total = Math.max(1, Math.ceil(payload.length / maxChunk));
  const out = [];
  for (let i = 0; i < total; i++) {
    const chunk = payload.slice(i * maxChunk, (i + 1) * maxChunk);
    out.push(`${VERSION}.${kind}.${mid}.${i + 1}/${total}.${chunk}.${hex8(crc32(chunk))}`);
  }
  return out;
}

export function parse(str) {
  const p = String(str).trim().split('.');
  if (p.length !== 6 || p[0] !== VERSION) return { ok: false, reason: 'format' };
  const [, kind, mid, pos, chunk, crc] = p;
  const m = /^(\d+)\/(\d+)$/.exec(pos);
  if (!KINDS.includes(kind) || !m || !/^[0-9a-f]{6}$/.test(mid)) return { ok: false, reason: 'format' };
  if (hex8(crc32(chunk)) !== crc) return { ok: false, reason: 'crc' };
  const n = +m[1], total = +m[2];
  if (n < 1 || n > total) return { ok: false, reason: 'format' };
  return { ok: true, kind, mid, n, total, chunk };
}

// Feed it scanned strings in any order. Duplicates are ignored.
export function createAssembler() {
  const parts = new Map(); // mid -> {kind,total,chunks:Map}
  const done = new Set();
  return {
    add(str) {
      const p = parse(str);
      if (!p.ok) return { state: 'bad', reason: p.reason };
      if (done.has(p.mid)) return { state: 'duplicate', mid: p.mid };
      let m = parts.get(p.mid);
      if (!m) parts.set(p.mid, (m = { kind: p.kind, total: p.total, chunks: new Map() }));
      if (m.kind !== p.kind || m.total !== p.total) return { state: 'bad', reason: 'mismatch' };
      if (m.chunks.has(p.n)) return { state: 'duplicate', mid: p.mid, have: m.chunks.size, total: m.total };
      m.chunks.set(p.n, p.chunk);
      if (m.chunks.size < m.total) return { state: 'partial', mid: p.mid, have: m.chunks.size, total: m.total, kind: m.kind };
      let payload = '';
      for (let i = 1; i <= m.total; i++) payload += m.chunks.get(i);
      parts.delete(p.mid);
      if (hex8(crc32(payload)).slice(0, 6) !== p.mid) return { state: 'bad', reason: 'assembled' };
      let data;
      try { data = JSON.parse(b64urlDecode(payload)); } catch { return { state: 'bad', reason: 'json' }; }
      done.add(p.mid);
      return { state: 'complete', kind: m.kind, mid: p.mid, data };
    },
  };
}

export function qrMatrix(text, ecc = 'M') {
  const qr = qrcode(0, ecc);
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  return { n, isDark: (r, c) => qr.isDark(r, c) };
}

export function qrSvg(text, { ecc = 'M', cell = 6, margin = 4, dark = '#2A1A14', light = '#FFFFFF' } = {}) {
  const { n, isDark } = qrMatrix(text, ecc);
  const size = (n + margin * 2) * cell;
  let d = '';
  for (let r = 0; r < n; r++) {
    let c = 0;
    while (c < n) {
      if (!isDark(r, c)) { c++; continue; }
      let e = c; while (e < n && isDark(r, e)) e++;
      d += `M${(c + margin) * cell} ${(r + margin) * cell}h${(e - c) * cell}v${cell}h${-(e - c) * cell}z`;
      c = e;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="${size}" height="${size}" fill="${light}"/><path d="${d}" fill="${dark}"/></svg>`;
}

let scanner = null;
export async function loadScanner() {
  if (scanner) return scanner;
  globalThis.self ??= globalThis;
  await import('../vendor/jsQR.js');
  scanner = globalThis.jsQR;
  return scanner;
}
// imageData: {data: Uint8ClampedArray RGBA, width, height}. Returns the text or null.
export async function scan(imageData) {
  const jsQR = await loadScanner();
  const r = jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: 'attemptBoth' });
  return r ? r.data : null;
}
