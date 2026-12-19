// The shell: starts the app, wires storage, log and sync together, routes between screens.
// Everything else is a page or a game that only talks to ctx.
import { h, screen, card, button, chip, setTheme, sheet, toast, emptyState } from '../ui/components.js';
import { createStore, pickAdapter } from '../lib/storage.js';
import { createLog } from '../lib/eventlog.js';
import { createOutbox } from '../lib/outbox.js';
import { createSync, offlineTransport } from '../lib/sync.js';
import { supabaseTransport } from '../lib/supabase-transport.js';
import { createRng, hashString } from '../lib/rng.js';
import { deviceId, newId } from '../lib/ids.js';
import { inWindow, toEpochDT, clockSuspect, toEpoch } from '../lib/time.js';
import { PAGES, whatsNext } from '../features/camp-pages.js';
import { LIFE_PAGES } from '../features/camp-life.js';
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
const settings = await store.get('settings', { theme: 'light', maxLevel: 'wild' });
setTheme(settings.theme);
let me = await store.get('me', null);
let current = null;

const ctx = {
  content, store, now: Date.now, camp,
  back: () => { location.hash = '#/home'; },
  go: (id) => { location.hash = `#/${id}`; },
  getMe: async () => me, setMe: async (m) => { me = m; await store.set('me', m); renderNav(); },
  record: (p) => sync.record(p), events: () => log.active(),
};
const saveSettings = () => store.set('settings', settings);

const NAV = [['home', 'Home', '\u2302'], ['games', 'Games', '\u2660'], ['points', 'Team', '\u2605'], ['camp', 'Camp', '\u26FA'], ['more', 'More', '\u22EF']];
const SECTION = { home: 'home', games: 'games', play: 'games', points: 'points', hunt: 'points', people: 'points', awards: 'points', wrapped: 'points', join: 'points', camp: 'camp', schedule: 'camp', meals: 'camp', packing: 'camp', rules: 'camp', 'getting-there': 'camp', places: 'camp', emergency: 'camp', more: 'more' };
function renderNav(active = 'home') {
  navEl.replaceChildren(...NAV.map(([id, label, ico]) => h('a', { href: `#/${id}`, 'aria-current': (SECTION[active] || 'more') === id ? 'page' : null }, h('span', { class: 'ico', 'aria-hidden': 'true', text: ico }), label)));
}

const menu = (title, items, extra) => async (el) => {
  el.replaceChildren(screen(title, {}, ...items.map(([id, label, blurb]) => card([h('h3', { text: label }), h('p', { class: 'muted', text: blurb })], { onClick: () => ctx.go(id), label })), extra?.()));
  return { destroy() { el.replaceChildren(); } };
};

async function home(el) {
  const w = await whatsNext(el, { ...ctx, back: null });
  const main = el.querySelector('.screen');
  const t = camp.teams.find((x) => x.id === me?.teamId);
  main.querySelector('h1').textContent = camp.name || 'Higher Ground';
  main.append(
    me ? card([h('div', { class: 'eyebrow', text: me.name }), h('h3', { text: `${t.symbol} ${t.name}` })], { onClick: () => ctx.go('points'), label: 'Your team' }) : card([h('h3', { text: 'Join your team' }), h('p', { class: 'muted', text: 'Type the code from your team card.' }), button('Join', { kind: 'sun', block: true, onClick: () => ctx.go('join') })]),
    h('div', { class: 'grid2' }, button('Games', { big: true, onClick: () => ctx.go('games') }), button('Emergency', { big: true, kind: 'ghost', onClick: () => ctx.go('emergency') })),
    button('Announcements', { kind: 'ghost', block: true, onClick: () => ctx.go('announcements') }));
  return w;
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
  for (const g of [...new Set(defs.map((d) => d.group))]) groups.append(h('h3', { text: g[0].toUpperCase() + g.slice(1) }), ...defs.filter((d) => d.group === g).map((d) => card([h('div', { class: 'row' }, h('h3', { text: d.title }), h('span', { class: 'muted', text: `${d.minPlayers}+ players` })), h('p', { class: 'muted', text: d.blurb })], { onClick: () => start(d, list), label: d.title })));
  el.replaceChildren(screen('Games', {}, card([roster, nameIn, teamRow, button('Add player', { kind: 'ghost', block: true, onClick: add })]), groups));
  return { destroy() { el.replaceChildren(); } };
}

let pending = null;
function start(def, list) {
  if (list.length < def.minPlayers) { toast(`${def.title} needs at least ${def.minPlayers} players.`); return; }
  const go = () => { pending = { def, list }; location.hash = `#/play/${def.id}`; };
  const sab = camp.sabbath;
  if (sab && sab.mode !== 'off' && inWindow(Date.now(), sab.start, sab.end)) sheet({ title: 'It is Sabbath time', body: h('p', { text: 'Keep it gentle and kind. Games are fine, but check with a leader if you are unsure what is right for the moment.' }), actions: [{ label: 'Play', kind: 'sun', onClick: go }, { label: 'Not now', kind: 'ghost' }] });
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
    award: (a) => { const p = byName.get(a.who); return sync.record({ type: 'points', team: a.team, cid: p?.id === me?.cid ? me.cid : null, who: a.who, pts: a.pts, reason: a.reason, ref: a.ref, meta: { cat: a.cat || 'game' } }); } };
  return def.mount(el, gctx);
}

async function moreInfo(el) {
  const st = await sync.status();
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const themeRow = h('div', { class: 'row' }, ...['light', 'dark', 'sun'].map((t) => chip(t[0].toUpperCase() + t.slice(1), { pressed: settings.theme === t, onClick: () => { settings.theme = setTheme(t); saveSettings(); more(el); } })));
  const lvRow = h('div', { class: 'row' }, ...['chill', 'spicy', 'bold', 'wild'].map((l) => chip(l[0].toUpperCase() + l.slice(1), { pressed: settings.maxLevel === l, onClick: () => { settings.maxLevel = l; saveSettings(); more(el); } })));
  const suspect = clockSuspect(Date.now(), camp.start, camp.end);
  el.replaceChildren(screen('More', {},
    card([h('h3', { text: 'Look' }), themeRow, h('h3', { text: 'Highest Truth or Dare level' }), lvRow]),
    card([h('h3', { text: 'Install on your phone' }), h('p', { text: standalone ? 'Installed. It works with no signal.' : 'Open the browser menu and choose Add to Home Screen (on iPhone: Share, then Add to Home Screen). Installed, it works with no signal.' })]),
    card([h('h3', { text: 'Sync' }), h('p', { text: ONLINE_ENABLED ? `Waiting to send: ${st.pending}. ${st.lastSync ? 'Last sync ' + new Date(st.lastSync).toLocaleTimeString('en-GB') : 'Not synced yet.'}` : 'Offline mode. Points are kept on this phone.' }), ONLINE_ENABLED ? button('Sync now', { kind: 'ghost', block: true, onClick: async () => { const s = await sync.run(); toast(s.lastError ? 'No connection, try later.' : 'Synced'); more(el); } }) : null]),
    suspect ? card([h('p', { text: 'Your phone clock looks wrong for these dates. Times on screen may be off.' })]) : null,
    card([h('h3', { text: 'Other pages' }), ...[['announcements', 'Announcements'], ['fire-words', 'Fire Words'], ['letter', 'Letter to 2030 me'], ['awards', 'Awards Night'], ['wrapped', 'Camp Wrapped'], ['people', 'People met'], ['hunt', 'Stamp hunt']].map(([id, l]) => button(l, { kind: 'ghost', block: true, onClick: () => ctx.go(id) }))])));
  return { destroy() { el.replaceChildren(); } };
}
const more = (el) => moreInfo(el);

const ROUTES = {
  home, games: lobby, more: moreInfo,
  camp: menu('Camp', [['schedule', 'Schedule', 'Day by day'], ['meals', 'Meals', 'What and when'], ['places', 'Camp map', 'Places and what they are for'], ['packing', 'Packing list', 'Tick things off'], ['rules', 'Camp rules', 'Look after each other'], ['getting-there', 'Getting there', 'Meeting point and travel'], ['emergency', 'Emergency', 'Who to call and what to say']]),
  ...PAGES, ...LIFE_PAGES,
};
delete ROUTES['whats-next'];

async function route() {
  const [, id = 'home', arg] = location.hash.split('/');
  current?.destroy?.(); current = null;
  window.scrollTo(0, 0);
  renderNav(id);
  const fn = id === 'play' ? (el) => play(el, arg) : ROUTES[id] || home;
  try { current = await fn(root, ctx); } catch (e) { root.replaceChildren(screen('Something went wrong', { back: ctx.back }, emptyState('This page could not open', String(e.message || e)))); }
}
addEventListener('hashchange', route);
route();
if (ONLINE_ENABLED) { sync.run(); addEventListener('online', () => sync.run()); }
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch(() => {});
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
