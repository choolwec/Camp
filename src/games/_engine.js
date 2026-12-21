// Shared game helpers. Games import this and the ui, and nothing else except ctx.
import { h, button, card, screen, timer as makeTimer } from '../ui/components.js';
import { gameArt, artColour } from '../ui/art.js';
import { swipe, haptic } from '../ui/motion.js';

export const LEVELS = ['chill', 'spicy', 'bold', 'wild'];

// Round-robin over players, shuffled once. Players can leave mid-game.
export function turnOrder(players, rng) {
  let order = rng ? rng.shuffle(players) : players.slice();
  let i = 0, rounds = 0;
  const cur = () => order[((i % order.length) + order.length) % order.length];
  return {
    current: () => (order.length ? cur() : null),
    peek: () => (order.length ? order[(i + 1) % order.length] : null),
    advance() { i++; if (order.length && i % order.length === 0) rounds++; return order.length ? cur() : null; },
    remove(id) { const at = order.findIndex((p) => p.id === id); if (at < 0) return; order.splice(at, 1); if (at < i) i--; },
    all: () => order.slice(),
    size: () => order.length,
    rounds: () => rounds,
  };
}

// A deck that never repeats a card across the whole camp: the seen list is saved after every draw.
export async function seenDeck(ctx, gameId, items, key = 'id') {
  const storeKey = `seen:${gameId}`;
  const seen = new Set(await ctx.store.get(storeKey, []));
  const deck = ctx.rng.deck(items, { seen, key });
  const save = () => ctx.store.set(storeKey, [...seen]);
  return {
    draw(filter) { const c = deck.draw(filter); if (c) save(); return c; },
    remaining: (f) => deck.remaining(f),
    total: items.length,
    reset() { deck.reset(); save(); },
  };
}

// "Pass the phone to ..." screen. Calls onReady when the next player taps Ready.
export function passScreen({ to, text, onReady }) {
  const hue = (str) => { let n = 0; for (const c of String(str || '')) n = (n * 31 + c.charCodeAt(0)) % 360; return n; };
  return h('div', { class: 'card prompt passto' },
    to ? h('span', { class: 'avatar huge', style: `--h:${hue(to.name)}`, text: (String(to.name).trim()[0] || '?').toUpperCase() }) : null,
    h('div', { class: 'eyebrow', text: 'Pass the phone' }),
    h('div', { class: 'text' }, to ? h('span', {}, 'To ', h('em', { text: to.name })) : text),
    to?.teamName ? h('div', { class: 'muted', text: `${to.teamSymbol || ''} ${to.teamName}`.trim() }) : null,
    button('Ready', { kind: 'sun', big: true, block: true, onClick: onReady }));
}

export function awardPoints(ctx, player, pts, reason, ref, cat = 'game') {
  if (!player?.teamId || !pts) return null;
  return ctx.award({ team: player.teamId, who: player.name, pts, reason, ref, cat });
}

// The frame every game lives in. Returns {body, show(node), timers, destroy}.
export function gameFrame(root, ctx, title, id) {
  const body = h('div', { class: 'stack gamebody' });
  const main = screen(title, { back: () => ctx.back() }, body);
  main.classList.add('game');
  if (id) { main.style.setProperty('--game', artColour(id)); main.querySelector('.screenhead').prepend(h('span', { class: 'emblem', style: `view-transition-name:g-${id}`, html: gameArt(id) })); }
  root.replaceChildren(main);
  const timers = [];
  return {
    body,
    show(...nodes) { body.replaceChildren(...nodes.flat().filter(Boolean)); },
    timer(opts) { const t = makeTimer(opts); timers.push(t); return t; },
    destroy() { timers.forEach((t) => t.reset()); root.replaceChildren(); },
  };
}

export function timerBlock(t, { startLabel = 'Start timer' } = {}) {
  const go = button(startLabel, { kind: 'ghost', onClick: () => { if (t.running()) { t.pause(); go.textContent = 'Resume'; } else { t.start(); go.textContent = 'Pause'; } } });
  return h('div', { class: 'stack' }, t.el, go);
}

export const rulesCard = (how = []) => card([h('div', { class: 'eyebrow', text: 'How it works' }), h('ul', { style: 'margin:0;padding-left:1.1em' }, how.map((x) => h('li', { text: x })))]);

// A game made of cards drawn from a deck, optionally taking turns around the group.
// def: {id,title,blurb,group,content,minPlayers,items(data),how[],turnBased,timerSeconds(card),points,render(card,api),buttons?(api),nextLabel}
export function cardGame(def) {
  return {
    id: def.id, title: def.title, blurb: def.blurb, group: def.group || 'cards', icon: def.icon || '\u2756',
    minPlayers: def.minPlayers ?? 2, maxPlayers: 40, pass: true, content: def.content,
    mount(root, ctx) {
      const f = gameFrame(root, ctx, def.title, def.id);
      let dead = false;
      (async () => {
        const data = Object.fromEntries(await Promise.all(def.content.map(async (n) => [n, await ctx.content(n)])));
        const deck = await seenDeck(ctx, def.id, def.items(data));
        const order = def.turnBased ? turnOrder(ctx.players, ctx.rng) : null;
        let played = 0;
        const intro = () => f.show(h('p', { class: 'muted', text: def.blurb }), rulesCard(def.how), button('Start', { kind: 'sun', big: true, block: true, onClick: next }));
        const finish = (msg) => f.show(card([h('h2', { text: msg }), h('p', { class: 'muted', text: `${played} played.` })]),
          button('Shuffle everything and keep going', { kind: 'ghost', block: true, onClick: () => { deck.reset(); next(); } }), button('Back to games', { block: true, onClick: () => ctx.back() }));
        const draw = () => {
          if (dead) return;
          const c = deck.draw(def.filter ? def.filter(data) : null);
          if (!c) return finish('That is every card!');
          played++;
          const player = order?.current() || null;
          const api = {
            ctx, player, deck, advance: () => order?.advance(), next,
            timer: (opts) => f.timer(opts), timerBlock,
          };
          const body = def.render(c, api);
          const secs = def.timerSeconds?.(c);
          const t = secs ? f.timer({ seconds: secs, nowFn: ctx.now }) : null;
          const extras = (def.buttons?.(api) || []).map((b) => button(b.label, { kind: 'ghost', onClick: () => b.onClick(api, c) }));
          const face = card([body]);
          swipe(face, { onLeft: () => draw(), onRight: () => { if (def.points) awardPoints(ctx, player, def.points, def.title, def.id); done(); } });
          f.show(
            player ? h('div', { class: 'eyebrow', text: `${player.name}'s turn` }) : null,
            face,
            h('p', { class: 'swipehint', text: def.points ? `Swipe right for done, left to skip` : 'Swipe the card for the next one' }),
            t ? timerBlock(t) : null,
            def.hint ? h('p', { class: 'muted', text: def.hint }) : null,
            h('div', { class: 'row' },
              def.points ? button(`Done +${def.points}`, { kind: 'sun', onClick: () => { awardPoints(ctx, player, def.points, def.title, def.id); done(); } }) : null,
              button(def.nextLabel || 'Next', { kind: def.points ? 'ghost' : 'sun', onClick: done }),
              button('Skip', { kind: 'ghost', onClick: () => draw() }), ...extras));
        };
        const done = () => {
          if (!order) return draw();
          const to = order.advance();
          f.show(passScreen({ to, onReady: draw }));
        };
        const next = () => { if (order) f.show(passScreen({ to: order.current(), onReady: draw })); else draw(); };
        intro();
      })().catch((e) => { f.show(card([h('h3', { text: 'Something went wrong' }), h('p', { class: 'muted', text: String(e.message || e) })])); });
      return { destroy() { dead = true; f.destroy(); } };
    },
  };
}

// ---- Added in M5 ----
import { holdToReveal, sheet } from '../ui/components.js';

export function beep(ms = 200, freq = 880) {
  try {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    beep.ac ||= new AC();
    const o = beep.ac.createOscillator(), g = beep.ac.createGain();
    o.frequency.value = freq; g.gain.value = 0.15; o.connect(g); g.connect(beep.ac.destination);
    o.start(); o.stop(beep.ac.currentTime + ms / 1000);
  } catch { /* sound is a bonus */ }
  try { globalThis.navigator?.vibrate?.(ms); } catch { /* ignore */ }
}

// Each player in turn takes the phone and holds to see their secret. onDone runs after the last one.
export function dealRoles(f, players, secretFor, onDone, { label = 'Your secret' } = {}) {
  let i = 0;
  const one = () => {
    if (i >= players.length) return onDone();
    const p = players[i];
    f.show(passScreen({ to: p, onReady: () => {
      f.show(h('div', { class: 'eyebrow', text: p.name }), holdToReveal({ secret: () => secretFor(p, i), hint: `Hold to see ${label.toLowerCase()}` }),
        h('p', { class: 'muted', text: 'It hides again after three seconds. Do not show anyone.' }),
        button('I have seen it', { kind: 'sun', block: true, onClick: () => { i++; one(); } }));
    } }));
  };
  one();
}

// Pick one of the camp's teams, for games that score a whole team.
export function pickTeam(ctx, title, onPick) {
  const s = sheet({ title, body: h('div', { class: 'stack' }, (ctx.teams || []).map((t) => button(`${t.symbol} ${t.name}`, { kind: 'ghost', block: true, onClick: () => { onPick(t); s.close(); } }))) });
  return s;
}

// Heads Up and charades style rounds over a word deck. One phone, a friend taps Got it or Pass.
export function wordRound(def) {
  return {
    id: def.id, title: def.title, blurb: def.blurb, group: 'guess', icon: def.icon || '\u2753', minPlayers: 2, maxPlayers: 40, pass: true, content: ['words'],
    mount(root, ctx) {
      const f = gameFrame(root, ctx, def.title, def.id);
      let dead = false;
      (async () => {
        const { decks } = await ctx.content('words');
        const mine = decks.filter((d) => def.decks.includes(d.id));
        let chosen = mine[0];
        const order = turnOrder(ctx.players, ctx.rng);
        const decksSeen = {};
        const setup = () => f.show(h('p', { class: 'muted', text: def.blurb }),
          mine.length > 1 ? card([h('div', { class: 'eyebrow', text: 'Deck' }), h('div', { class: 'row' }, mine.map((d) => chip(d.name, { pressed: d === chosen, onClick: (e) => { chosen = d; setup(); } })))]) : null,
          rulesCard(def.how), button('Start', { kind: 'sun', big: true, block: true, onClick: next }));
        const next = () => f.show(passScreen({ to: order.current(), onReady: ready }));
        const ready = () => {
          const p = order.current();
          f.show(card([h('div', { class: 'prompt' }, h('div', { class: 'eyebrow', text: def.role(p) }), h('div', { class: 'text', text: def.prep }))]), button('Go', { kind: 'sun', big: true, block: true, onClick: () => countdown(p) }));
        };
        const countdown = (p) => {
          let n = 3; const t = h('div', { class: 'timer', text: '3' }); f.show(t);
          const iv = setInterval(() => { n--; if (n <= 0) { clearInterval(iv); play(p); } else t.textContent = String(n); }, 700);
        };
        const play = (p) => {
          if (dead) return;
          const deck = (decksSeen[chosen.id] ||= ctx.rng.deck(chosen.words.map((w) => ({ id: w, w })), {}));
          let got = 0, passed = 0, word = deck.draw();
          const wordEl = h('div', { class: 'text', text: word?.w || '' });
          const score = h('div', { class: 'muted', text: 'Got it: 0' });
          const t = f.timer({ seconds: def.seconds || 60, nowFn: ctx.now, onDone: () => { beep(500, 440); finish(p, got, passed); } });
          const draw = () => { word = deck.draw() || (deck.reset(), deck.draw()); wordEl.textContent = word.w; };
          f.show(t.el, card([h('div', { class: 'prompt' }, wordEl)]), score,
            h('div', { class: 'grid2' },
              button('Got it', { kind: 'sun', big: true, onClick: () => { got++; score.textContent = `Got it: ${got}`; draw(); } }),
              button('Pass', { kind: 'ghost', big: true, onClick: () => { passed++; draw(); } })),
            button('End round', { kind: 'ghost', block: true, onClick: () => { t.pause(); finish(p, got, passed); } }));
          t.start();
        };
        const finish = (p, got, passed) => {
          if (dead) return;
          const pts = Math.min(got, 10);
          if (pts) awardPoints(ctx, p, pts, def.title, def.id);
          f.show(card([h('h2', { text: `${p.name} got ${got}` }), h('p', { class: 'muted', text: `${passed} passed.${pts && p.teamName ? ` ${p.teamName} earns ${pts}.` : ''}` })]),
            button('Next player', { kind: 'sun', big: true, block: true, onClick: () => { order.advance(); next(); } }), button('Finish game', { kind: 'ghost', block: true, onClick: () => ctx.back() }));
        };
        setup();
      })().catch((e) => f.show(card([h('h3', { text: 'Something went wrong' }), h('p', { class: 'muted', text: String(e.message || e) })])));
      return { destroy() { dead = true; f.destroy(); } };
    },
  };
}
import { chip } from '../ui/components.js';
