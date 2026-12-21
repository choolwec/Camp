// The top of Today and "Drag through the day". Both run on the phone's clock, shown in camp time.
import { h, button } from '../ui/components.js';
import { haptic, sound } from '../ui/motion.js';
import { localParts, countdown, formatTime, currentAndNext, toEpoch } from '../lib/time.js';

const two = (n) => String(n).padStart(2, '0');
const dayName = (d) => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(`${d}T12:00:00Z`).getUTCDay()];
const dmy = (d) => d.split('-').reverse().join('/');
export const photoUrl = (it) => new URL(`../img/${it.photo || 'activities/bonfire.webp'}`, import.meta.url).href;
// A countdown that moves every second: "1 h 04 min 09 s".
export const timeLeft = (ms) => { const t = Math.max(0, Math.floor(ms / 1000)), hh = Math.floor(t / 3600), mm = Math.floor(t / 60) % 60, ss = two(t % 60); return hh ? `${hh} h ${two(mm)} min ${ss} s` : `${mm} min ${ss} s`; };

// Before camp: the countdown. During camp: a picture of what is happening now. After: goodbye.
export function makeHero({ timed, now, onPassport }) {
  const el = h('section', { class: 'nowhero' });
  const days = [...new Set(timed.map((i) => i.day))];
  let key = '', live = {};
  const paint = () => {
    const t = now();
    const { current: cur, next, before, after } = currentAndNext(timed, t);
    const it = cur || next;
    const k = before ? 'before' : after ? 'after' : `${cur ? 'cur' : 'next'}:${it.id}`;
    const fresh = k !== key;
    key = k;
    if (before) {
      const ms = timed[0].startMs - t, d = Math.floor(ms / 86400000), hh = Math.floor(ms / 3600000) % 24, mm = Math.floor(ms / 60000) % 60, ss = Math.floor(ms / 1000) % 60;
      // Once the clock is on screen only the figures change, so nothing flickers each second.
      if (!fresh) { [d, hh, mm, ss].forEach((n, i) => { live.digits[i].textContent = two(n); }); return; }
      const unit = (n, l) => h('div', {}, h('b', { text: two(n) }), h('small', { text: l }));
      el.className = 'nowhero';
      el.replaceChildren(h('div', { class: 'eyebrow', text: 'Ambassador Camp 2026' }), h('h1', {}, 'Higher ', h('em', { text: 'Ground' })),
        h('div', { class: 'clock', role: 'timer', 'aria-label': `Camp starts in ${countdown(ms)}` }, unit(d, d === 1 ? 'day' : 'days'), unit(hh, 'hours'), unit(mm, 'minutes'), unit(ss, 'seconds')),
        h('p', { class: 'sub', text: `We leave ${dayName(days[0])} ${dmy(days[0])} at ${formatTime(timed[0].startMs)}.` }));
      live = { digits: [...el.querySelectorAll('.clock b')] };
      return;
    }
    if (after) {
      if (!fresh) return;
      el.className = 'nowhero';
      el.replaceChildren(h('div', { class: 'eyebrow', text: 'Higher Ground 2026' }), h('h1', {}, 'Until ', h('em', { text: 'next time' })), h('p', { class: 'sub', text: 'Thank you for coming. Your camp passport is under You.' }), button('Open my camp passport', { kind: 'sun', onClick: onPassport }));
      return;
    }
    if (fresh) {
      const head = h('div', { class: cur ? 'eyebrow live' : 'eyebrow' }), left = h('b'), leftLabel = h('small'), fill = h('i');
      const then = cur && next ? h('p', { class: 'then' }, h('span', { text: `Then ${formatTime(next.startMs)}` }), ` ${next.title}`) : null;
      el.className = 'nowhero nowlive';
      el.replaceChildren(h('article', { class: 'nowcard' },
        h('div', { class: 'nowphoto' }, h('img', { src: photoUrl(it), alt: '' }), h('div', { class: 'nowtext' }, head, h('h1', { class: it.title.length > 24 ? 'long' : '', text: it.title }))),
        h('div', { class: 'nowfoot' }, h('p', { class: 'left' }, left, leftLabel), cur ? h('div', { class: 'bar' }, fill) : null, then)));
      live = { head, left, leftLabel, fill };
    }
    live.head.textContent = cur ? 'Happening now' : 'Up next';
    live.left.textContent = timeLeft((cur ? cur.endMs : next.startMs) - t);
    live.leftLabel.textContent = cur ? `to go, until ${formatTime(cur.endMs)}` : `until it starts, ${dayName(next.day)} ${formatTime(next.startMs)}`;
    if (cur) live.fill.style.width = `${((t - cur.startMs) / (cur.endMs - cur.startMs)) * 100}%`;
  };
  paint();
  return { el, paint };
}

// Drag through the day. It sits on the current time until you drag it, and "Back to now" returns it.
export function makeDial({ timed, now, showSky, restSky, onProgramme }) {
  const days = [...new Set(timed.map((i) => i.day))];
  const clockHour = () => { const [hh, mm] = localParts(now()).time.split(':').map(Number); return hh + mm / 60; };
  const today = () => localParts(now()).date;
  let follow = true, chosen = null, day = days[0], release = 0;

  const img = h('img', { alt: '' });
  const clock = h('b'), title = h('strong'), when = h('small');
  const range = h('input', { type: 'range', min: '0', max: '23.99', step: 'any', class: 'scrub', 'aria-label': 'Drag through the day' });
  const nowBtn = h('button', { class: 'nowbtn', type: 'button', onClick: () => { haptic(6); sound('tick'); backToNow(); } });
  const seg = h('div', { class: 'tabs', role: 'tablist', style: `--n:${days.length}` }, ...days.map((d) => h('button', { type: 'button', role: 'tab', dataset: { id: d }, text: dayName(d), onClick: () => { haptic(5); sound('tick'); chosen = day = d; paint(); } })));

  const paint = () => {
    const hr = Number(range.value), mins = Math.min(1439, Math.round(hr * 60));
    const t = toEpoch(day, '00:00') + mins * 60000;
    const cur = timed.filter((i) => i.startMs <= t && t < i.endMs).pop();
    const nxt = cur ? null : timed.find((i) => i.startMs > t);
    const it = cur || nxt || timed[timed.length - 1];
    const src = photoUrl(it);
    if (img.src !== src) img.src = src;
    clock.textContent = `${two(Math.floor(mins / 60))}:${two(mins % 60)}`;
    title.textContent = it.title;
    when.textContent = cur ? `${formatTime(cur.startMs)} to ${formatTime(cur.endMs)}`
      : nxt ? `Nothing on. Next at ${formatTime(nxt.startMs)}${nxt.day === day ? '' : ` on ${dayName(nxt.day)}`}` : 'Camp has ended';
    range.style.setProperty('--p', `${(hr / 24) * 100}%`);
    range.setAttribute('aria-valuetext', `${dayName(day)} ${clock.textContent}, ${it.title}`);
    nowBtn.textContent = follow ? 'Now' : 'Back to now';
    nowBtn.classList.toggle('on', follow);
    seg.style.setProperty('--i', days.indexOf(day));
    seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.id === day)));
  };
  // While following, keep up with the clock. Before camp this shows the first day at the time it is now.
  const tick = () => {
    if (!follow) return;
    day = chosen || (days.includes(today()) ? today() : days[0]);
    range.value = String(clockHour());
    paint();
  };
  const settle = () => { clearTimeout(release); document.body.classList.remove('scrubbing'); restSky(); };
  const backToNow = () => { follow = true; chosen = null; settle(); tick(); };
  range.addEventListener('input', () => { follow = false; document.body.classList.add('scrubbing'); clearTimeout(release); paint(); showSky(Number(range.value)); });
  range.addEventListener('change', () => { haptic(6); clearTimeout(release); release = setTimeout(settle, 4000); });
  // Coming back to the app later should show the time it is then.
  const onShow = () => { if (document.visibilityState === 'visible') backToNow(); };
  document.addEventListener('visibilitychange', onShow);

  const el = h('section', { class: 'card dial' },
    h('div', { class: 'dialhead' }, h('div', { class: 'eyebrow', text: 'Drag through the day' }), nowBtn),
    seg,
    h('div', { class: 'peek' }, img, h('div', { class: 'peektext' }, clock, h('span', {}, title, when))),
    range,
    h('div', { class: 'scale', 'aria-hidden': 'true' }, ...['00:00', '06:00', '12:00', '18:00', '24:00'].map((s) => h('span', { text: s }))),
    button('See the whole programme', { kind: 'ghost', block: true, onClick: onProgramme }));
  tick();
  // Fetch every picture once, so dragging never shows an empty frame.
  new Set(timed.map(photoUrl)).forEach((src) => { new Image().src = src; });
  return { el, tick, destroy() { document.removeEventListener('visibilitychange', onShow); settle(); } };
}
