// Camp time is Africa/Lusaka, UTC+2, no daylight saving. All maths is on epoch milliseconds.
export const DEFAULT_OFFSET = 120;
const pad = (n) => String(n).padStart(2, '0');

export function toEpoch(date, time = '00:00', off = DEFAULT_OFFSET) {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return Date.UTC(y, m - 1, d, hh, mm) - off * 60000;
}
export function toEpochDT(dt, off = DEFAULT_OFFSET) {
  const [d, t] = dt.split('T');
  return toEpoch(d, t, off);
}
export function localParts(ms, off = DEFAULT_OFFSET) {
  const d = new Date(ms + off * 60000);
  return {
    date: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
    time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`,
    dow: d.getUTCDay(),
  };
}
export function formatDate(ms, off = DEFAULT_OFFSET) {
  const [y, m, d] = localParts(ms, off).date.split('-');
  return `${d}/${m}/${y}`;
}
export const formatTime = (ms, off = DEFAULT_OFFSET) => localParts(ms, off).time;

export function createClock({ nowFn = Date.now, skewMs = 0 } = {}) {
  let skew = skewMs;
  return { now: () => nowFn() + skew, setSkew: (ms) => { skew = ms; }, skew: () => skew };
}

// Adds startMs and endMs. An item ends at its `end`, else when the next item that day starts, else after 60 minutes.
export function withTimes(items, off = DEFAULT_OFFSET) {
  const sorted = items
    .map((it) => ({ ...it, startMs: toEpoch(it.day, it.start, off) }))
    .sort((a, b) => a.startMs - b.startMs || String(a.id).localeCompare(String(b.id)));
  return sorted.map((it, i) => {
    let endMs;
    if (it.end) endMs = toEpoch(it.day, it.end, off);
    else {
      const nxt = sorted[i + 1];
      endMs = nxt && nxt.day === it.day && nxt.startMs > it.startMs ? nxt.startMs : it.startMs + 3600000;
    }
    if (endMs <= it.startMs) endMs = it.startMs + 3600000;
    return { ...it, endMs };
  });
}

// `timed` comes from withTimes().
export function currentAndNext(timed, nowMs) {
  let current = null;
  for (const it of timed) if (it.startMs <= nowMs && nowMs < it.endMs) current = it;
  const next = timed.find((it) => it.startMs > nowMs) || null;
  return {
    current, next,
    before: timed.length > 0 && nowMs < timed[0].startMs,
    after: timed.length > 0 && !current && !next,
  };
}

export function countdown(ms) {
  if (ms <= 0) return 'now';
  const mins = Math.floor(ms / 60000);
  if (ms < 60000) return 'less than a minute';
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60), m = mins % 60;
  if (h < 24) return m ? `${h} h ${pad(m)} min` : `${h} h`;
  const d = Math.floor(h / 24), hh = h % 24;
  return `${d} day${d === 1 ? '' : 's'}${hh ? ` ${hh} h` : ''}`;
}

export const inWindow = (nowMs, startDT, endDT, off = DEFAULT_OFFSET) =>
  nowMs >= toEpochDT(startDT, off) && nowMs < toEpochDT(endDT, off);

// True when the phone clock is far from the camp dates, which usually means it is set wrong.
export function clockSuspect(nowMs, startDate, endDate, off = DEFAULT_OFFSET, slackDays = 30) {
  const slack = slackDays * 86400000;
  return nowMs < toEpoch(startDate, '00:00', off) - slack || nowMs > toEpoch(endDate, '23:59', off) + slack;
}
