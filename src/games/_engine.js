// Shared game helpers. Games import this and the ui, and nothing else except ctx.
import { h, button, card, screen, timer as makeTimer } from '../ui/components.js';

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
  return h('div', { class: 'card prompt' },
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
export function gameFrame(root, ctx, title) {
  const body = h('div', { class: 'stack' });
  const main = screen(title, { back: () => ctx.back() }, body);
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
      const f = gameFrame(root, ctx, def.title);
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
          f.show(
            player ? h('div', { class: 'eyebrow', text: `${player.name}'s turn` }) : null,
            card([body]),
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
