// Time-ordered ids: 9 base32 characters of milliseconds, then 5 random ones.
const B32 = '0123456789abcdefghjkmnpqrstvwxyz';

export function newId(now = Date.now(), rand = Math.random) {
  let t = Math.floor(now);
  let head = '';
  for (let i = 0; i < 9; i++) { head = B32[t % 32] + head; t = Math.floor(t / 32); }
  let tail = '';
  for (let i = 0; i < 5; i++) tail += B32[Math.floor(rand() * 32)];
  return head + tail;
}

export async function deviceId(store, rand = Math.random) {
  let id = await store.get('device', null);
  if (!id) {
    id = 'd' + newId(Date.now(), rand).slice(9) + newId(Date.now(), rand).slice(9);
    await store.set('device', id);
  }
  return id;
}
