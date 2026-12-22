// Camp information pages. Each page is mount(root, ctx) -> { destroy }.
// ctx: { content(name), now(), store, back(), go(pageId) }.
import { h, screen, card, chip, tabs, emptyState, button, progress, celebrate } from '../ui/components.js';
import { haptic, sound, swipe } from '../ui/motion.js';
import { icon } from '../ui/icons.js';
import { withTimes, currentAndNext, countdown, localParts, formatTime, toEpoch } from '../lib/time.js';

const DAYS = { '2026-12-25': 'Friday 25/12/2026', '2026-12-26': 'Saturday 26/12/2026 (Sabbath)', '2026-12-27': 'Sunday 27/12/2026' };
const dayLabel = (d) => DAYS[d] || d;

function page(root, ctx, title, ...kids) {
  root.replaceChildren(screen(title, { back: ctx.back }, ...kids));
  return { destroy() { root.replaceChildren(); } };
}

export async function scheduleModel(ctx) {
  const sched = await ctx.content('schedule');
  return withTimes(sched.items);
}

export async function whatsNext(root, ctx) {
  const timed = await scheduleModel(ctx);
  const body = h('div');
  const paint = () => {
    const now = ctx.now();
    const { current, next, before, after } = currentAndNext(timed, now);
    body.replaceChildren(...[
      before ? card([h('h2', { text: 'Camp starts soon' }), h('p', { text: `First item: ${timed[0].title} in ${countdown(timed[0].startMs - now)}.` })], { hero: true })
        : after ? card([h('h2', { text: 'Camp is over' }), h('p', { text: 'Thank you for coming. Keep the memories.' })], { hero: true })
        : card([h('div', { class: 'eyebrow', text: current ? 'Happening now' : 'Up next' }), h('h2', { text: (current || next).title }),
            h('p', { text: current ? `Until ${formatTime(current.endMs)}` : `At ${formatTime(next.startMs)}, in ${countdown(next.startMs - now)}` })], { hero: true }),
      current && next ? card([h('div', { class: 'eyebrow', text: 'Then' }), h('h3', { text: next.title }), h('p', { class: 'muted', text: `${formatTime(next.startMs)}, in ${countdown(next.startMs - now)}` })]) : null].filter(Boolean));
  };
  paint();
  const t = setInterval(paint, 30000);
  const p = page(root, ctx, "What's next", body);
  return { destroy() { clearInterval(t); p.destroy(); } };
}

const KIND_ICON = { travel: 'car', worship: 'flame', meal: 'meals', night: 'moon', free: 'sun', activity: 'camp' };
const ico = (name, cls = 'ib') => h('span', { class: cls, html: icon(name) });
const mealIcon = (t) => (/breakfast/i.test(t) ? 'sun' : /lunch/i.test(t) ? 'meals' : 'moon');
// The colour of the sky at that hour, used to tint each moment of the day.
const tint = (ms) => { const hr = Number(localParts(ms).time.slice(0, 2)); return hr < 8 ? '#F5A27A' : hr < 12 ? '#8DC3E8' : hr < 16 ? '#F6D98B' : hr < 19 ? '#FF9A5C' : '#B7A2FF'; };

export async function schedule(root, ctx) {
  const timed = await scheduleModel(ctx);
  const days = [...new Set(timed.map((i) => i.day))];
  const today = localParts(ctx.now()).date;
  let sel = days.includes(today) ? today : days[0];
  const list = h('ol', { class: 'tl' }), label = h('p', { class: 'daylabel' });
  const paint = (dir = 0) => {
    const now = ctx.now();
    label.textContent = dayLabel(sel);
    list.replaceChildren(...timed.filter((i) => i.day === sel).map((i, n) => {
      const st = i.endMs <= now ? 'done' : i.startMs <= now ? 'now' : 'later';
      const dinner = /gala dinner/i.test(i.title);
      const inner = [ico(KIND_ICON[i.kind] || 'camp', 'kind'), h('span', { class: 'tx' }, h('h3', { text: i.title }),
        h('span', { class: 'meta' }, h('span', { text: `Until ${formatTime(i.endMs)}` }), st === 'now' ? h('span', { class: 'chip hot', text: 'Happening now' }) : st === 'done' ? h('span', { class: 'chip', text: 'Done' }) : null, dinner ? h('span', { class: 'chip', text: 'See the theme' }) : null)),
        st === 'now' ? h('span', { class: 'nowbar' }, h('i', { style: `width:${((now - i.startMs) / (i.endMs - i.startMs)) * 100}%` })) : null];
      return h('li', { class: `tli ${st}`, style: `--tint:${tint(i.startMs)};--n:${n}` }, h('time', { text: formatTime(i.startMs) }), h('span', { class: 'node' }),
        dinner ? h('button', { class: 'tb link', type: 'button', onClick: () => ctx.go('dinner') }, inner) : h('div', { class: 'tb' }, inner));
    }));
    list.style.setProperty('--from', `${dir * 40}px`);
    list.classList.remove('slide'); void list.offsetWidth; list.classList.add('slide');
  };
  const pick = (d) => { const dir = Math.sign(days.indexOf(d) - days.indexOf(sel)); sel = d; paint(dir); };
  const bar = tabs(days.map((d) => ({ id: d, label: dayLabel(d).split(' ')[0] })), sel, pick);
  // Swipe sideways to change day.
  let x0 = null, y0 = 0;
  list.addEventListener('pointerdown', (e) => { x0 = e.clientX; y0 = e.clientY; });
  list.addEventListener('pointerup', (e) => {
    if (x0 == null) return; const dx = e.clientX - x0, dy = e.clientY - y0; x0 = null;
    if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const to = days[days.indexOf(sel) + (dx < 0 ? 1 : -1)]; if (!to) return;
    haptic(8); sound('tick'); bar.querySelector(`button:nth-child(${days.indexOf(to) + 1})`).click();
  });
  paint();
  const p = page(root, ctx, 'Schedule', bar, label, list, h('p', { class: 'muted fine', text: 'Swipe sideways to change day.' }));
  requestAnimationFrame(() => list.querySelector('.now')?.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  return p;
}

export async function dinner(root, ctx) {
  const d = await ctx.content('dinner');
  const shot = (n, alt, { cls = '', cap, eager } = {}) => h('figure', { class: `shot ${cls}`.trim() },
    h('img', { src: new URL(`../img/dinner/${n}.webp`, import.meta.url).href, alt, loading: eager ? 'eager' : 'lazy', decoding: 'async' }),
    cap ? h('figcaption', { text: cap }) : null);
  const section = (t, sub) => h('div', { class: 'dhead' }, h('h2', { text: t }), h('p', { class: 'muted', text: sub }));
  const day = dayLabel(d.day).replace(' (Sabbath)', '');
  return page(root, ctx, d.title,
    h('figure', { class: 'shot dhero' },
      h('img', { src: new URL('../img/dinner/hero.webp', import.meta.url).href, alt: 'A long table set with candles under string lights', loading: 'eager' }),
      h('figcaption', {}, h('small', { text: `${day}, from ${d.start}` }), h('b', { text: d.line }))),
    section('What to wear', d.wear),
    h('div', { class: 'grid2 shots tall' },
      shot('look-her', 'A blue denim jacket over a plain white top', { cap: 'Denim and white', eager: true }),
      shot('look-him', 'A denim shirt open over a white T-shirt', { cap: 'Denim shirt', eager: true }),
      shot('look-jacket', 'A denim jacket worn on an evening walk', { cap: 'The jacket' }),
      shot('look-sneakers', 'Turned-up jeans with white sneakers', { cap: 'Sneakers' })),
    card([h('div', { class: 'eyebrow', text: 'Pack before Friday' }),
      h('ul', { class: 'ticks' }, ...d.checklist.map((t) => h('li', { text: t }))),
      h('div', { class: 'swatches', 'aria-label': 'Theme colours' }, ...d.palette.map((c) => h('i', { style: `background:${c}` })))], { hero: true }),
    section('The table', d.table),
    shot('table', 'A table with a pale cloth and flowers, set outdoors', { cls: 'wide' }),
    h('div', { class: 'grid2 shots' },
      shot('table-jars', 'Green leaves in small glass jars'),
      shot('table-bottles', 'Eucalyptus sprigs in reused glass bottles')),
    section('The mood', d.mood),
    shot('music', 'Friends singing around a guitar outdoors', { cls: 'wide' }),
    h('div', { class: 'grid2 shots' },
      shot('guitar', 'An acoustic guitar beside a picnic basket'),
      shot('lights', 'Warm string lights against the night')),
    section('How the night runs', `It starts at ${d.start} and ends around the fire.`),
    h('ol', { class: 'flow' }, ...d.flow.map((f) => h('li', {}, h('h3', { text: f.title }), h('p', { class: 'muted', text: f.text })))),
    shot('fire-circle', 'People sitting around a campfire among the trees', { cls: 'wide' }),
    shot('fire', 'A tall bonfire with a crowd around it under a night sky', { cls: 'wide', cap: 'Bonfire' }),
    h('p', { class: 'muted small', text: 'Pictures are for ideas only. Wear what you have that fits the theme.' }));
}

export async function meals(root, ctx) {
  const info = await ctx.content('info');
  const byDay = new Map();
  for (const m of info.meals) byDay.set(m.day, [...(byDay.get(m.day) || []), m]);
  return page(root, ctx, 'Meals', ...[...byDay].flatMap(([d, ms]) => [h('div', { class: 'grouphead', text: dayLabel(d) }), ...ms.map((m) => card([h('div', { class: 'row' }, ico(mealIcon(m.title), 'ib big'), h('div', {}, h('div', { class: 'eyebrow', text: m.start }), h('h3', { text: m.title, style: 'margin:0' }))), m.menu ? h('p', { text: m.menu, style: 'margin:10px 0 0' }) : null]))]),
    info.provided ? card([h('p', { text: info.provided })]) : null);
}

export async function packing(root, ctx) {
  const info = await ctx.content('info');
  const done = new Set(await ctx.store.get('packed', []));
  const total = info.packing.reduce((n, g) => n + g.items.length, 0);
  const meter = h('div', { class: 'packmeter' }), body = h('div');
  const paintMeter = () => meter.replaceChildren(...[h('b', { text: `${done.size} of ${total} packed` }), progress((done.size / total) * 100), done.size === total ? h('p', { class: 'okline', text: 'All packed. Well done!' }) : null].filter(Boolean));
  const paint = () => body.replaceChildren(...info.packing.map((g) => card([h('h3', { text: g.group }),
    ...g.items.map((it) => h('label', { class: 'pk' }, h('input', { type: 'checkbox', checked: done.has(it.id) ? '' : null, onChange: async (e) => { e.target.checked ? done.add(it.id) : done.delete(it.id); await ctx.store.set('packed', [...done]); paintMeter(); if (done.size === total) celebrate(); } }), h('span', { class: 'box', html: icon('check') }), h('span', { class: 'what' }, it.text, it.must ? null : h('small', { text: 'Optional' }))))])));
  paintMeter(); paint();
  return page(root, ctx, 'Packing list', card([meter], { hero: true }), body);
}

export async function rules(root, ctx) {
  const info = await ctx.content('info');
  return page(root, ctx, 'Camp rules', ...info.rules.map((r, i) => card([h('div', { class: 'row nowrap' }, h('span', { class: 'numdot', text: String(i + 1) }), h('div', {}, h('p', { text: r.text, style: 'margin:0;font-weight:700' })))])));
}

export async function gettingThere(root, ctx) {
  const t = (await ctx.content('info')).travel;
  const camp = await ctx.content('camp');
  const c = camp.location || {};
  return page(root, ctx, 'Getting there',
    card([h('div', { class: 'row nowrap' }, ico('pin', 'ib big'), h('div', {}, h('div', { class: 'eyebrow', text: 'Meeting point' }), h('h3', { text: t.meetingPoint.text, style: 'margin:0' })))], { hero: true }),
    h('div', { class: 'tl route' }, ...t.steps.map((st, i) => h('div', { class: 'tli later' }, h('div', { class: 'tt', text: String(i + 1) }), h('span', { class: 'dot' }), h('div', { class: 'tb' }, h('p', { text: st, style: 'margin:0;font-weight:600' }))))),
    ...(t.contacts || []).filter((x) => x.phone).map((x) => card([h('div', { class: 'row' }, ico('alert', 'ib'), h('div', {}, h('h3', { text: x.label, style: 'margin:0' }), h('a', { class: 'callbtn', href: `tel:${x.phone}`, text: x.phone })))])),
    c.lat ? card([h('div', { class: 'eyebrow', text: 'Kuzipa Campsite' }), h('p', { text: `${c.lat}, ${c.lng}`, style: 'margin:0;font-family:monospace;font-weight:700' }), h('p', { class: 'muted', text: 'About 45 km east of Lusaka, by the Chongwe River. Save these coordinates in your maps app before you leave signal.' })]) : null);
}

export async function emergency(root, ctx) {
  const e = (await ctx.content('info')).emergency;
  return page(root, ctx, 'Emergency',
    h('div', { class: 'sosbox' }, h('p', { class: 'sostext', text: 'Stay calm. Find a leader first if one is near.' })),
    ...e.numbers.map((n) => (n.phone ? h('a', { class: 'sosbtn', href: `tel:${n.phone}` }, ico('alert', 'ib'), h('span', {}, h('small', { text: 'Call' }), n.label), h('b', { text: n.phone })) : h('div', { class: 'sosbtn off' }, ico('alert', 'ib'), h('span', {}, h('small', { text: 'No number yet' }), n.label)))),
    card([h('h3', { text: 'What to say' }), h('ol', {}, ...e.say.map((s) => h('li', { text: s })))]),
    card([h('h3', { text: 'Where we are' }), h('p', { text: e.location })]),
    e.todo ? h('p', { class: 'muted', text: e.note }) : null);
}

// News times as 25/12/2026 08:05, in camp time.
const stamp = (t) => { const ms = Date.parse(t); if (Number.isNaN(ms)) return ''; const { date, time } = localParts(ms); return `${date.split('-').reverse().join('/')} ${time}`; };

export async function announcements(root, ctx) {
  const base = (await ctx.content('announcements')).items;
  const extra = (await ctx.store.get('newsExtra', [])) || [];
  const a = [...extra, ...base].sort((x, y) => String(y.t).localeCompare(String(x.t)));
  const paper = ['#FFF3A8', '#FFD0DC', '#C9ECFF', '#D4F5D0'];
  return page(root, ctx, 'News', a.length ? h('div', { class: 'board' }, ...a.map((x, i) => h('article', { class: 'note', style: `--paper:${paper[i % 4]};--tilt:${(i % 2 ? 1 : -1) * (1 + (i % 3) * .6)}deg` }, h('span', { class: 'tack' }), h('h3', { text: x.title }), h('p', { text: x.body }), x.t ? h('small', { text: stamp(x.t) }) : null))) : emptyState('Nothing yet', 'Leaders post updates here. You can also scan a news code.'),
    button('Scan a news code', { kind: 'ghost', block: true, onClick: () => ctx.go('scan') }));
}

// Map page: the illustrated Kuzipa map (day and night) with tappable places. Tapping a place on the map or in the list shows its card.
export async function places(root, ctx) {
  const pl = (await ctx.content('places')).places;
  const timed = await scheduleModel(ctx);
  const hour = Number(localParts(ctx.now()).time.slice(0, 2));
  let day = hour >= 6 && hour < 18;
  const src = new URL('./map/kuzipa-map.html', import.meta.url).href;
  const frame = h('iframe', { class: 'mapframe', title: 'Illustrated map of Kuzipa Camp. Swipe sideways to look around, tap a place for details.', loading: 'eager', src: `${src}?embed=1&day=${day ? 1 : 0}` });
  const detail = h('div');
  const send = (m) => frame.contentWindow?.postMessage(m, '*');
  const show = (p, fromMap) => {
    const now = ctx.now();
    const here = timed.filter((i) => i.place === p.id);
    const cur = here.find((i) => i.startMs <= now && now < i.endMs), nxt = here.find((i) => i.startMs > now);
    const line = cur ? `Happening here now: ${cur.title}` : nxt ? `Next here: ${nxt.title}, ${formatTime(nxt.startMs)} on ${dayLabel(nxt.day).split(' ')[0]}` : null;
    detail.replaceChildren(card([h('h3', { text: p.name }), h('p', { text: p.blurb }), line ? h('p', { class: 'eyebrow', text: line }) : null], { hero: true }));
    detail.firstChild.classList.add('placecard');
    if (!fromMap) send({ type: 'kuzipa-select', id: p.id });
  };
  const onMsg = (e) => { if (e.data?.type === 'kuzipa-place') { const p = pl.find((x) => x.id === e.data.id); if (p) show(p, true); } };
  addEventListener('message', onMsg);
  const toggle = button(day ? 'Show night' : 'Show day', { kind: 'ghost', onClick: () => { day = !day; send({ type: 'kuzipa-day', day }); toggle.textContent = day ? 'Show night' : 'Show day'; } });
  const list = h('div', { class: 'stack' }, ...pl.map((p) => card([h('h3', { text: p.name }), h('p', { class: 'muted', text: p.blurb })], { onClick: () => { show(p); scrollTo({ top: 0, behavior: 'smooth' }); }, label: p.name })));
  const p = page(root, ctx, 'Camp map', frame, h('div', { class: 'mapbar' }, toggle), detail, h('p', { class: 'muted', text: 'Drawn from satellite images, so positions can be a few metres out. The obstacle course is hidden by trees, so it is only approximate.' }), list);
  return { destroy() { removeEventListener('message', onMsg); p.destroy(); } };
}

export const PAGES = { 'whats-next': whatsNext, schedule, dinner, meals, packing, rules, 'getting-there': gettingThere, emergency, announcements, places };
