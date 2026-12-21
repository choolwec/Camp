// The shell: starts the app, wires storage, log and sync together, routes between screens.
// Everything else is a page or a game that only talks to ctx.
import { h, screen, card, button, chip, setTheme, sheet, toast, emptyState, celebrate, progress } from '../ui/components.js';
import { icon } from '../ui/icons.js';
import { createStore, pickAdapter } from '../lib/storage.js';
import { createLog } from '../lib/eventlog.js';
import { createOutbox } from '../lib/outbox.js';
import { createSync, offlineTransport } from '../lib/sync.js';
import { supabaseTransport } from '../lib/supabase-transport.js';
import { createRng, hashString } from '../lib/rng.js';
import { deviceId, newId } from '../lib/ids.js';
import { inWindow, toEpochDT, clockSuspect, toEpoch, localParts, countdown, formatTime, currentAndNext } from '../lib/time.js';
import { PAGES, scheduleModel } from '../features/camp-pages.js';
import { LIFE_PAGES } from '../features/camp-life.js';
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
// Auto switches to the night look from 18:00 to 06:00 camp time.
const applyTheme = () => { const hr = Number(localParts(Date.now()).time.slice(0, 2)); setTheme(settings.theme === 'auto' ? (hr >= 18 || hr < 6 ? 'dark' : 'light') : settings.theme); };
applyTheme(); setInterval(applyTheme, 300000);
let me = await store.get('me', null);
let current = null;

const ctx = {
  content, store, now: Date.now, camp,
  back: () => { location.hash = '#/home'; },
  go: (id) => { location.hash = `#/${id}`; },
  getMe: async () => me, setMe: async (m) => { me = m; await store.set('me', m); renderNav(); },
  record: (p) => sync.record(p), events: () => log.active(), dev,
  mergeEvents: async (evs) => (await log.merge(evs)).length,
  addNews: async (item) => { const cur = await store.get('newsExtra', []); if (!cur.some((n) => n.id === item.id)) await store.set('newsExtra', [item, ...cur]); },
  leaderOk: false,
};
const saveSettings = () => store.set('settings', settings);

// The map is the home screen, so there is no tab bar. Pages show which place they belong to.
const PLACE_OF = { schedule: ['Main Shelter', 'calendar'], announcements: ['Main Shelter', 'mail'], meals: ['Kitchen', 'meals'], points: ['Play Area', 'team'], people: ['Play Area', 'users'], hunt: ['Adventure Trail', 'pin'], 'fire-words': ['Riverside', 'pen'], letter: ['Riverside', 'pen'], 'getting-there': ['Car Park', 'car'], packing: ['Tents', 'camp'], join: ['Tents', 'camp'], awards: ['Quiet Corner', 'trophy'], wrapped: ['Quiet Corner', 'trophy'], rules: ['Washrooms', 'rules'], games: ['Fire Pit', 'games'], play: ['Fire Pit', 'games'], emergency: ['Help', 'alert'], more: ['Settings', 'more'], places: ['Map', 'map'], scan: ['Scan', 'qr'], share: ['Send scores', 'qr'], leader: ['Leaders', 'qr'] };
function renderNav() {}

const menu = (title, items, extra) => async (el) => {
  el.replaceChildren(screen(title, {}, ...items.map(([id, label, blurb]) => card([h('h3', { text: label }), h('p', { class: 'muted', text: blurb })], { onClick: () => ctx.go(id), label })), extra?.()));
  return { destroy() { el.replaceChildren(); } };
};

// What each place on the map opens. [label, route, icon, short line]
const PLACE_ACTIONS = {
  'fire-pit': [['Play games', 'games', 'games', 'Truth or Dare and 19 more']],
  'main-shelter': [['Schedule', 'schedule', 'calendar', 'Day by day'], ['News from the leaders', 'announcements', 'mail', 'Announcements']],
  kitchen: [['Meals', 'meals', 'meals', 'What and when']],
  'play-area': [['Team points', 'points', 'team', 'Who is ahead'], ['People met', 'people', 'users', 'Swap camper cards']],
  riverside: [['Fire Words', 'fire-words', 'pen', 'Write what you will carry'], ['Letter to 2030 me', 'letter', 'mail', 'Kept on your phone']],
  'car-park': [['Getting there', 'getting-there', 'car', 'Meeting point and travel']],
  tents: [['Join your team', 'join', 'users', 'Use your code card'], ['Packing list', 'packing', 'bag', 'Tick things off']],
  'obstacle-course': [['Stamp hunt', 'hunt', 'pin', 'Find the stations']],
  'secondary-shelter': [['Awards Night', 'awards', 'trophy', 'Vote for your heroes'], ['Camp Wrapped', 'wrapped', 'gift', 'Your camp in cards']],
  toilets: [['Camp rules', 'rules', 'rules', 'Look after each other'], ['Emergency card', 'emergency', 'alert', 'Who to call']],
};

async function home(el) {
  const timed = await scheduleModel(ctx);
  const places = (await content('places')).places;
  const frame = h('iframe', { class: 'mapfull', title: 'Illustrated map of Kuzipa Camp. Tap a pin to open that part of the camp.', src: '' });
  const hud = h('div', { class: 'hud' });
  const ribbon = h('button', { class: 'ribbon', type: 'button', onClick: () => ctx.go('schedule') });
  const hint = h('div', { class: 'maphint', text: 'Tap a pin to explore the camp' });
  let day = (() => { const hr = Number(localParts(Date.now()).time.slice(0, 2)); return settings.theme === 'dark' ? false : settings.theme === 'light' ? true : hr >= 6 && hr < 18; })();
  frame.src = `${new URL('../features/map/kuzipa-map.html', import.meta.url).href}?embed=1&home=1&day=${day ? 1 : 0}`;
  const send = (m) => frame.contentWindow?.postMessage(m, '*');
  const round = (ic, label, onClick, cls = '') => h('button', { class: `rbtn ${cls}`, type: 'button', 'aria-label': label, onClick, html: icon(ic) });
  const dayBtn = round(day ? 'moon' : 'sun', 'Switch between day and night', () => { day = !day; send({ type: 'kuzipa-day', day }); dayBtn.innerHTML = icon(day ? 'moon' : 'sun'); });
  const paintHud = () => {
    const tm = camp.teams.find((x) => x.id === me?.teamId);
    hud.replaceChildren(
      me ? h('button', { class: 'teamchip', style: `--team:${tm.colour}`, type: 'button', onClick: () => ctx.go('points') }, h('span', { class: 'sym', text: tm.symbol }), h('span', {}, h('small', { text: me.name }), h('b', { text: tm.name })))
         : h('button', { class: 'teamchip join', type: 'button', onClick: () => ctx.go('join') }, h('span', { class: 'sym', html: icon('users') }), h('span', {}, h('small', { text: 'New here?' }), h('b', { text: 'Join your team' }))),
      h('div', { class: 'rcol' }, dayBtn, round('mail', 'Announcements', () => ctx.go('announcements')), round('qr', 'Scan a code', () => ctx.go('scan')), round('more', 'Settings', () => ctx.go('more')), round('alert', 'Emergency', () => ctx.go('emergency'), 'sos')));
  };
  const paintRibbon = () => {
    const now = Date.now();
    const { current, next, before, after } = currentAndNext(timed, now);
    const it = current || next;
    ribbon.replaceChildren(h('span', { class: 'tag', text: before ? 'SOON' : after ? 'DONE' : current ? 'NOW' : 'NEXT' }),
      h('span', { class: 'rt' }, h('b', { text: before ? 'Higher Ground starts soon' : after ? 'Thanks for coming. See you next year.' : it.title }), h('small', { text: before ? `In ${countdown(timed[0].startMs - now)}` : after ? 'Camp Wrapped is in the Quiet Corner' : current ? `Until ${formatTime(current.endMs)}` : `${formatTime(next.startMs)}, in ${countdown(next.startMs - now)}` })));
    const here = it && !before && !after ? places.filter((p) => p.id === it.place).map((p) => p.id) : [];
    send({ type: 'kuzipa-hot', ids: here }); hotIds = here;
  };
  let hotIds = [];
  const openPlace = (id) => {
    const p = places.find((x) => x.id === id); if (!p) return;
    store.set('seenHint', true); hint.remove();
    const now = Date.now(), here = timed.filter((i) => i.place === id);
    const cur = here.find((i) => i.startMs <= now && now < i.endMs), nxt = here.find((i) => i.startMs > now);
    const line = cur ? `Happening here now: ${cur.title}` : nxt ? `Next here: ${nxt.title}, ${formatTime(nxt.startMs)}` : null;
    const acts = (PLACE_ACTIONS[id] || []).filter(([, route]) => !(route === 'join' && me));
    let sh = null;
    sh = sheet({ title: p.name, body: h('div', { class: 'stack' }, h('p', { text: p.blurb }), line ? h('div', { class: 'eyebrow', text: line }) : null,
      ...acts.map(([label, route, ic, sub]) => h('button', { class: 'tile wide', type: 'button', onClick: () => { sh.close(); ctx.go(route); } }, h('span', { class: 'ic', html: icon(ic) }), h('span', {}, label, h('small', { text: sub }))))) });
  };
  const onMsg = (e) => { if (e.source === frame.contentWindow && e.data?.type === 'kuzipa-place') openPlace(e.data.id); };
  addEventListener('message', onMsg);
  frame.addEventListener('load', () => { send({ type: 'kuzipa-hot', ids: hotIds }); });
  paintHud(); paintRibbon();
  const iv = setInterval(paintRibbon, 30000);
  el.replaceChildren(h('main', { class: 'maphome' }, frame, hud, (await store.get('seenHint', false)) ? null : hint, ribbon));
  return { destroy() { clearInterval(iv); removeEventListener('message', onMsg); el.replaceChildren(); } };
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
async function players() { return store.get('players', []); }
async function lobby(el) {
  const defs = await Promise.all(GAME_IDS.map(loadGame));
  let list = await players();
  if (me && !list.some((p) => p.id === me.cid)) list = [{ id: me.cid, name: me.name, teamId: me.teamId }, ...list];
  const roster = h('div'), groups = h('div');
  const teamOf = (id) => camp.teams.find((t) => t.id === id);
  const save = () => store.set('players', list);
  const paintRoster = () => roster.replaceChildren(h('p', { class: 'muted', text: list.length ? `${list.length} playing. Everyone who will take a turn goes here.` : 'Add the people playing, each with a team.' }),
    ...list.map((p) => h('div', { class: 'row' }, h('span', { text: `${teamOf(p.teamId).symbol} ${p.name}` }), button('Remove', { kind: 'ghost', onClick: () => { list = list.filter((x) => x.id !== p.id); save(); paintRoster(); } }))));
  const nameIn = h('input', { class: 'input', placeholder: 'Add a player', 'aria-label': 'Player name' });
  let pick = me?.teamId || camp.teams[0].id;
  const teamRow = h('div', { class: 'row' });
  const paintTeams = () => teamRow.replaceChildren(...camp.teams.map((t) => chip(`${t.symbol} ${t.name}`, { pressed: pick === t.id, onClick: () => { pick = t.id; paintTeams(); } })));
  paintTeams(); paintRoster();
  const add = () => { const n = nameIn.value.trim(); if (!n) return; list.push({ id: newId(), name: n, teamId: pick }); nameIn.value = ''; save(); paintRoster(); };
  const TINT = { cards: '#FFD65A', guess: '#FF9F4A', deduction: '#B79CFF', fast: '#FF9BB5', brain: '#7FD9A0', team: '#7FC8FF' };
  const GNAME = { cards: 'Card games', guess: 'Guessing games', deduction: 'Secret roles', fast: 'Fast and silly', brain: 'Brain games', team: 'Team games' };
  for (const g of [...new Set(defs.map((d) => d.group))]) groups.append(h('div', { class: 'grouphead', text: GNAME[g] || g }), h('div', { class: 'stack' }, ...defs.filter((d) => d.group === g).map((d) => card([h('div', { class: 'gcard' }, h('span', { class: 'gi', style: `--tint:${TINT[g] || '#FFD65A'}`, html: icon('games') }), h('div', {}, h('h3', { text: d.title }), h('p', { class: 'muted', text: `${d.blurb} ${d.minPlayers}+ players.` })))], { onClick: () => start(d, list), label: d.title }))));
  el.replaceChildren(screen('Games', { back: ctx.back }, card([roster, nameIn, teamRow, button('Add player', { kind: 'ghost', block: true, onClick: add })]), groups));
  return { destroy() { el.replaceChildren(); } };
}

let pending = null;
function start(def, list) {
  if (list.length < def.minPlayers) { toast(`${def.title} needs at least ${def.minPlayers} players.`); return; }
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
  const roster = list.map((p) => { const t = camp.teams.find((x) => x.id === p.teamId); return { id: p.id, name: p.name, teamId: p.teamId, teamName: t.name, teamSymbol: t.symbol }; });
  const byName = new Map(list.map((p) => [p.name, p]));
  const seed = `${dev}|${id}|${Date.now()}`;
  const gctx = { ...ctx, players: roster, teams: camp.teams, rng: createRng(hashString(seed)), settings, ui: {}, back: () => { location.hash = '#/games'; },
    store: { get: (k, d) => store.get(`g:${id}:${k}`, d), set: (k, v) => store.set(`g:${id}:${k}`, v) },
    award: (a) => { celebrate(); const p = byName.get(a.who); return sync.record({ type: 'points', team: a.team, cid: p?.id === me?.cid ? me.cid : null, who: a.who, pts: a.pts, reason: a.reason, ref: a.ref, meta: { cat: a.cat || 'game' } }); } };
  return def.mount(el, gctx);
}

async function moreInfo(el) {
  const st = await sync.status();
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const themeRow = h('div', { class: 'row' }, ...[['auto', 'Auto (day and night)'], ['light', 'Day'], ['dark', 'Night'], ['sun', 'High contrast']].map(([t, l]) => chip(l, { pressed: settings.theme === t, onClick: () => { settings.theme = t; applyTheme(); saveSettings(); more(el); } })));
  const lvRow = h('div', { class: 'row' }, ...['chill', 'spicy', 'bold', 'wild'].map((l) => chip(l[0].toUpperCase() + l.slice(1), { pressed: settings.maxLevel === l, onClick: () => { settings.maxLevel = l; saveSettings(); more(el); } })));
  const ready = h('p', { class: 'muted', text: 'Checking saved files...' });
  offlineStatus().then((r) => { ready.textContent = r.ok ? `Ready for camp. All ${r.total} files are saved on this phone.` : `Not ready: ${r.have} of ${r.total} files saved. Open the app once with signal or Wi-Fi and keep it open for a minute.`; ready.className = r.ok ? 'okline' : 'warnline'; });
  const suspect = clockSuspect(Date.now(), camp.start, camp.end);
  el.replaceChildren(screen('More', { back: ctx.back },
    card([h('h3', { text: 'Look' }), themeRow, h('h3', { text: 'Highest Truth or Dare level' }), lvRow]),
    card([h('h3', { text: 'Offline check' }), ready, h('p', { class: 'muted', text: 'There is no signal at camp. Install first (below), then check this says Ready.' })]),
    card([h('h3', { text: 'Install on your phone' }), h('p', { text: standalone ? 'Installed. It works with no signal.' : 'Open the browser menu and choose Add to Home Screen (on iPhone: Share, then Add to Home Screen). Installed, it works with no signal.' })]),
    card([h('h3', { text: 'Sync' }), h('p', { text: ONLINE_ENABLED ? `Waiting to send: ${st.pending}. ${st.lastSync ? 'Last sync ' + new Date(st.lastSync).toLocaleTimeString('en-GB') : 'Not synced yet.'}` : 'Offline mode. Points are kept on this phone.' }), ONLINE_ENABLED ? button('Sync now', { kind: 'ghost', block: true, onClick: async () => { const s = await sync.run(); toast(s.lastError ? 'No connection, try later.' : 'Synced'); more(el); } }) : null]),
    suspect ? card([h('p', { text: 'Your phone clock looks wrong for these dates. Times on screen may be off.' })]) : null,
    card([h('h3', { text: 'Other pages' }), ...[['scan', 'Scan a code'], ['share', 'Send my scores'], ['leader', 'Leader tools'], ['announcements', 'Announcements'], ['fire-words', 'Fire Words'], ['letter', 'Letter to 2030 me'], ['awards', 'Awards Night'], ['wrapped', 'Camp Wrapped'], ['people', 'People met'], ['hunt', 'Stamp hunt']].map(([id, l]) => button(l, { kind: 'ghost', block: true, onClick: () => ctx.go(id) }))])));
  return { destroy() { el.replaceChildren(); } };
}
const more = (el) => moreInfo(el);

const ROUTES = {
  home, games: lobby, more: moreInfo,
  camp: menu('Camp', [['schedule', 'Schedule', 'Day by day'], ['meals', 'Meals', 'What and when'], ['places', 'Camp map', 'Places and what they are for'], ['packing', 'Packing list', 'Tick things off'], ['rules', 'Camp rules', 'Look after each other'], ['getting-there', 'Getting there', 'Meeting point and travel'], ['emergency', 'Emergency', 'Who to call and what to say']]),
  ...PAGES, ...LIFE_PAGES, ...OFFLINE_PAGES,
};
delete ROUTES['whats-next'];

const PLACE_COLOUR = { 'Main Shelter': '#FFC94A', Kitchen: '#FF8FA8', 'Play Area': '#B79CFF', 'Adventure Trail': '#FFA95A', Riverside: '#6FD0F7', 'Car Park': '#B0C4CE', Tents: '#8BE09C', 'Quiet Corner': '#FFA8CB', Washrooms: '#8FDCD2', 'Fire Pit': '#FF8A4C', Help: '#FF6B6B', Settings: '#C5CCD6', Map: '#9ED8A0', Scan: '#7FC8FF', 'Send scores': '#7FC8FF', Leaders: '#FFD65A' };
const SCENE = '<svg class="scene" viewBox="0 0 400 150" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><circle cx="318" cy="46" r="27" fill="#fff" opacity=".6"/><g class="drift"><ellipse cx="70" cy="40" rx="34" ry="11" fill="#fff" opacity=".55"/><ellipse cx="92" cy="33" rx="22" ry="10" fill="#fff" opacity=".55"/></g><g class="drift2"><ellipse cx="230" cy="26" rx="28" ry="9" fill="#fff" opacity=".45"/><ellipse cx="248" cy="21" rx="18" ry="8" fill="#fff" opacity=".45"/></g><path d="M0 150V100Q70 62 140 98T270 92T400 82V150z" fill="#000" opacity=".1"/><path d="M0 150V120Q90 92 190 118T400 108V150z" fill="#000" opacity=".16"/><g fill="#000" opacity=".2"><circle cx="30" cy="124" r="13"/><circle cx="52" cy="128" r="10"/><circle cx="350" cy="118" r="14"/><circle cx="376" cy="124" r="10"/></g></svg>';
function tagPlace(id) {
  const pl = PLACE_OF[id]; const bar = root.querySelector('.topbar');
  if (!pl || !bar) return;
  const banner = h('header', { class: 'banner', style: `--pc:${PLACE_COLOUR[pl[0]] || '#FFD65A'}` });
  banner.innerHTML = SCENE;
  banner.append(h('div', { class: 'pagetag' }, h('span', { html: icon(pl[1]) }), pl[0]), h('span', { class: 'bsticker', html: icon(pl[1]) }));
  bar.before(banner); banner.append(bar);
  document.body.style.setProperty('--pc', PLACE_COLOUR[pl[0]] || '#FFD65A');
}
async function route() {
  const [, id = 'home', arg] = location.hash.split('/');
  current?.destroy?.(); current = null;
  window.scrollTo(0, 0);
  renderNav(id);
  const fn = id === 'play' ? (el) => play(el, arg) : ROUTES[id] || home;
  document.body.classList.toggle('playing', id === 'play');
  document.body.classList.toggle('onmap', id === 'home' || !ROUTES[id]);
  try { current = await fn(root, ctx); tagPlace(id); } catch (e) { root.replaceChildren(screen('Something went wrong', { back: ctx.back }, emptyState('This page could not open', String(e.message || e)))); }
}
addEventListener('hashchange', route);
route();
if (ONLINE_ENABLED) { sync.run(); addEventListener('online', () => sync.run()); }
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch(() => {});
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
