// Key-value storage with swappable adapters. Values are JSON.
export function memoryAdapter() {
  const m = new Map();
  return {
    async get(k) { return m.has(k) ? m.get(k) : null; },
    async set(k, v) { m.set(k, v); },
    async del(k) { m.delete(k); },
    async keys() { return [...m.keys()]; },
  };
}

export function localStorageAdapter(ls) {
  return {
    async get(k) { return ls.getItem(k); },
    async set(k, v) { ls.setItem(k, v); },
    async del(k) { ls.removeItem(k); },
    async keys() { const out = []; for (let i = 0; i < ls.length; i++) out.push(ls.key(i)); return out; },
  };
}

// Browser only. `factory` is window.indexedDB.
export function idbAdapter(factory, dbName = 'kuzipa26') {
  let dbp = null;
  const open = () => (dbp ||= new Promise((res, rej) => {
    const r = factory.open(dbName, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => { dbp = null; rej(r.error); };
  }));
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const tx = db.transaction('kv', mode);
      const req = fn(tx.objectStore('kv'));
      tx.oncomplete = () => res(req ? req.result : undefined);
      tx.onerror = () => rej(tx.error);
      tx.onabort = () => rej(tx.error);
    });
  };
  return {
    get: (k) => run('readonly', (s) => s.get(k)).then((v) => (v === undefined ? null : v)),
    set: (k, v) => run('readwrite', (s) => s.put(v, k)),
    del: (k) => run('readwrite', (s) => s.delete(k)),
    keys: () => run('readonly', (s) => s.getAllKeys()),
  };
}

export function pickAdapter(env = globalThis) {
  if (env.indexedDB) return idbAdapter(env.indexedDB);
  if (env.localStorage) return localStorageAdapter(env.localStorage);
  return memoryAdapter();
}

// Some browsers offer a database that then refuses to open. Try it, and fall back rather than show nothing.
export async function pickWorkingAdapter(env = globalThis) {
  for (const make of [() => env.indexedDB && idbAdapter(env.indexedDB), () => env.localStorage && localStorageAdapter(env.localStorage)]) {
    try { const a = make(); if (a) { await a.get('probe'); return a; } } catch { /* try the next one */ }
  }
  return memoryAdapter();
}

export function createStore(adapter, ns = 'kuzipa26') {
  const k = (key) => `${ns}:${key}`;
  const chains = new Map();
  const store = {
    async get(key, def = null) {
      const raw = await adapter.get(k(key));
      if (raw == null) return def;
      try { return JSON.parse(raw); } catch { return def; }
    },
    async set(key, val) { await adapter.set(k(key), JSON.stringify(val)); },
    async del(key) { await adapter.del(k(key)); },
    async keys(prefix = '') {
      const all = await adapter.keys();
      return all.filter((x) => x.startsWith(k(prefix))).map((x) => x.slice(ns.length + 1));
    },
    // Read, change, write, one at a time per key.
    update(key, fn, def = null) {
      const prev = chains.get(key) || Promise.resolve();
      const run = prev.then(async () => {
        const next = await fn(await store.get(key, def));
        await store.set(key, next);
        return next;
      });
      chains.set(key, run.catch(() => {}));
      return run;
    },
    async persist(nav = globalThis.navigator) {
      try { return nav?.storage?.persist ? await nav.storage.persist() : false; } catch { return false; }
    },
  };
  return store;
}
