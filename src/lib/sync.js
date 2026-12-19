// Ties the log and the outbox to a transport. The transport is swappable: nothing (offline), memory (tests), Supabase (M8).
// transport.push(records) resolves when accepted. transport.pull(cursor) resolves {records, cursor}.
export function createSync({ log, outbox, store, transport, nowFn = Date.now }) {
  const state = { lastSync: null, lastError: null, running: false };
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => fn());
  return {
    // Record something that happened on this phone.
    async record(partial) {
      const rec = await log.append(partial);
      await outbox.enqueue(rec);
      emit();
      return rec;
    },
    async run() {
      if (state.running) return this.status();
      state.running = true;
      try {
        await outbox.flush((recs) => transport.push(recs));
        const cursor = await store.get('cursor', null);
        const res = await transport.pull(cursor);
        if (res.records?.length) await log.merge(res.records);
        if (res.cursor !== undefined) await store.set('cursor', res.cursor);
        state.lastSync = nowFn(); state.lastError = null;
      } catch (e) {
        state.lastError = e?.message || String(e);
      } finally { state.running = false; emit(); }
      return this.status();
    },
    async status() {
      return { pending: await outbox.size(), lastSync: state.lastSync, lastError: state.lastError, running: state.running };
    },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}

export const offlineTransport = {
  async push() { throw new Error('offline'); },
  async pull() { throw new Error('offline'); },
};

// A fake server for tests and rehearsal. Idempotent by id.
export function memoryTransport(server = { records: [], ids: new Set() }) {
  return {
    server,
    async push(recs) { for (const r of recs) if (!server.ids.has(r.id)) { server.ids.add(r.id); server.records.push(r); } },
    async pull(cursor) {
      const from = cursor ?? 0;
      return { records: server.records.slice(from), cursor: server.records.length };
    },
  };
}
