// Camp information pages. Each page is mount(root, ctx) -> { destroy }.
// ctx: { content(name), now(), store, back(), go(pageId) }. Items marked todo show "To be confirmed".
import { h, screen, card, chip, tabs, emptyState, button } from '../ui/components.js';
import { withTimes, currentAndNext, countdown, localParts, formatTime, toEpoch } from '../lib/time.js';

const TBC = () => h('span', { class: 'chip', text: 'To be confirmed' });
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
            h('p', { text: current ? `Until ${formatTime(current.endMs)}` : `At ${formatTime(next.startMs)}, in ${countdown(next.startMs - now)}` }),
            (current || next).todo ? TBC() : null], { hero: true }),
      current && next ? card([h('div', { class: 'eyebrow', text: 'Then' }), h('h3', { text: next.title }), h('p', { class: 'muted', text: `${formatTime(next.startMs)}, in ${countdown(next.startMs - now)}` })]) : null].filter(Boolean));
  };
  paint();
  const t = setInterval(paint, 30000);
  const p = page(root, ctx, "What's next", body);
  return { destroy() { clearInterval(t); p.destroy(); } };
}

export async function schedule(root, ctx) {
  const timed = await scheduleModel(ctx);
  const days = [...new Set(timed.map((i) => i.day))];
  const today = localParts(ctx.now()).date;
  let sel = days.includes(today) ? today : days[0];
  const list = h('div'), label = h('p', { class: 'muted' });
  const paint = () => { label.textContent = dayLabel(sel); list.replaceChildren(...timed.filter((i) => i.day === sel).map((i) =>
    card([h('div', { class: 'eyebrow', text: `${formatTime(i.startMs)} to ${formatTime(i.endMs)}` }), h('h3', { text: i.title }), i.todo ? TBC() : null]))); };
  const bar = tabs(days.map((d) => ({ id: d, label: dayLabel(d).split(' ')[0] })), sel, (d) => { sel = d; paint(); });
  paint();
  return page(root, ctx, 'Schedule', bar, label, list);
}

export async function meals(root, ctx) {
  const info = await ctx.content('info');
  return page(root, ctx, 'Meals', ...info.meals.map((m) => card([h('div', { class: 'eyebrow', text: `${dayLabel(m.day)}, ${m.start}` }), h('h3', { text: m.title }), h('p', { text: m.menu }), m.todo ? TBC() : null])),
    info.provided ? h('p', { class: 'muted', text: info.provided }) : null);
}

export async function packing(root, ctx) {
  const info = await ctx.content('info');
  const done = new Set(await ctx.store.get('packed', []));
  const body = h('div');
  const paint = () => body.replaceChildren(...info.packing.map((g) => card([h('h3', { text: g.group }),
    ...g.items.map((it) => h('label', { class: 'row' }, h('input', { type: 'checkbox', checked: done.has(it.id) ? '' : null, onChange: async (e) => { e.target.checked ? done.add(it.id) : done.delete(it.id); await ctx.store.set('packed', [...done]); } }), ` ${it.text}${it.must ? ' (must)' : ''}`))])));
  paint();
  return page(root, ctx, 'Packing list', body);
}

export async function rules(root, ctx) {
  const info = await ctx.content('info');
  return page(root, ctx, 'Camp rules', ...info.rules.map((r) => card([h('p', { text: r.text }), r.todo ? TBC() : null])));
}

export async function gettingThere(root, ctx) {
  const t = (await ctx.content('info')).travel;
  const camp = await ctx.content('camp');
  const c = camp.location || {};
  return page(root, ctx, 'Getting there', card([h('ol', {}, ...t.steps.map((s) => h('li', { text: s })))]),
    card([h('h3', { text: 'Meeting point' }), h('p', { text: t.meetingPoint.text }), t.meetingPoint.todo ? TBC() : null]),
    ...(t.contacts || []).map((x) => card([h('h3', { text: x.label }), x.phone ? h('a', { href: `tel:${x.phone}`, text: x.phone }) : TBC()])),
    c.lat ? card([h('p', { text: `Kuzipa Campsite: ${c.lat}, ${c.lng}` })]) : null);
}

export async function emergency(root, ctx) {
  const e = (await ctx.content('info')).emergency;
  return page(root, ctx, 'Emergency', card([h('h3', { text: 'Call' }), ...e.numbers.map((n) => h('p', {}, `${n.label}: `, n.phone ? h('a', { href: `tel:${n.phone}`, text: n.phone }) : TBC()))], { hero: true }),
    card([h('h3', { text: 'What to say' }), h('ul', {}, ...e.say.map((s) => h('li', { text: s })))]),
    card([h('h3', { text: 'Where we are' }), h('p', { text: e.location })]),
    e.todo ? h('p', { class: 'muted', text: e.note }) : null);
}

export async function announcements(root, ctx) {
  const base = (await ctx.content('announcements')).items;
  const extra = (await ctx.store.get('newsExtra', [])) || [];
  const a = [...extra, ...base].sort((x, y) => String(y.t).localeCompare(String(x.t)));
  return page(root, ctx, 'Announcements', a.length ? a.map((x) => card([h('h3', { text: x.title }), h('p', { text: x.body }), x.t ? h("p", { class: "muted", text: x.t.slice(0, 16).replace("T", " ") }) : null])) : emptyState('Nothing yet', 'Leaders post updates here.'));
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

export const PAGES = { 'whats-next': whatsNext, schedule, meals, packing, rules, 'getting-there': gettingThere, emergency, announcements, places };
