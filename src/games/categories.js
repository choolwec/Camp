import { h, button, card } from '../ui/components.js';
import { gameFrame, rulesCard, seenDeck, beep } from './_engine.js';

const LETTERS = 'ABCDEFGHIJKLMNOPRSTUW'.split('');

export default {
  id: 'categories', title: 'Categories', blurb: 'One letter, eight categories, ninety seconds.', group: 'guess', icon: '\uD83D\uDCDD',
  minPlayers: 2, maxPlayers: 40, pass: false, content: ['party'],
  mount(root, ctx) {
    const f = gameFrame(root, ctx, 'Categories', 'categories');
    (async () => {
      const party = await ctx.content('party');
      const deck = await seenDeck(ctx, 'categories', party.categories);
      const round = () => {
        const letter = ctx.rng.pick(LETTERS);
        const cats = []; for (let i = 0; i < 8; i++) { const c = deck.draw() || (deck.reset(), deck.draw()); cats.push(c); }
        const t = f.timer({ seconds: 90, nowFn: ctx.now, onDone: () => beep(500, 440) });
        f.show(card([h('div', { class: 'prompt' }, h('div', { class: 'eyebrow', text: 'Your letter' }), h('div', { class: 'timer', style: 'font-size:5rem', text: letter }))]),
          card([h('ol', { style: 'margin:0;padding-left:1.3em' }, cats.map((c) => h('li', { text: c.text })))]), t.el,
          h('p', { class: 'muted', text: 'Write on paper. Only answers nobody else wrote score a point.' }),
          h('div', { class: 'row' }, button('Start', { kind: 'sun', onClick: () => t.start() }), button('New round', { kind: 'ghost', onClick: round }), button('Finish', { kind: 'ghost', onClick: () => ctx.back() })));
      };
      f.show(h('p', { class: 'muted', text: 'Everyone writes on paper while the phone keeps time.' }),
        rulesCard(['Agree house rules first: ignore "the" and "a", and settle arguments by a quick vote.', 'Write one answer per category that starts with the letter.', 'Score a point for each answer nobody else has. The phone only shows the letter and the clock.']),
        button('Start a round', { kind: 'sun', big: true, block: true, onClick: round }));
    })();
    return { destroy() { f.destroy(); } };
  },
};
