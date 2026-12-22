import { h, button, card } from '../ui/components.js';
import { gameFrame, turnOrder, passScreen, rulesCard, seenDeck } from './_engine.js';

// Pure: which turns get a twist card.
export const twistTurns = (total, every = 4) => Array.from({ length: total }, (_, i) => i).filter((i) => i > 0 && i % every === 0);

export default {
  id: 'story-chain', title: 'Story Chain', blurb: 'One sentence each. Nobody sees the whole story until the end.', group: 'brain', icon: '\uD83D\uDCDC',
  minPlayers: 3, maxPlayers: 40, pass: true, content: ['party'],
  mount(root, ctx) {
    const f = gameFrame(root, ctx, 'Story Chain', 'story-chain');
    (async () => {
      const party = await ctx.content('party');
      const twists = await seenDeck(ctx, 'story-chain', party.twists);
      const order = turnOrder(ctx.players, ctx.rng);
      const total = Math.min(ctx.players.length * 2, 12);
      const twistAt = new Set(twistTurns(total));
      const lines = [];
      const turn = () => {
        const i = lines.length;
        if (i >= total) return end();
        const p = order.current();
        const last = lines[i - 1];
        const tw = twistAt.has(i) ? twists.draw() || (twists.reset(), twists.draw()) : null;
        const box = h('textarea', { rows: 3, maxlength: 140, placeholder: i === 0 ? 'Once upon a time ...' : 'And then ...', style: 'width:100%;font:inherit;padding:12px;border-radius:12px;border:2px solid var(--border);background:var(--surface);color:var(--fg)' });
        f.show(h('div', { class: 'eyebrow', text: `${p.name}, sentence ${i + 1} of ${total}` }),
          last ? card([h('div', { class: 'eyebrow', text: 'The sentence before yours' }), h('p', { text: last })]) : null,
          tw ? card([h('div', { class: 'eyebrow', text: 'Twist' }), h('p', { class: 'em', text: tw.text })]) : null, box,
          h('div', { class: 'row' }, button('Done', { kind: 'sun', onClick: () => { lines.push(box.value.trim() || '...'); const to = order.advance(); f.show(passScreen({ to, onReady: turn })); } }), button('Pass', { kind: 'ghost', onClick: () => { lines.push('...'); const to = order.advance(); f.show(passScreen({ to, onReady: turn })); } })));
      };
      const end = () => f.show(card([h('div', { class: 'eyebrow', text: 'The whole story' }), h('p', { style: 'font:1.1rem var(--font-display)', text: lines.join(' ') })]),
        h('p', { class: 'muted', text: 'Read it out loud, then vote for the best moment.' }), button('Write another', { kind: 'sun', block: true, onClick: () => { lines.length = 0; turn(); } }), button('Finish game', { kind: 'ghost', block: true, onClick: () => ctx.back() }));
      f.show(h('p', { class: 'muted', text: 'Write one sentence, pass the phone, and the next person only sees your sentence.' }), rulesCard(['Keep it short and funny.', 'Every few turns a twist card changes the story.', 'Keep it clean and kind.']), button('Start the story', { kind: 'sun', big: true, block: true, onClick: () => f.show(passScreen({ to: order.current(), onReady: turn })) }));
    })();
    return { destroy() { f.destroy(); } };
  },
};
