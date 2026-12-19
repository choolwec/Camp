// Team codes: 5 characters from a fixed seed plus 1 check character. Any phone can validate them offline.
import { createRng, hashString } from './rng.js';

export const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // 31 characters: no 0, O, 1, I, L
const check = (s) => {
  let sum = 0;
  for (let i = 0; i < s.length; i++) sum += (ALPHABET.indexOf(s[i]) + 1) * (i + 1);
  return ALPHABET[sum % ALPHABET.length];
};

export function generateCodes(seed, teamIds, perTeam) {
  const codes = [], used = new Set();
  for (const teamId of teamIds) {
    const rng = createRng(hashString(`${seed}|${teamId}`));
    for (let n = 0; n < perTeam; n++) {
      let body;
      do { body = ''; for (let i = 0; i < 5; i++) body += ALPHABET[rng.int(ALPHABET.length)]; } while (used.has(body));
      used.add(body);
      codes.push({ code: body + check(body), teamId, n: n + 1 });
    }
  }
  return codes;
}

export const buildIndex = (codes) => new Map(codes.map((c) => [c.code, c]));
export const formatCode = (code) => `${code.slice(0, 3)}-${code.slice(3)}`;

export function lookup(index, input) {
  const s = String(input || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (s.length !== 6 || [...s].some((ch) => !ALPHABET.includes(ch))) return { ok: false, reason: 'format' };
  if (check(s.slice(0, 5)) !== s[5]) return { ok: false, reason: 'check' };
  const hit = index.get(s);
  return hit ? { ok: true, ...hit } : { ok: false, reason: 'unknown' };
}
