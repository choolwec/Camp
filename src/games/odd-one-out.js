import { h, button, card, chip } from '../ui/components.js';
import { gameFrame, dealRoles, rulesCard, beep } from './_engine.js';

export default {
  id: 'odd-one-out', title: 'Odd One Out', blurb: 'Everyone knows the word except one person.', group: 'deduction', icon: '\uD83D\uDD75',
  minPlayers: 5, maxPlayers: 40, pass: true, content: ['words'],
  mount(root, ctx) {
    const f = gameFrame(root, ctx, 'Odd One Out', 'odd-one-out');
    (async () => {
      const { decks } = await ctx.content('words');
      const pool = decks.filter((d) => ['zambia', 'camp', 'animals', 'bible'].includes(d.id));
      let deck = pool[0];
      const setup = () => f.show(h('p', { class: 'muted', text: 'Everyone sees the same secret word, except one person who only sees the topic.' }),
        card([h('div', { class: 'eyebrow', text: 'Topic' }), h('div', { class: 'row' }, pool.map((d) => chip(d.name, { pressed: d === deck, onClick: () => { deck = d; setup(); } })))]),
        rulesCard(['Take the phone in turn to see your secret.', 'Then ask each other questions about the word, one at a time. Everyone must ask at least one.', 'Do not make it too obvious or the odd one will guess it. Vote after about six minutes.']),
        button('Deal', { kind: 'sun', big: true, block: true, onClick: deal }));
      const deal = () => {
        const word = ctx.rng.pick(deck.words);
        const odd = ctx.rng.int(ctx.players.length);
        dealRoles(f, ctx.players, (p, i) => (i === odd ? `You are the ODD ONE. The topic is: ${deck.name}.` : `The word is: ${word}`), () => discuss(word, ctx.players[odd]));
      };
      const discuss = (word, oddP) => {
        const t = f.timer({ seconds: 360, nowFn: ctx.now, onDone: () => beep(500, 440) });
        f.show(h('div', { class: 'eyebrow', text: 'Ask questions, then vote' }), t.el, button('Start timer', { kind: 'ghost', block: true, onClick: () => t.start() }),
          button('Time to vote', { kind: 'sun', block: true, onClick: () => reveal(word, oddP) }));
      };
      const reveal = (word, oddP) => f.show(card([h('div', { class: 'prompt' }, h('div', { class: 'eyebrow', text: 'The odd one was' }), h('div', { class: 'text', text: oddP.name }), h('div', { class: 'muted', text: `The word was: ${word}` }))]),
        button('Play again', { kind: 'sun', block: true, onClick: setup }), button('Finish game', { kind: 'ghost', block: true, onClick: () => ctx.back() }));
      setup();
    })();
    return { destroy() { f.destroy(); } };
  },
};
