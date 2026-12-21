// The shell: starts the app, wires storage, log and sync together, routes between screens.
// Everything else is a page or a game that only talks to ctx.
import { h, screen, card, button, chip, setTheme, sheet, toast, emptyState, celebrate } from '../ui/components.js';
import { icon } from '../ui/icons.js';
import { createScene } from '../ui/scene.js';
import { transition, haptic, sound, setSound } from '../ui/motion.js';
import { gameArt, crest } from '../ui/art.js';
import { createStore, pickAdapter } from '../lib/storage.js';
import { createLog } from '../lib/eventlog.js';
import { createOutbox } from '../lib/outbox.js';
import { createSync, offlineTransport } from '../lib/sync.js';
import { supabaseTransport } from '../lib/supabase-transport.js';
import { createRng, hashString } from '../lib/rng.js';
import { deviceId, newId } from '../lib/ids.js';
import { inWindow, clockSuspect, localParts, countdown, formatTime, currentAndNext, toEpoch } from '../lib/time.js';
import { PAGES, scheduleModel } from '../features/camp-pages.js';
import { LIFE_PAGES } from '../features/camp-life.js';
import { board } from '../features/camp-life-logic.js';
import { OFFLINE_PAGES } from '../features/offline-pages.js';
import { GAME_IDS, loadGame } from '../games/index.js';
import { SUPABASE_URL, SUPABASE_ANON_KEY, ONLINE_ENABLED } from '../config.js';

const root = document.getElementById('app');
const navEl = document.getElementById('nav');
const store = createStore(pickAdapter());
const content = (() => { const c = new Map(); return (n) => { if (!c.has(n)) c.set(n, fetch(new URL(`../content/${n}.json`, import.meta.url)).then((r) => r.json())); return c.get(n); }; })();

const dev = await deviceId(store);
const log = createLog(store, { dev });
await log.load();
const outbox = createOutbox(store);
const transport = ONLINE_ENABLED ? supabaseTransport({ url: SUPABASE_URL, key: SUPABASE_ANON_KEY }) : offlineTransport;
const sync = createSync({ log, outbox, store, transport });
const camp = await content('camp');
const settings = await store.get('settings', { theme: 'auto', maxLevel: 'wild' });
if (settings.sound === undefined) settings.sound = true;
setSound(settings.sound);
let me = await store.get('me', null);
let current = null;

// ---- The sky behind every screen follows the camp clock ----
const scene = createScene();
document.getElementById('sky').append(scene.el);
const hourNow = () => { const [hh, mm] = localParts(Date.now()).time.split(':').map(Number); return hh + mm / 60; };
const skyHour = () => (settings.theme === 'dark' ? 22 : hourNow());
const applyTheme = () => { setTheme(settings.theme === 'sun' ? 'sun' : 'dark'); scene.setHour(skyHour()); };
applyTheme(); setInterval(() => { if (!document.body.classList.contains('scrubbing')) applyTheme(); }, 60000);

const ctx = {
  content, store, now: Date.now, camp,
  back: () => { location.hash = backTo; },
  go: (id) => { location.hash = `#/${id}`; },
  getMe: async () => me, setMe: async (m) => { me = m; await store.set('me', m); },
  record: (p) => sync.record(p), events: () => log.active(), dev,
  mergeEvents: async (evs) => (await log.merge(evs)).length,
  addNews: async (item) => { const cur = await store.get('newsExtra', []); if (!cur.some((n) => n.id === item.id)) await store.set('newsExtra', [item, ...cur]); },
  leaderOk: false,
};
const saveSettings = () => store.set('settings', settings);

// ---- Tab bar ----
const TABS = [['home', 'Today', 'today'], ['games', 'Games', 'games'], ['map', 'Map', 'map'], ['team', 'Team', 'team'], ['more', 'Camp', 'camp']];
const TAB_OF = { home: 'home', schedule: 'home', announcements: 'home', dinner: 'home', games: 'games', map: 'map', places: 'map', team: 'team', join: 'team', points: 'team', hunt: 'team', people: 'team', awards: 'team', wrapped: 'team', 'fire-words': 'team', letter: 'team', scan: 'team', share: 'team' };
let backTo = '#/home';
function renderNav(id) {
  const tab = TAB_OF[id] || 'more';
  if (!navEl.firstChild) navEl.append(h('span', { class: 'navpill', 'aria-hidden': 'true' }), ...TABS.map(([t, label, ic]) => h('a', { href: `#/${t}`, dataset: { tab: t }, onClick: () => { haptic(6); sound('tick'); } }, h('span', { html: icon(ic) }), h('small', { text: label }))));
  navEl.style.setProperty('--i', TABS.findIndex(([t]) => t === tab));
  navEl.querySelectorAll('a').forEach((a) => { if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
}

async function offlineStatus() {
  try {
    const base = new URL('../../', import.meta.url);
    const { files } = await (await fetch(new URL('precache.json', base), { cache: 'no-store' })).json();
    let have = 0;
    for (const f of files) if (await caches.match(new URL(f, base).href, { ignoreSearch: true })) have++;
    return { ok: have === files.length, have, total: files.length };
  } catch { return { ok: false, have: 0, total: 0 }; }
}
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;

// ---- Shared bits ----
const teamOf = (id) => camp.teams.find((t) => t.id === id);
const hue = (str) => { let n = 0; for (const c of String(str)) n = (n * 31 + c.charCodeAt(0)) % 360; return n; };
const avatar = (name) => h('span', { class: 'avatar', style: `--h:${hue(name)}`, text: (String(name).trim()[0] || '?').toUpperCase() });
const tile = (ic, label, sub, onClick, cls = '') => h('button', { class: `tile ${cls}`, type: 'button', onClick: () => { haptic(6); sound('tick'); onClick(); } }, h('span', { class: 'ic', html: icon(ic) }), h('span', { class: 'tx' }, h('b', { text: label }), sub ? h('small', { text: sub }) : null), h('span', { class: 'go', html: icon('next') }));
const dayName = (d) => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(`${d}T12:00:00Z`).getUTCDay()];
const dmy = (d) => d.split('-').reverse().join('/');

// ---- Today ----
async function home(el) {
  const timed = await scheduleModel(ctx);
  const [info, dinner, news] = await Promise.all([content('info'), content('dinner'), content('announcements')]);
  const days = [...new Set(timed.map((i) => i.day))];

  const hero = h('section', { class: 'nowhero' });
  const paintHero = () => {
    const now = Date.now();
    const { current: cur, next, before, after } = currentAndNext(timed, now);
    if (before) {
      const ms = timed[0].startMs - now, d = Math.floor(ms / 86400000), hh = Math.floor(ms / 3600000) % 24, mm = Math.floor(ms / 60000) % 60;
      const unit = (n, l) => h('div', {}, h('b', { text: String(n).padStart(2, '0') }), h('small', { text: l }));
      hero.replaceChildren(h('div', { class: 'eyebrow', text: 'Ambassador Camp 2026' }), h('h1', {}, 'Higher ', h('em', { text: 'Ground' })),
        h('div', { class: 'clock', role: 'timer', 'aria-label': `Camp starts in ${countdown(ms)}` }, unit(d, d === 1 ? 'day' : 'days'), unit(hh, 'hours'), unit(mm, 'minutes')),
        h('p', { class: 'sub', text: `We leave ${dayName(days[0])} ${dmy(days[0])} at ${formatTime(timed[0].startMs)}.` }));
      return;
    }
    if (after) { hero.replaceChildren(h('div', { class: 'eyebrow', text: 'Higher Ground 2026' }), h('h1', {}, 'Until ', h('em', { text: 'next time' })), h('p', { class: 'sub', text: 'Thank you for coming. Your camp passport is under Team.' }), button('Open my camp passport', { kind: 'sun', onClick: () => ctx.go('wrapped') })); return; }
    const it = cur || next;
    const pct = cur ? ((now - cur.startMs) / (cur.endMs - cur.startMs)) * 100 : 0;
    hero.replaceChildren(h('div', { class: 'eyebrow live', text: cur ? 'Happening now' : `Up next, in ${countdown(next.startMs - now)}` }),
      h('h1', { class: it.title.length > 26 ? 'long' : '', text: it.title }),
      h('p', { class: 'sub', text: cur ? `Until ${formatTime(cur.endMs)}, ${countdown(cur.endMs - now)} to go` : `${dayName(next.day)} at ${formatTime(next.startMs)}` }),
      cur ? h('div', { class: 'bar' }, h('i', { style: `width:${pct}%` })) : null,
      cur && next ? h('p', { class: 'then' }, h('span', { text: `Then ${formatTime(next.startMs)}` }), ` ${next.title}`) : null);
  };
  paintHero();

  // Drag through the day: the sky follows the thumb.
  const today = localParts(Date.now()).date;
  let day = days.includes(today) ? today : days[0];
  const peek = h('div', { class: 'peek', 'aria-live': 'polite' });
  const range = h('input', { type: 'range', min: '5', max: '23', step: '0.25', class: 'scrub', 'aria-label': 'Drag through the day' });
  const paintPeek = (hr, drive) => {
    const t = toEpoch(day, '00:00') + hr * 3600000;
    const items = timed.filter((i) => i.day === day);
    const it = items.filter((i) => i.startMs <= t && t < i.endMs).pop() || items.find((i) => i.startMs > t) || items[items.length - 1];
    const clock = `${String(Math.floor(hr)).padStart(2, '0')}:${String(Math.round((hr % 1) * 60)).padStart(2, '0')}`;
    peek.replaceChildren(h('b', { text: clock }), h('span', {}, h('strong', { text: it.title }), h('small', { text: `${formatTime(it.startMs)} to ${formatTime(it.endMs)}` })));
    range.style.setProperty('--p', `${((hr - 5) / 18) * 100}%`);
    if (drive) scene.setHour(hr);
  };
  let release = 0;
  range.addEventListener('input', () => { document.body.classList.add('scrubbing'); clearTimeout(release); paintPeek(Number(range.value), true); });
  range.addEventListener('change', () => { haptic(6); clearTimeout(release); release = setTimeout(() => { document.body.classList.remove('scrubbing'); scene.setHour(skyHour()); }, 4000); });
  const startHour = () => (day === today ? Math.min(23, Math.max(5, hourNow())) : 19);
  const pickDay = (d) => { day = d; range.value = String(startHour()); paintPeek(Number(range.value), false); seg.style.setProperty('--i', days.indexOf(d)); seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.id === d))); };
  const seg = h('div', { class: 'tabs', role: 'tablist', style: `--n:${days.length}` }, ...days.map((d) => h('button', { type: 'button', role: 'tab', dataset: { id: d }, text: dayName(d), onClick: () => { haptic(5); sound('tick'); pickDay(d); } })));
  pickDay(day);
  const dial = h('section', { class: 'card dial' }, h('div', { class: 'eyebrow', text: 'Drag through the day' }), seg, peek, range, h('div', { class: 'scale', 'aria-hidden': 'true' }, h('span', { text: 'Dawn' }), h('span', { text: 'Noon' }), h('span', { text: 'Night' })), button('See the whole programme', { kind: 'ghost', block: true, onClick: () => ctx.go('schedule') }));

  const dinnerCard = h('button', { class: 'feature', type: 'button', onClick: () => { haptic(6); ctx.go('dinner'); } },
    h('img', { src: new URL('../img/dinner-setting.jpg', import.meta.url).href, alt: '', loading: 'eager' }),
    h('span', { class: 'ftext' }, h('small', { text: `Saturday dinner, ${dinner.start}` }), h('b', { text: dinner.title }), h('span', { text: 'What to wear and how the night runs' })));

  // Get ready: shown until camp starts.
  const ready = h('section', { class: 'card ready' });
  const paintReady = async () => {
    const [off, packed] = await Promise.all([offlineStatus(), store.get('packed', [])]);
    const total = info.packing.reduce((n, g) => n + g.items.length, 0);
    const steps = [
      ['Add to your home screen', standalone() ? 'Done' : 'So it opens like an app', !!standalone(), 'more'],
      ['Saved for no signal', off.ok ? 'Ready for camp' : 'Keep this open with signal for a minute', off.ok, 'more'],
      ['Join your team', me ? `Team ${teamOf(me.teamId).name}` : 'Use your code card', !!me, 'team'],
      ['Pack your bag', `${packed.length} of ${total} packed`, packed.length >= total, 'packing'],
    ];
    const done = steps.filter((s) => s[2]).length;
    ready.replaceChildren(h('div', { class: 'row between' }, h('h3', { text: 'Before you leave' }), h('span', { class: 'count', text: `${done} of ${steps.length}` })),
      h('div', { class: 'bar' }, h('i', { style: `width:${(done / steps.length) * 100}%` })),
      ...steps.map(([l, s, ok, to]) => h('button', { class: `step${ok ? ' ok' : ''}`, type: 'button', onClick: () => ctx.go(to) }, h('span', { class: 'tick', html: icon('check') }), h('span', { class: 'tx' }, h('b', { text: l }), h('small', { text: s })), h('span', { class: 'go', html: icon('next') }))));
  };

  const extra = (await store.get('newsExtra', [])) || [];
  const latest = [...extra, ...news.items].sort((x, y) => String(y.t).localeCompare(String(x.t)))[0];
  const verse = camp.verses[Math.abs(hashString(localParts(Date.now()).date)) % camp.verses.length];
  const isBefore = Date.now() < timed[0].startMs;
  if (isBefore) await paintReady();

  el.replaceChildren(h('main', { class: 'screen today' },
    h('div', { class: 'topbar' }, h('span', { class: 'wordmark', text: camp.church }), h('div', { class: 'row nowrap' },
      h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'News from the leaders', onClick: () => ctx.go('announcements'), html: icon('mail') }),
      h('button', { class: 'iconbtn sos', type: 'button', 'aria-label': 'Emergency', onClick: () => ctx.go('emergency'), html: icon('alert') }))),
    hero, dial, dinnerCard, isBefore ? ready : null,
    latest ? h('button', { class: 'card tap newsline', type: 'button', onClick: () => ctx.go('announcements') }, h('div', { class: 'eyebrow', text: 'From the leaders' }), h('h3', { text: latest.title }), h('p', { class: 'muted', text: latest.body })) : null,
    h('blockquote', { class: 'verse' }, h('p', { text: verse.text }), h('cite', { text: verse.ref }))));
  const iv = setInterval(paintHero, 20000);
  const again = setTimeout(() => { if (isBefore && ready.isConnected) paintReady(); }, 3500);
  return { destroy() { clearInterval(iv); clearTimeout(again); clearTimeout(release); document.body.classList.remove('scrubbing'); scene.setHour(skyHour()); el.replaceChildren(); } };
}

// ---- Map ----
// What each place on the map opens. [label, route, icon, short line]
const PLACE_ACTIONS = {
  'fire-pit': [['Play games', 'games', 'games', 'Truth or Dare and 19 more'], ['Gala dinner and bonfire', 'dinner', 'flame', 'Denim & Flames']],
  'main-shelter': [['Schedule', 'schedule', 'calendar', 'Day by day'], ['News from the leaders', 'announcements', 'mail', 'Announcements']],
  kitchen: [['Meals', 'meals', 'meals', 'What and when']],
  'play-area': [['Team points', 'points', 'trophy', 'Who is ahead'], ['People met', 'people', 'users', 'Swap camper cards']],
  riverside: [['Fire Words', 'fire-words', 'pen', 'Write what you will carry'], ['Letter to 2030 me', 'letter', 'mail', 'Kept on your phone']],
  'car-park': [['Getting there', 'getting-there', 'car', 'Meeting point and travel']],
  tents: [['Join your team', 'join', 'users', 'Use your code card'], ['Packing list', 'packing', 'bag', 'Tick things off']],
  'obstacle-course': [['Stamp hunt', 'hunt', 'stamp', 'Find the stations']],
  'secondary-shelter': [['Awards Night', 'awards', 'trophy', 'Vote for your heroes'], ['Camp passport', 'wrapped', 'gift', 'Your camp in cards']],
  toilets: [['Camp rules', 'rules', 'rules', 'Look after each other'], ['Emergency card', 'emergency', 'alert', 'Who to call']],
};

async function mapPage(el) {
  const timed = await scheduleModel(ctx);
  const places = (await content('places')).places;
  const frame = h('iframe', { class: 'mapfull', title: 'Illustrated map of Kuzipa Camp. Tap a marker to open that place.' });
  let day = (() => { const hr = hourNow(); return settings.theme === 'sun' || (settings.theme !== 'dark' && hr >= 6 && hr < 18); })();
  frame.src = `${new URL('../features/map/kuzipa-map.html', import.meta.url).href}?embed=1&home=1&day=${day ? 1 : 0}`;
  const send = (m) => frame.contentWindow?.postMessage(m, '*');
  const dayBtn = h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Switch between day and night', html: icon(day ? 'moon' : 'sun'), onClick: () => { day = !day; haptic(6); send({ type: 'kuzipa-day', day }); dayBtn.innerHTML = icon(day ? 'moon' : 'sun'); } });
  const hot = () => { const { current: cur, next, before, after } = currentAndNext(timed, Date.now()); const it = cur || next; send({ type: 'kuzipa-hot', ids: it && !before && !after && it.place ? [it.place] : [] }); };
  const openPlace = (id) => {
    const p = places.find((x) => x.id === id); if (!p) return;
    const now = Date.now(), here = timed.filter((i) => i.place === id);
    const cur = here.find((i) => i.startMs <= now && now < i.endMs), nxt = here.find((i) => i.startMs > now);
    const line = cur ? `Happening here now: ${cur.title}` : nxt ? `Next here: ${nxt.title}, ${dayName(nxt.day)} ${formatTime(nxt.startMs)}` : null;
    const acts = (PLACE_ACTIONS[id] || []).filter(([, route]) => !(route === 'join' && me));
    let sh = null;
    haptic(8); sound('soft');
    sh = sheet({ title: p.name, body: h('div', { class: 'stack' }, h('p', { class: 'muted', text: p.blurb }), line ? h('div', { class: 'eyebrow', text: line }) : null,
      ...acts.map(([label, route, ic, sub]) => tile(ic, label, sub, () => { sh.close(); ctx.go(route); }))) });
  };
  const onMsg = (e) => { if (e.source === frame.contentWindow && e.data?.type === 'kuzipa-place') openPlace(e.data.id); };
  addEventListener('message', onMsg);
  frame.addEventListener('load', hot);
  el.replaceChildren(h('main', { class: 'mapscreen' }, frame,
    h('div', { class: 'maphead' }, h('div', {}, h('h1', { text: 'Kuzipa' }), h('small', { text: 'Tap a marker' })), dayBtn),
    h('button', { class: 'chip maplist', type: 'button', onClick: () => ctx.go('places') }, 'List of places')));
  return { destroy() { removeEventListener('message', onMsg); document.querySelector('.backdrop')?.remove(); el.replaceChildren(); } };
}

// ---- Team ----
async function team(el) {
  const rules = await content('rules');
  const t = me ? teamOf(me.teamId) : null;
  const go = (r) => () => ctx.go(r);
  let head;
  if (t) {
    const mine = board(ctx.events(), rules, camp, Date.now(), toEpoch('2026-12-26', '20:00')).rows.find((r) => r.team.id === t.id);
    head = h('section', { class: 'teamhead', style: `--team:${t.colour}` }, h('div', { class: 'crestwrap', html: crest(t, 'float') }),
      h('div', { class: 'eyebrow', text: me.name }), h('h1', { text: `Team ${t.name}` }), h('p', { class: 'motto', text: t.motto }),
      mine && !mine.hidden ? h('button', { class: 'chip', type: 'button', onClick: go('points'), text: `${mine.total} points on this phone` }) : h('button', { class: 'chip', type: 'button', onClick: go('points'), text: 'Points board' }));
  } else {
    head = h('section', { class: 'teamhead' }, h('div', { class: 'crestrow', 'aria-hidden': 'true', html: camp.teams.map((x) => crest(x, 'float')).join('') }),
      h('h1', {}, 'Find your ', h('em', { text: 'team' })), h('p', { class: 'motto', text: 'Five teams, one summit. Your code card is waiting at camp.' }),
      button('Join your team', { kind: 'sun', big: true, block: true, onClick: go('join') }));
  }
  el.replaceChildren(h('main', { class: 'screen team' }, head,
    h('div', { class: 'grouphead', text: 'Compete' }), h('div', { class: 'list' }, tile('trophy', 'Points board', 'Who is ahead', go('points')), tile('stamp', 'Stamp hunt', 'Find the secret words', go('hunt')), tile('gift', 'Awards Night', 'Vote for your heroes', go('awards'))),
    h('div', { class: 'grouphead', text: 'Remember' }), h('div', { class: 'list' }, tile('users', 'People met', 'Swap camper cards', go('people')), tile('pen', 'Fire Words', 'What you will carry home', go('fire-words')), tile('mail', 'Letter to 2030 me', 'Kept on this phone', go('letter')), tile('camp', 'Camp passport', 'Your camp in five cards', go('wrapped'))),
    h('div', { class: 'grouphead', text: 'Share with no signal' }), h('div', { class: 'list' }, tile('qr', 'Scan a code', 'Scores, news and friends', go('scan')), tile('next', 'Send my scores', 'A leader scans your screen', go('share')))));
  return { destroy() { el.replaceChildren(); } };
}

// ---- Games ----
async function players() { return store.get('players', []); }
async function lobby(el) {
  const defs = await Promise.all(GAME_IDS.map(loadGame));
  let list = await players();
  if (me && !list.some((p) => p.id === me.cid)) list = [{ id: me.cid, name: me.name, teamId: me.teamId }, ...list];
  const save = () => store.set('players', list);
  const bar = h('button', { class: 'playbar', type: 'button' });
  const paintBar = () => bar.replaceChildren(h('span', { class: 'faces' }, ...(list.length ? list.slice(0, 5).map((p) => avatar(p.name)) : [h('span', { class: 'avatar empty', html: icon('plus') })])),
    h('span', { class: 'tx' }, h('b', { text: list.length ? `${list.length} playing` : 'Who is playing?' }), h('small', { text: list.length ? 'Tap to add or remove' : 'Add everyone taking a turn' })), h('span', { class: 'go', html: icon('next') }));
  const openRoster = () => {
    const roster = h('div', { class: 'roster' });
    const nameIn = h('input', { class: 'input', placeholder: 'Add a player', 'aria-label': 'Player name', autocomplete: 'off', enterkeyhint: 'done' });
    let pick = me?.teamId || camp.teams[list.length % camp.teams.length].id;
    const teamRow = h('div', { class: 'row teamrow' });
    const paintTeams = () => teamRow.replaceChildren(...camp.teams.map((t) => chip(`${t.symbol} ${t.name}`, { pressed: pick === t.id, onClick: () => { pick = t.id; paintTeams(); } })));
    const paintRoster = () => roster.replaceChildren(h('p', { class: 'muted', text: list.length ? `${list.length} playing. Everyone who will take a turn goes here.` : 'Add the people playing, each with a team.' }),
      ...list.map((p) => h('div', { class: 'person' }, avatar(p.name), h('span', { class: 'tx' }, h('b', { text: p.name }), h('small', { text: `${teamOf(p.teamId).symbol} ${teamOf(p.teamId).name}` })), h('button', { class: 'iconbtn', type: 'button', 'aria-label': `Remove ${p.name}`, html: icon('close'), onClick: () => { list = list.filter((x) => x.id !== p.id); save(); paintRoster(); paintBar(); } }))));
    const add = () => { const n = nameIn.value.trim(); if (!n) return; list.push({ id: newId(), name: n, teamId: pick }); nameIn.value = ''; save(); paintRoster(); paintBar(); };
    nameIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
    paintTeams(); paintRoster();
    sheet({ title: 'Who is playing?', body: h('div', { class: 'stack' }, roster, nameIn, teamRow, button('Add player', { kind: 'sun', block: true, onClick: add })), actions: [{ label: 'Done', kind: 'ghost block' }] });
  };
  bar.addEventListener('click', openRoster);
  paintBar();
  const poster = (d, big) => h('button', { class: `poster${big ? ' big' : ''}`, type: 'button', style: `view-transition-name:g-${d.id}`, onClick: () => { haptic(10); sound('flip'); start(d, list, openRoster); } },
    h('span', { class: 'artbox', html: gameArt(d.id) }), h('span', { class: 'ptext' }, h('b', { text: d.title }), big ? h('span', { text: d.blurb }) : null, h('small', { text: d.minPlayers > 1 ? `${d.minPlayers}+ players` : 'Any number' })));
  const GNAME = { cards: 'Card games', guess: 'Guessing games', deduction: 'Secret roles', fast: 'Fast and silly', brain: 'Brain games', team: 'Team games' };
  const feature = defs.find((d) => d.id === 'truth-or-dare');
  const groups = [...new Set(defs.map((d) => d.group))].flatMap((g) => { const ds = defs.filter((d) => d.group === g && d !== feature); return ds.length ? [h('div', { class: 'grouphead', text: GNAME[g] || g }), h('div', { class: 'posters' }, ...ds.map((d) => poster(d)))] : []; });
  el.replaceChildren(screen('Games', { eyebrow: 'Fire pit' }, bar, poster(feature, true), ...groups));
  return { destroy() { document.querySelector('.backdrop')?.remove(); el.replaceChildren(); } };
}

let pending = null;
function start(def, list, needMore) {
  if (list.length < def.minPlayers) { toast(`${def.title} needs at least ${def.minPlayers} players.`); needMore?.(); return; }
  const go = () => { pending = { def, list }; location.hash = `#/play/${def.id}`; };
  const sab = camp.sabbath;
  const off = sab?.noteOffDuring; // the leaders' game night
  if (sab && sab.mode !== 'off' && inWindow(Date.now(), sab.start, sab.end) && !(off && inWindow(Date.now(), off[0], off[1]))) sheet({ title: 'It is Sabbath time', body: h('p', { text: 'Keep it gentle and kind. Games are fine, but check with a leader if you are unsure what is right for the moment.' }), actions: [{ label: 'Play', kind: 'sun', onClick: go }, { label: 'Not now', kind: 'ghost' }] });
  else go();
}

async function play(el, id) {
  const def = await loadGame(id);
  const list = (pending && pending.def.id === id ? pending.list : await players());
  if (!list.length) { location.hash = '#/games'; return null; }
  const roster = list.map((p) => { const t = teamOf(p.teamId); return { id: p.id, name: p.name, teamId: p.teamId, teamName: t.name, teamSymbol: t.symbol }; });
  const byName = new Map(list.map((p) => [p.name, p]));
  const seed = `${dev}|${id}|${Date.now()}`;
  const gctx = { ...ctx, players: roster, teams: camp.teams, rng: createRng(hashString(seed)), settings, ui: {}, back: () => { location.hash = '#/games'; },
    store: { get: (k, d) => store.get(`g:${id}:${k}`, d), set: (k, v) => store.set(`g:${id}:${k}`, v) },
    award: (a) => { celebrate(); const p = byName.get(a.who); return sync.record({ type: 'points', team: a.team, cid: p?.id === me?.cid ? me.cid : null, who: a.who, pts: a.pts, reason: a.reason, ref: a.ref, meta: { cat: a.cat || 'game' } }); } };
  return def.mount(el, gctx);
}

// ---- Camp: information, phone setup and settings ----
async function more(el) {
  const st = await sync.status();
  const go = (r) => () => ctx.go(r);
  const repaint = () => more(el);
  const themeRow = h('div', { class: 'row' }, ...[['auto', 'Follow the sky'], ['dark', 'Always night'], ['sun', 'Bright sun']].map(([t, l]) => chip(l, { pressed: settings.theme === t || (t === 'auto' && settings.theme === 'light'), onClick: () => { settings.theme = t; applyTheme(); saveSettings(); repaint(); } })));
  const soundRow = h('div', { class: 'row' }, ...[[true, 'On'], [false, 'Off']].map(([v, l]) => chip(l, { pressed: settings.sound === v, onClick: () => { settings.sound = v; setSound(v); saveSettings(); repaint(); } })));
  const lvRow = h('div', { class: 'row' }, ...['chill', 'spicy', 'bold', 'wild'].map((l) => chip(l[0].toUpperCase() + l.slice(1), { pressed: settings.maxLevel === l, onClick: () => { settings.maxLevel = l; saveSettings(); repaint(); } })));
  const ready = h('p', { class: 'muted', text: 'Checking saved files...' });
  offlineStatus().then((r) => { ready.textContent = r.ok ? `Ready for camp. All ${r.total} files are saved on this phone.` : `Not ready: ${r.have} of ${r.total} files saved. Open the app once with signal or Wi-Fi and keep it open for a minute.`; ready.className = r.ok ? 'okline' : 'warnline'; });
  const suspect = clockSuspect(Date.now(), camp.start, camp.end);
  const scroll = scrollY;
  el.replaceChildren(screen('Camp', { eyebrow: camp.location.name },
    h('button', { class: 'sosbtn', type: 'button', onClick: go('emergency') }, h('span', { class: 'ic', html: icon('alert') }), h('span', {}, h('b', { text: 'Emergency' }), h('small', { text: 'Who to call and what to say' })), h('span', { class: 'go', html: icon('next') })),
    h('div', { class: 'grouphead', text: 'The weekend' }), h('div', { class: 'list' }, tile('calendar', 'Schedule', 'Day by day', go('schedule')), tile('flame', 'Gala dinner', 'Denim & Flames', go('dinner')), tile('meals', 'Meals', 'What and when', go('meals')), tile('mail', 'News', 'From the leaders', go('announcements'))),
    h('div', { class: 'grouphead', text: 'Know before you go' }), h('div', { class: 'list' }, tile('bag', 'Packing list', 'Tick things off', go('packing')), tile('car', 'Getting there', 'Meeting point and travel', go('getting-there')), tile('rules', 'Camp rules', 'Look after each other', go('rules')), tile('map', 'Places', 'What is where', go('places'))),
    h('div', { class: 'grouphead', text: 'This phone' }),
    card([h('h3', { text: 'Offline check' }), ready, h('p', { class: 'muted', text: 'There is no signal at camp. Add the app to your home screen, then check this says Ready.' }), h('h3', { text: 'Install' }), h('p', { class: 'muted', text: standalone() ? 'Installed. It works with no signal.' : 'Open the browser menu and choose Add to Home Screen (on iPhone: Share, then Add to Home Screen).' })]),
    card([h('h3', { text: 'Look' }), themeRow, h('h3', { class: 'gap', text: 'Sounds' }), soundRow, h('h3', { class: 'gap', text: 'Highest Truth or Dare level' }), lvRow]),
    ONLINE_ENABLED ? card([h('h3', { text: 'Sync' }), h('p', { text: `Waiting to send: ${st.pending}. ${st.lastSync ? 'Last sync ' + new Date(st.lastSync).toLocaleTimeString('en-GB') : 'Not synced yet.'}` }), button('Sync now', { kind: 'ghost', block: true, onClick: async () => { const s = await sync.run(); toast(s.lastError ? 'No connection, try later.' : 'Synced'); repaint(); } })]) : null,
    suspect ? card([h('p', { class: 'warnline', text: 'Your phone clock looks wrong for these dates. Times on screen may be off.' })]) : null,
    h('div', { class: 'list' }, tile('users', 'Leader tools', 'Needs the leader PIN', go('leader')))));
  scrollTo(0, scroll);
  return { destroy() { el.replaceChildren(); } };
}

const ROUTES = { ...PAGES, ...LIFE_PAGES, ...OFFLINE_PAGES, home, games: lobby, map: mapPage, team, more, camp: more };
delete ROUTES['whats-next'];

// Which place on the map a page belongs to, shown above its title.
const PLACE_OF = { schedule: 'Main shelter', announcements: 'Main shelter', meals: 'Kitchen', dinner: 'Fire pit', points: 'Play area', people: 'Play area', hunt: 'Adventure trail', 'fire-words': 'Riverside', letter: 'Riverside', 'getting-there': 'Car park', packing: 'Tents', join: 'Tents', awards: 'Quiet corner', rules: 'Washrooms', emergency: 'Help', places: 'Map', scan: 'No signal needed', share: 'No signal needed', leader: 'Leaders' };
function tagPlace(id) {
  const head = root.querySelector('.screenhead');
  if (PLACE_OF[id] && head && !head.querySelector('.eyebrow')) head.prepend(h('div', { class: 'eyebrow pagetag', text: PLACE_OF[id] }));
}

let lastHash = '';
const scrollAt = new Map();
async function render() {
  const [, id = 'home', arg] = location.hash.split('/');
  const hash = location.hash || '#/home';
  if (lastHash) { scrollAt.set(lastHash, scrollY); const [, from = 'home'] = lastHash.split('/'); if (from !== id && from !== 'play' && TABS.some(([t]) => t === from)) backTo = `#/${from}`; }
  if (TABS.some(([t]) => t === id)) backTo = '#/home';
  const returning = hash === backTo || TABS.some(([t]) => t === id);
  lastHash = hash;
  const key = ROUTES[id] || id === 'play' ? id : 'home';
  await transition(async () => {
    current?.destroy?.(); current = null;
    document.querySelectorAll('.backdrop').forEach((b) => b.remove());
    document.body.dataset.route = key;
    renderNav(key);
    const fn = key === 'play' ? (el) => play(el, arg) : ROUTES[key];
    try { current = await fn(root, ctx); tagPlace(key); } catch (e) { root.replaceChildren(screen('Something went wrong', { back: ctx.back }, emptyState('This page could not open', String(e.message || e), 'alert'))); }
    window.scrollTo(0, returning ? scrollAt.get(hash) || 0 : 0);
  });
}
// One page at a time, so quick taps never leave two screens half drawn.
let queue = Promise.resolve();
const route = () => { queue = queue.then(render, render); };
addEventListener('hashchange', route);
route();
if (ONLINE_ENABLED) { sync.run(); addEventListener('online', () => sync.run()); }
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch(() => {});
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
