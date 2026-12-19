// Records waiting to be sent. Safe to retry: the receiver dedupes by id.
export function createOutbox(store, { key = 'outbox' } = {}) {
  return {
    async enqueue(rec) {
      await store.update(key, (q) => (q.some((r) => r.id === rec.id) ? q : [...q, rec]), []);
    },
    pending: () => store.get(key, []),
    async size() { return (await store.get(key, [])).length; },
    async markSent(ids) {
      const s = new Set(ids);
      await store.update(key, (q) => q.filter((r) => !s.has(r.id)), []);
    },
    // send(records) must resolve only when the batch is accepted. Stops at the first failure.
    async flush(send, { batch = 50 } = {}) {
      let sent = 0;
      for (;;) {
        const q = await store.get(key, []);
        if (!q.length) return { sent, failed: false };
        const part = q.slice(0, batch);
        try { await send(part); } catch (e) { return { sent, failed: true, error: e?.message || String(e) }; }
        await this.markSent(part.map((r) => r.id));
        sent += part.length;
      }
    },
  };
}
