import { h, button, card } from '../ui/components.js';
import { gameFrame, turnOrder, rulesCard, beep, seenDeck } from './_engine.js';

export const fuseMs = (rng) => Math.floor(rng.range(15000, 45000));

export default {
  id: 'pass-the-bomb', title: 'Pass the Bomb', blurb: 'Answer fast and pass before it blows.', group: 'fast', icon: '\uD83D\uDCA3',
  minPlayers: 3, maxPlayers: 40, pass: true, content: ['party', 'truth-or-dare'],
  mount(root, ctx) {
    const f = gameFrame(root, ctx, 'Pass the Bomb', 'pass-the-bomb');
    let dead = false, iv = 0;
    (async () => {
      const party = await ctx.content('party');
      const td = await ctx.content('truth-or-dare');
      const cats = await seenDeck(ctx, 'pass-the-bomb', party.categories);
      const chill = ctx.rng.deck(td.cards.filter((c) => c.level === 'chill' && c.type === 'dare'));
      const order = turnOrder(ctx.players, ctx.rng);
      let shield = null;
      const start = () => {
        const cat = cats.draw() || (cats.reset(), cats.draw());
        const end = ctx.now() + fuseMs(ctx.rng);
        const who = h('div', { class: 'eyebrow' });
        const paint = () => { who.textContent = `${order.current().name} has the bomb`; };
        paint();
        const tick = h('div', { class: 'timer', text: '\uD83D\uDCA3' });
        f.show(who, card([h('div', { class: 'prompt' }, h('div', { class: 'eyebrow', text: 'Category' }), h('div', { class: 'text', text: cat.text }), h('div', { class: 'muted', text: 'Name one, then pass the phone.' }))]), tick,
          button('Passed!', { kind: 'sun', big: true, block: true, onClick: () => { order.advance(); paint(); beep(60, 660); } }));
        iv = setInterval(() => {
          if (dead) return clearInterval(iv);
          const left = end - ctx.now();
          if (left < 8000 && Math.floor(left / 400) % 2 === 0) beep(40, 990);
          if (left <= 0) { clearInterval(iv); boom(); }
        }, 200);
      };
      const boom = () => {
        beep(700, 220);
        const loser = order.current();
        const shielded = shield === loser.id;
        const dare = chill.draw();
        shield = shielded ? null : loser.id;
        f.show(card([h('div', { class: 'prompt' }, h('div', { class: 'text', text: '\uD83D\uDCA5 BOOM!' }), h('div', { class: 'eyebrow', text: loser.name }),
          shielded ? h('div', { class: 'muted', text: 'Saved by the shield from last time! No forfeit this round.' }) : h('div', { class: 'text', text: dare ? dare.text : 'Take a bow.' }), h('div', { class: 'muted', text: shielded ? '' : 'A gentle forfeit. Skip it if you would rather not.' }))]),
          button('Another round', { kind: 'sun', big: true, block: true, onClick: () => { order.advance(); start(); } }), button('Finish game', { kind: 'ghost', block: true, onClick: () => ctx.back() }));
      };
      f.show(h('p', { class: 'muted', text: 'A hidden fuse, a category, and one phone moving fast.' }),
        rulesCard(['Read the category. Name something that fits, then pass the phone on straight away.', 'The fuse is random, between 15 and 45 seconds. Whoever holds it when it blows takes a gentle forfeit.', 'Whoever lost last time is shielded if they lose again.', 'Hold the phone gently, or just say the name of the next player.']),
        button('Light the fuse', { kind: 'sun', big: true, block: true, onClick: start }));
    })();
    return { destroy() { dead = true; clearInterval(iv); f.destroy(); } };
  },
};
