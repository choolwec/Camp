// The shell: starts the app, wires storage, log and sync together, routes between screens.
// Everything else is a page or a game that only talks to ctx.
import { h, screen, card, button, chip, setTheme, sheet, toast, emptyState } from '../ui/components.js';
import { icon } from '../ui/icons.js';
import { createScene } from '../ui/scene.js';
import { transition, haptic, sound, setSound } from '../ui/motion.js';
import { gameArt } from '../ui/art.js';
import { createStore, pickWorkingAdapter } from '../lib/storage.js';
import { createLog } from '../lib/eventlog.js';
import { createOutbox } from '../lib/outbox.js';
import { createSync, offlineTransport } from '../lib/sync.js';
import { supabaseTransport } from '../lib/supabase-transport.js';
import { createRng, hashString } from '../lib/rng.js';
import { deviceId, newId } from '../lib/ids.js';
import { currentNews } from '../lib/news.js';
import { inWindow, clockSuspect, localParts, formatTime, currentAndNext, toEpochDT } from '../lib/time.js';
import { makeHero, makeDial } from '../features/today.js';
import { PAGES, scheduleModel } from '../features/camp-pages.js';
import { LIFE_PAGES } from '../features/camp-life.js';
import { OFFLINE_PAGES } from '../features/offline-pages.js';
import { GAME_IDS, loadGame } from '../games/index.js';
import { SUPABASE_URL, SUPABASE_ANON_KEY, ONLINE_ENABLED } from '../config.js';

const root = document.getElementById('app');
const navEl = document.getElementById('nav');
const store = createStore(await pickWorkingAdapter());
const content = (() => { const c = new Map(); return (n) => { if (!c.has(n)) c.set(n, fetch(new URL(`../content/${n}.json`, import.meta.url)).then((r) => r.json())); return c.get(n); }; })();

const dev = await deviceId(store);
const log = createLog(store, { dev });
await log.load();
const outbox = createOutbox(store);
const transport = ONLINE_ENABLED ? supabaseTransport({ url: SUPABASE_URL, key: SUPABASE_ANON_KEY }) : offlineTransport;
const sync = createSync({ log, outbox, store, transport });
const camp = await content('camp');
const settings = await store.get('settings', { theme: 'auto' });
if (settings.sound === undefined) settings.sound = true;
setSound(settings.sound);
let me = await store.get('me', null);
let current = null;

// ---- The sky behind every screen follows the camp clock ----
const scene = createScene();
document.getElementById('sky').append(scene.el);
// Adding ?at=2026-12-26T19:00 to the link previews Today at that camp time.
const previewAt = new URLSearchParams(location.search).get('at');
const shift = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(previewAt || '') ? toEpochDT(previewAt) - Date.now() : 0;
const clockNow = () => Date.now() + shift;
const hourNow = () => { const [hh, mm] = localParts(clockNow()).time.split(':').map(Number); return hh + mm / 60; };
// Bright sun always shows the midday picture. body[data-sky] tells the stylesheet whether it is light out.
const skyHour = () => (settings.theme === 'dark' ? 22 : settings.theme === 'sun' ? 13 : hourNow());
const showSky = (hr) => { const h2 = settings.theme === 'sun' ? Math.min(16.5, Math.max(8.5, hr)) : hr; scene.setHour(h2, settings.theme === 'sun'); document.body.dataset.sky = h2 >= 6.5 && h2 < 18 ? 'day' : 'night'; };
const applyTheme = () => { setTheme(settings.theme === 'sun' ? 'sun' : 'dark'); showSky(skyHour()); };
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
const TABS = [['home', 'Today', 'today'], ['games', 'Games', 'games'], ['map', 'Map', 'map'], ['you', 'You', 'stamp'], ['more', 'Camp', 'camp']];
const TAB_OF = { home: 'home', schedule: 'home', announcements: 'home', dinner: 'home', games: 'games', map: 'map', places: 'map', you: 'you', team: 'you', join: 'you', points: 'you', hunt: 'you', people: 'you', awards: 'you', wrapped: 'you', 'fire-words': 'you', letter: 'you', scan: 'you', share: 'you' };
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
    const { files, version } = await (await fetch(new URL('precache.json', base), { cache: 'no-store' })).json();
    let have = 0;
    for (const f of files) if (await caches.match(new URL(f, base).href, { ignoreSearch: true })) have++;
    return { ok: have === files.length, have, total: files.length, version };
  } catch { return { ok: false, have: 0, total: 0 }; }
}
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const canSave = () => 'serviceWorker' in navigator && 'caches' in globalThis;
const OPEN_PROPER = 'This browser cannot save the app. Copy the link and open it in Safari (iPhone) or Chrome (Android).';
// What to tell the camper about saving for no signal. On an iPhone only the home screen icon counts, because it
// keeps its own copy, so a Safari tab is never called ready.
function savedState(r) {
  if (!canSave()) return { ok: false, short: 'Open the link in Safari or Chrome', long: OPEN_PROPER };
  if (isIOS() && !standalone()) return { ok: false, short: 'Add to Home Screen, then open the new icon', long: 'Not ready yet. On iPhone, tap Share, then Add to Home Screen. Open the new icon while you still have signal and wait here for Ready.' };
  if (r.ok) return { ok: true, short: 'Ready for camp', long: `Ready for camp. All ${r.total} files are saved on this phone. App version ${r.version}.` };
  const n = r.total ? ` ${r.have} of ${r.total} files so far.` : '';
  return { ok: false, short: `Saving, keep this open.${n}`, long: `Saving for no signal.${n} Keep the app open with signal or Wi-Fi until this says Ready.` };
}

// ---- Shared bits ----
const hue = (str) => { let n = 0; for (const c of String(str)) n = (n * 31 + c.charCodeAt(0)) % 360; return n; };
const avatar = (name) => h('span', { class: 'avatar', style: `--h:${hue(name)}`, text: (String(name).trim()[0] || '?').toUpperCase() });
const tile = (ic, label, sub, onClick, cls = '') => h('button', { class: `tile ${cls}`, type: 'button', onClick: () => { haptic(6); sound('tick'); onClick(); } }, h('span', { class: 'ic', html: icon(ic) }), h('span', { class: 'tx' }, h('b', { text: label }), sub ? h('small', { text: sub }) : null), h('span', { class: 'go', html: icon('next') }));
const dayName = (d) => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(`${d}T12:00:00Z`).getUTCDay()];

// ---- Today ----
async function home(el) {
  const timed = await scheduleModel(ctx);
  const [info, dinner, news] = await Promise.all([content('info'), content('dinner'), content('announcements')]);
  const hero = makeHero({ timed, now: clockNow, onPassport: () => ctx.go('wrapped') });
  const dial = makeDial({ timed, now: clockNow, showSky, restSky: () => showSky(skyHour()), onProgramme: () => ctx.go('schedule') });

  const dinnerCard = h('button', { class: 'feature', type: 'button', onClick: () => { haptic(6); ctx.go('dinner'); } },
    h('img', { src: new URL('../img/dinner/hero.webp', import.meta.url).href, alt: '', loading: 'eager' }),
    h('span', { class: 'ftext' }, h('small', { text: `Saturday dinner, ${dinner.start}` }), h('b', { text: dinner.title }), h('span', { text: 'What to wear and how the night runs' })));

  // Get ready: shown until camp starts.
  const ready = h('section', { class: 'card ready' });
  const paintReady = async () => {
    const [off, packed] = await Promise.all([offlineStatus(), store.get('packed', [])]);
    const total = info.packing.reduce((n, g) => n + g.items.length, 0);
    const steps = [
      ['Add to your home screen', standalone() ? 'Done' : 'So it opens like an app', !!standalone(), 'more'],
      ['Saved for no signal', savedState(off).short, savedState(off).ok, 'more'],
      ['Pack your bag', `${packed.length} of ${total} packed`, packed.length >= total, 'packing'],
    ];
    const done = steps.filter((s) => s[2]).length;
    ready.replaceChildren(h('div', { class: 'row between' }, h('h3', { text: 'Before you leave' }), h('span', { class: 'count', text: `${done} of ${steps.length}` })),
      h('div', { class: 'bar' }, h('i', { style: `width:${(done / steps.length) * 100}%` })),
      ...steps.map(([l, s, ok, to]) => h('button', { class: `step${ok ? ' ok' : ''}`, type: 'button', onClick: () => ctx.go(to) }, h('span', { class: 'tick', html: icon('check') }), h('span', { class: 'tx' }, h('b', { text: l }), h('small', { text: s })), h('span', { class: 'go', html: icon('next') }))));
  };

  const extra = (await store.get('newsExtra', [])) || [];
  const latest = currentNews(extra, news.items, clockNow())[0];
  const verse = camp.verses[Math.abs(hashString(localParts(clockNow()).date)) % camp.verses.length];
  const isBefore = clockNow() < timed[0].startMs;
  if (isBefore) await paintReady();

  el.replaceChildren(h('main', { class: 'screen today' },
    h('div', { class: 'topbar' }, h('span', { class: 'wordmark', text: camp.church }), h('div', { class: 'row nowrap' },
      h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'News from the leaders', onClick: () => ctx.go('announcements'), html: icon('mail') }),
      h('button', { class: 'iconbtn sos', type: 'button', 'aria-label': 'Emergency', onClick: () => ctx.go('emergency'), html: icon('alert') }))),
    previewAt ? h('button', { class: 'chip previewing', type: 'button', onClick: () => { location.href = location.pathname; } }, `Preview of ${dayName(localParts(clockNow()).date)} ${localParts(clockNow()).time}. Tap for the real time`) : null,
    hero.el, dial.el, dinnerCard, isBefore ? ready : null,
    latest ? h('button', { class: 'card tap newsline', type: 'button', onClick: () => ctx.go('announcements') }, h('div', { class: 'eyebrow', text: 'From the leaders' }), h('h3', { text: latest.title }), h('p', { class: 'muted', text: latest.body })) : null,
    h('blockquote', { class: 'verse' }, h('p', { text: verse.text }), h('cite', { text: verse.ref }))));
  const iv = setInterval(() => { hero.paint(); dial.tick(); }, 1000);
  // Keep the "Saved for no signal" line moving until the download has finished.
  const again = isBefore ? setInterval(async () => { if (!ready.isConnected) return; await paintReady(); if (savedState(await offlineStatus()).ok) clearInterval(again); }, 2500) : 0;
  return { destroy() { clearInterval(iv); clearInterval(again); dial.destroy(); el.replaceChildren(); } };
}

// ---- Map ----
// What each place on the map opens. [label, route, icon, short line]
const PLACE_ACTIONS = {
  'fire-pit': [['Play games', 'games', 'games', 'Truth or Dare and 19 more'], ['Gala dinner and bonfire', 'dinner', 'flame', 'Denim & Flames'], ['Fire Words', 'fire-words', 'pen', 'Write what you will carry'], ['Letter to 2030 me', 'letter', 'mail', 'Kept on your phone']],
  'main-shelter': [['Schedule', 'schedule', 'calendar', 'Day by day'], ['News from the leaders', 'announcements', 'mail', 'Announcements']],
  kitchen: [['Meals', 'meals', 'meals', 'What and when']],
  'play-area': [['People met', 'people', 'users', 'Swap camper cards']],
  'car-park': [['Getting there', 'getting-there', 'car', 'Meeting point and travel']],
  tents: [['Packing list', 'packing', 'bag', 'Tick things off']],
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
    const acts = PLACE_ACTIONS[id] || [];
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

// ---- You: what this camper collects and keeps ----
async function you(el) {
  const go = (r) => () => ctx.go(r);
  const head = h('section', { class: 'youhead' },
    me ? avatar(me.name) : null,
    me ? h('h1', { text: me.name }) : h('h1', {}, 'Your ', h('em', { text: 'camp' })),
    h('p', { class: 'muted', text: 'Stamps, friends and memories, kept on this phone.' }),
    me ? h('button', { class: 'chip', type: 'button', onClick: () => askName(true) }, 'Change name') : null);
  el.replaceChildren(h('main', { class: 'screen you' }, head,
    h('div', { class: 'grouphead', text: 'At camp' }), h('div', { class: 'list' }, tile('stamp', 'Stamp hunt', 'Find the secret words', go('hunt')), tile('users', 'People met', 'Swap camper cards', go('people')), tile('trophy', 'Awards Night', 'Vote for your heroes', go('awards'))),
    h('div', { class: 'grouphead', text: 'Remember' }), h('div', { class: 'list' }, tile('pen', 'Fire Words', 'What you will carry home', go('fire-words')), tile('mail', 'Letter to 2030 me', 'Kept on this phone', go('letter')), tile('camp', 'Camp passport', 'Your camp in four cards', go('wrapped'))),
    h('div', { class: 'grouphead', text: 'Share with no signal' }), h('div', { class: 'list' }, tile('qr', 'Scan a code', 'Friends and news', go('scan')), camp.leaderPinHash ? tile('next', 'Send my votes', 'A leader scans your screen', go('share')) : null)));
  return { destroy() { el.replaceChildren(); } };
}

// ---- Games ----
async function players() { return store.get('players', []); }
async function lobby(el) {
  const defs = await Promise.all(GAME_IDS.map(loadGame));
  let list = await players();
  const save = () => store.set('players', list);
  // You are in the game unless you took yourself out, for example to narrate.
  let leftOut = await store.get('leftOut', false);
  if (me && !leftOut && !list.some((p) => p.id === me.cid)) { list = [{ id: me.cid, name: me.name }, ...list]; await save(); }
  const bar = h('button', { class: 'playbar', type: 'button' });
  const paintBar = () => bar.replaceChildren(h('span', { class: 'faces' }, ...(list.length ? list.slice(0, 5).map((p) => avatar(p.name)) : [h('span', { class: 'avatar empty', html: icon('plus') })])),
    h('span', { class: 'tx' }, h('b', { text: list.length ? `${list.length} playing` : 'Who is playing?' }), h('small', { text: list.length ? 'Tap to add or remove' : 'Add everyone taking a turn' })), h('span', { class: 'go', html: icon('next') }));
  const openRoster = () => {
    const roster = h('div', { class: 'roster' });
    const nameIn = h('input', { class: 'input', placeholder: 'Add a player', 'aria-label': 'Player name', autocomplete: 'off', maxlength: '30', enterkeyhint: 'done' });
    const paintRoster = () => roster.replaceChildren(h('p', { class: 'muted', text: list.length ? `${list.length} playing. Everyone who will take a turn goes here.` : 'Add the people playing.' }),
      ...list.map((p) => h('div', { class: 'person' }, avatar(p.name), h('span', { class: 'tx' }, h('b', { text: p.name })), h('button', { class: 'iconbtn', type: 'button', 'aria-label': `Remove ${p.name}`, html: icon('close'), onClick: () => { list = list.filter((x) => x.id !== p.id); if (p.id === me?.cid) { leftOut = true; store.set('leftOut', true); } save(); paintRoster(); paintBar(); } }))));
    const add = () => { const n = nameIn.value.trim(); if (!n) return; list.push({ id: newId(), name: n }); nameIn.value = ''; save(); paintRoster(); paintBar(); };
    nameIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
    paintRoster();
    sheet({ title: 'Who is playing?', body: h('div', { class: 'stack' }, roster, nameIn, button('Add player', { kind: 'sun', block: true, onClick: add })), actions: [{ label: 'Done', kind: 'ghost block' }] });
  };
  bar.addEventListener('click', openRoster);
  paintBar();
  const poster = (d, big) => h('button', { class: `poster${big ? ' big' : ''}`, type: 'button', style: `view-transition-name:g-${d.id}`, onClick: () => { haptic(10); sound('flip'); start(d, list, openRoster); } },
    h('span', { class: 'artbox', html: gameArt(d.id) }), h('span', { class: 'ptext' }, h('b', { text: d.title }), big ? h('span', { text: d.blurb }) : null, h('small', { text: d.minPlayers > 1 ? `${d.minPlayers}+ players` : 'Any number' })));
  const GNAME = { cards: 'Card games', guess: 'Guessing games', deduction: 'Secret roles', fast: 'Fast and silly', brain: 'Brain games', group: 'Group games' };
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
  const roster = list.map((p) => ({ id: p.id, name: p.name }));
  const seed = `${dev}|${id}|${Date.now()}`;
  const gctx = { ...ctx, players: roster, rng: createRng(hashString(seed)), settings, ui: {}, back: () => { location.hash = '#/games'; },
    store: { get: (k, d) => store.get(`g:${id}:${k}`, d), set: (k, v) => store.set(`g:${id}:${k}`, v) } };
  let lock = null, over = false;
  const wake = async () => { try { if (!over && document.visibilityState === 'visible') lock = await navigator.wakeLock?.request('screen'); } catch { /* a bonus */ } };
  wake(); document.addEventListener('visibilitychange', wake);
  const game = await def.mount(el, gctx);
  return { destroy() { over = true; document.removeEventListener('visibilitychange', wake); lock?.release().catch(() => {}); game?.destroy(); } };
}

// ---- Camp: information, phone setup and settings ----
let watch = 0;
async function more(el) {
  clearInterval(watch);
  const st = await sync.status();
  const go = (r) => () => ctx.go(r);
  const repaint = () => more(el);
  const themeRow = h('div', { class: 'row' }, ...[['auto', 'Follow the sky'], ['dark', 'Always night'], ['sun', 'Bright sun']].map(([t, l]) => chip(l, { pressed: settings.theme === t || (t === 'auto' && settings.theme === 'light'), onClick: () => { settings.theme = t; applyTheme(); saveSettings(); repaint(); } })));
  const soundRow = h('div', { class: 'row' }, ...[[true, 'On'], [false, 'Off']].map(([v, l]) => chip(l, { pressed: settings.sound === v, onClick: () => { settings.sound = v; setSound(v); saveSettings(); repaint(); } })));
  const ready = h('p', { class: 'muted', text: 'Checking saved files...' });
  const check = () => offlineStatus().then((r) => { const s = savedState(r); ready.textContent = s.long; ready.className = s.ok ? 'okline' : 'warnline'; if (s.ok || !canSave()) clearInterval(watch); });
  check(); watch = setInterval(check, 2500);
  const suspect = clockSuspect(Date.now(), camp.start, camp.end);
  const scroll = scrollY;
  el.replaceChildren(screen('Camp', { eyebrow: camp.location.name },
    h('button', { class: 'sosbtn', type: 'button', onClick: go('emergency') }, h('span', { class: 'ic', html: icon('alert') }), h('span', {}, h('b', { text: 'Emergency' }), h('small', { text: 'Who to call and what to say' })), h('span', { class: 'go', html: icon('next') })),
    h('div', { class: 'grouphead', text: 'The weekend' }), h('div', { class: 'list' }, tile('calendar', 'Schedule', 'Day by day', go('schedule')), tile('flame', 'Gala dinner', 'Denim & Flames', go('dinner')), tile('meals', 'Meals', 'What and when', go('meals')), tile('mail', 'News', 'From the leaders', go('announcements'))),
    h('div', { class: 'grouphead', text: 'Know before you go' }), h('div', { class: 'list' }, tile('bag', 'Packing list', 'Tick things off', go('packing')), tile('car', 'Getting there', 'Meeting point and travel', go('getting-there')), tile('rules', 'Camp rules', 'Look after each other', go('rules')), tile('map', 'Places', 'What is where', go('places'))),
    h('div', { class: 'grouphead', text: 'This phone' }),
    card([h('h3', { text: 'Offline check' }), ready, h('p', { class: 'muted', text: 'There is no signal at camp. Add the app to your home screen, then check this says Ready.' }), h('h3', { text: 'Install' }), h('p', { class: 'muted', text: standalone() ? 'Installed. It works with no signal.' : 'Open the browser menu and choose Add to Home Screen (on iPhone: Share, then Add to Home Screen).' })]),
    card([h('h3', { text: 'Look' }), themeRow, h('h3', { class: 'gap', text: 'Sounds' }), soundRow]),
    ONLINE_ENABLED ? card([h('h3', { text: 'Sync' }), h('p', { text: `Waiting to send: ${st.pending}. ${st.lastSync ? 'Last sync ' + new Date(st.lastSync).toLocaleTimeString('en-GB') : 'Not synced yet.'}` }), button('Sync now', { kind: 'ghost', block: true, onClick: async () => { const s = await sync.run(); toast(s.lastError ? 'No connection, try later.' : 'Synced'); repaint(); } })]) : null,
    suspect ? card([h('p', { class: 'warnline', text: 'Your phone clock looks wrong for these dates. Times on screen may be off.' })]) : null,
    camp.leaderPinHash ? h('div', { class: 'list' }, tile('users', 'Leader tools', 'Needs the leader PIN', go('leader'))) : null));
  scrollTo(0, scroll);
  return { destroy() { clearInterval(watch); el.replaceChildren(); } };
}

const ROUTES = { ...PAGES, ...LIFE_PAGES, ...OFFLINE_PAGES, home, games: lobby, map: mapPage, you, team: you, join: you, points: you, more, camp: more };
delete ROUTES['whats-next'];

// Which place on the map a page belongs to, shown above its title.
const PLACE_OF = { schedule: 'Main shelter', announcements: 'Main shelter', meals: 'Kitchen', dinner: 'Fire pit', people: 'Play area', hunt: 'Around camp', 'fire-words': 'Fire pit', letter: 'Fire pit', 'getting-there': 'Car park', packing: 'Tents', awards: 'Secondary shelter', rules: 'Camp', emergency: 'Help', places: 'Map', scan: 'No signal needed', share: 'No signal needed', leader: 'Leaders' };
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

// The first time the app opens on a phone, ask for a name. Skipping, or closing the sheet, is remembered.
async function askName(change = false) {
  if (!change && (me || await store.get('askedName', false))) return;
  const input = h('input', { class: 'input', placeholder: 'Your first name', 'aria-label': 'Your name', autocomplete: 'off', maxlength: '30', enterkeyhint: 'done', value: change ? me.name : '' });
  const msg = h('p', { class: 'warnline', role: 'alert' });
  const save = () => {
    const name = input.value.trim();
    if (!name) { msg.textContent = 'Type your name, or tap Skip.'; input.focus(); return false; }
    const cid = change ? me.cid : newId(ctx.now());
    ctx.setMe({ cid, name }).then(async () => {
      if (change) await store.set('players', (await players()).map((p) => (p.id === cid ? { id: cid, name } : p)));
      toast(change ? 'Name changed' : `Welcome, ${name}`); route();
    });
    return true;
  };
  const sh = sheet({
    title: 'What is your name?',
    body: h('div', { class: 'stack' }, h('p', { class: 'muted', text: 'The games and your You page use it. It is saved on this phone.' }), input, msg),
    actions: [{ label: 'Save', kind: 'sun block', onClick: save }, { label: change ? 'Cancel' : 'Skip', kind: 'ghost block' }],
    onClose: () => { store.set('askedName', true); },
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && save()) sh.close(); });
}
queue.then(() => askName());
if (ONLINE_ENABLED) { sync.run(); addEventListener('online', () => sync.run()); }
// Installed phones, iPhones especially, keep an open app for days. Look for a new version each time it is
// brought back, and switch to it as soon as that would not interrupt anything.
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  let had = !!navigator.serviceWorker.controller, stale = false;
  const swap = () => {
    const busy = /^#\/(play|wrapped|letter|fire-words|scan|share|leader|hunt|awards)/.test(location.hash) || document.querySelector('.sheet') || [...root.querySelectorAll('input:not([type=checkbox]), textarea')].some((x) => x.value) || /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '');
    if (stale && !busy) location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => { stale = had; had = true; swap(); });
  addEventListener('hashchange', swap);
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); swap(); });
  }).catch(() => {});
}
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
