// Sync transport for the online mode. Plain fetch against Supabase's REST API, so there is no SDK to cache or break.
// push(records) inserts new events (duplicates are ignored). pull(cursor) returns events received after the cursor.
export function supabaseTransport({ url, key, fetchFn = globalThis.fetch }) {
  const base = `${url.replace(/\/$/, '')}/rest/v1/events`;
  const headers = { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  const strip = ({ id, t, dev, type, team, cid, who, pts, reason, ref, meta }) => ({ id, t, dev, type, team, cid, who, pts, reason, ref, meta });
  return {
    async push(records) {
      if (!records.length) return;
      const res = await fetchFn(`${base}?on_conflict=id`, { method: 'POST', headers: { ...headers, Prefer: 'resolution=ignore-duplicates,return=minimal' }, body: JSON.stringify(records.filter((r) => r.type !== 'letter').map(strip)) });
      if (!res.ok) throw new Error(`push failed (${res.status})`);
    },
    async pull(cursor) {
      const q = cursor ? `&received_at=gt.${encodeURIComponent(cursor)}` : '';
      const res = await fetchFn(`${base}?select=*&order=received_at.asc&limit=1000${q}`, { headers });
      if (!res.ok) throw new Error(`pull failed (${res.status})`);
      const rows = await res.json();
      const last = rows.length ? rows[rows.length - 1].received_at : cursor;
      return { records: rows.map(({ received_at, ...r }) => r), cursor: last };
    },
  };
}
