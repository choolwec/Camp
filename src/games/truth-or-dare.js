import { h, button, card, levelPill, chip, toast } from '../ui/components.js';
import { LEVELS, gameFrame, seenDeck, turnOrder, passScreen, awardPoints, rulesCard } from './_engine.js';

const POINTS = { chill: 2, spicy: 4, bold: 6, wild: 8 };

// Pure game rules, so they can be tested without a screen.
export function todLogic({ cards, rng, seen = new Set(), maxLevel = 'wild', passesPerPlayer = 2, usedPasses = {} }) {
  const deck = rng.deck(cards, { seen });
  const maxIdx = Math.max(0, LEVELS.indexOf(maxLevel));
  const st = { level: 'chill', used: { ...usedPasses } };
  const logic = {
    get level() { return st.level; },
    levels: () => LEVELS.slice(0, maxIdx + 1),
    setLevel(l) { const i = LEVELS.indexOf(l); if (i < 0 || i > maxIdx) return false; st.level = l; return true; },
    draw(type) {
      const t = type === 'surprise' ? (rng.chance(0.55) ? 'truth' : 'dare') : type;
      return deck.draw((c) => c.level === st.level && c.type === t) || deck.draw((c) => c.level === st.level);
    },
    swapForChill(type) { return deck.draw((c) => c.level === 'chill' && c.type === type) || deck.draw((c) => c.level === 'chill'); },
    passesLeft: (pid) => Math.max(0, passesPerPlayer - (st.used[pid] || 0)),
    pass(pid) { if (logic.passesLeft(pid) <= 0) return false; st.used[pid] = (st.used[pid] || 0) + 1; return true; },
    points: (c) => POINTS[c.level] || 0,
    usedPasses: () => ({ ...st.used }),
    remaining: () => deck.remaining((c) => c.level === st.level),
  };
  return logic;
}

export default {
  id: 'truth-or-dare', title: 'Truth or Dare', blurb: 'Four levels, always skippable, never repeats.', group: 'cards', icon: '\u2753',
  minPlayers: 2, maxPlayers: 40, pass: true, content: ['truth-or-dare'],
  mount(root, ctx) {
    const f = gameFrame(root, ctx, 'Truth or Dare');
    let dead = false;
    (async () => {
      const data = await ctx.content('truth-or-dare');
      const day = new Date(ctx.now()).toISOString().slice(0, 10);
      const passKey = `tod:passes:${day}`;
      const seenKey = 'seen:truth-or-dare';
      const seen = new Set(await ctx.store.get(seenKey, []));
      const logic = todLogic({ cards: data.cards, rng: ctx.rng, seen, maxLevel: ctx.settings?.maxLevel || 'wild', usedPasses: await ctx.store.get(passKey, {}) });
      const save = () => { ctx.store.set(seenKey, [...seen]); ctx.store.set(passKey, logic.usedPasses()); };
      const order = turnOrder(ctx.players, ctx.rng);
      const lv = (id) => data.levels.find((l) => l.id === id);

      const levelPicker = (onChange) => {
        const row = h('div', { class: 'row' });
        const paint = () => { row.replaceChildren(...logic.levels().map((id) => chip(`${lv(id).name}`, { pressed: logic.level === id, onClick: () => { logic.setLevel(id); onChange?.(); paint(); } }))); };
        paint(); return row;
      };

      const blurb = h('p', { class: 'muted', text: lv('chill').blurb });
      const setup = () => f.show(
        h('p', { class: 'muted', text: 'Choose where to start. You can raise the level at any time.' }),
        card([h('div', { class: 'eyebrow', text: 'Starting level' }), levelPicker(() => { blurb.textContent = lv(logic.level).blurb; }), blurb]),
        rulesCard(['Take turns. The person on the spot chooses Truth, Dare or Surprise me.', 'Every card can be skipped. You have two Passes a day, and a Pass lets you pick a new card at the same level.', 'Out of Passes? You can still swap for a Chill card. Nobody is ever forced.', 'Points go to your team when you finish a card.']),
        button('Start', { kind: 'sun', big: true, block: true, onClick: () => f.show(passScreen({ to: order.current(), onReady: turn })) }));

      const turn = () => {
        if (dead) return;
        const p = order.current();
        f.show(
          h('div', { class: 'eyebrow', text: `${p.name}'s turn` }),
          card([h('div', { class: 'row' }, levelPill(logic.level, lv(logic.level).name), h('span', { class: 'muted', text: `${logic.passesLeft(p.id)} Pass${logic.passesLeft(p.id) === 1 ? '' : 'es'} left today` })), h('div', { class: 'eyebrow', style: 'margin-top:10px', text: 'Level' }), levelPicker(turn)]),
          h('div', { class: 'grid2' }, button('Truth', { big: true, onClick: () => show(p, 'truth') }), button('Dare', { big: true, onClick: () => show(p, 'dare') })),
          button('Surprise me', { kind: 'sun', block: true, onClick: () => show(p, 'surprise') }),
          button('Finish game', { kind: 'ghost', block: true, onClick: () => ctx.back() }));
      };

      const show = (p, type, card0 = null) => {
        const c = card0 || logic.draw(type);
        save();
        if (!c) return f.show(card([h('h3', { text: 'No more cards at this level' }), h('p', { class: 'muted', text: 'Try a different level.' })]), button('Choose another level', { block: true, onClick: turn }));
        const passesLeft = logic.passesLeft(p.id);
        f.show(
          h('div', { class: 'eyebrow', text: `${p.name}, ${c.type}` }),
          card([h('div', { class: 'prompt' }, levelPill(c.level, lv(c.level).name), h('div', { class: 'text', text: c.text }), c.group ? h('div', { class: 'muted', text: 'Everyone answers this one.' }) : null)]),
          h('div', { class: 'row' },
            button(`Done +${logic.points(c)}`, { kind: 'sun', onClick: () => { awardPoints(ctx, p, logic.points(c), 'Truth or Dare', 'truth-or-dare'); toast('Nice one!'); finishTurn(); } }),
            button(passesLeft ? `Pass (${passesLeft} left)` : 'Pass', { kind: 'ghost', disabled: !passesLeft, onClick: () => { if (logic.pass(p.id)) { save(); show(p, c.type); } } }),
            button('Swap for a Chill card', { kind: 'ghost', onClick: () => { const s = logic.swapForChill(c.type); save(); show(p, c.type, s); } })));
      };
      const finishTurn = () => { const to = order.advance(); f.show(passScreen({ to, onReady: turn })); };
      setup();
    })().catch((e) => f.show(card([h('h3', { text: 'Something went wrong' }), h('p', { class: 'muted', text: String(e.message || e) })])));
    return { destroy() { dead = true; f.destroy(); } };
  },
};
