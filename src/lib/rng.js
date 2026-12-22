// Seeded randomness. Same seed gives the same sequence on every phone.
export function hashString(str) {
  let h = 2166136261 >>> 0; // FNV-1a
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}

export function randomSeed(cryptoObj = globalThis.crypto) {
  if (cryptoObj?.getRandomValues) return cryptoObj.getRandomValues(new Uint32Array(1))[0];
  return (Math.random() * 4294967296) >>> 0;
}

export function createRng(seed = randomSeed()) {
  let a = (typeof seed === 'string' ? hashString(seed) : seed) >>> 0;
  const next = () => { // mulberry32
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rng = {
    next,
    int: (n) => Math.floor(next() * n),
    chance: (p) => next() < p,
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    range: (lo, hi) => lo + next() * (hi - lo),
    shuffle(arr) {
      const out = arr.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
    deck: (items, opts) => createDeck(items, rng, opts),
  };
  return rng;
}

// A deck that never repeats a card. `seen` is a Set of ids that survives restarts if the caller saves it.
export function createDeck(items, rng, { seen = new Set(), key = 'id' } = {}) {
  const order = rng.shuffle(items);
  let i = 0;
  return {
    draw(filter = null) {
      for (let n = 0; n < order.length; n++) {
        const idx = (i + n) % order.length;
        const card = order[idx];
        if (seen.has(card[key])) continue;
        if (filter && !filter(card)) continue;
        seen.add(card[key]);
        i = idx + 1;
        return card;
      }
      return null; // exhausted for this filter
    },
    remaining: (filter = null) => order.filter((c) => !seen.has(c[key]) && (!filter || filter(c))).length,
    seenIds: () => [...seen],
    // With a filter, only those cards come back into play.
    reset(filter = null) { if (filter) for (const c of order) { if (filter(c)) seen.delete(c[key]); } else seen.clear(); i = 0; },
  };
}
