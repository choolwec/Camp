import { h, button, card, chip, progress } from '../ui/components.js';
import { gameFrame, turnOrder, passScreen, rulesCard, seenDeck, beep } from './_engine.js';

export default {
  id: 'quiz', title: 'Bible and Zambia Quiz', blurb: 'Pass the phone and answer in turn. Questions never repeat.', group: 'brain', icon: '\uD83D\uDCD6',
  minPlayers: 1, maxPlayers: 40, pass: true, content: ['quiz'],
  mount(root, ctx) {
    const f = gameFrame(root, ctx, 'Bible and Zambia Quiz', 'quiz');
    (async () => {
      const data = await ctx.content('quiz');
      let deckSel = 'bible', tierSel = 0;
      const order = turnOrder(ctx.players, ctx.rng);
      const setup = () => f.show(h('p', { class: 'muted', text: 'Up to ten questions a round.' }),
        card([h('div', { class: 'eyebrow', text: 'Topic' }), h('div', { class: 'row' }, [['bible', 'Bible'], ['zambia', 'Zambia'], ['both', 'Mixed']].map(([id, n]) => chip(n, { pressed: deckSel === id, onClick: () => { deckSel = id; setup(); } }))),
          h('div', { class: 'eyebrow', style: 'margin-top:12px', text: 'Difficulty' }), h('div', { class: 'row' }, [[0, 'Any'], [1, 'Easy'], [2, 'Medium'], [3, 'Hard']].map(([id, n]) => chip(n, { pressed: tierSel === id, onClick: () => { tierSel = id; setup(); } })))]),
        rulesCard(['Read the question aloud and pick an answer. Stuck? Tap Ask the group for 20 seconds of help.', 'A leader checks any answer that is disputed.']),
        button('Start', { kind: 'sun', big: true, block: true, onClick: begin }));
      const begin = async () => {
        const items = data.questions.filter((q) => (deckSel === 'both' || q.deck === deckSel) && (!tierSel || q.tier === tierSel));
        const deck = await seenDeck(ctx, `quiz-${deckSel}-${tierSel}`, items);
        // A round never repeats a question, so a short set gives a short round. Once every question has been
        // asked, they all come back.
        const length = Math.min(10, items.length);
        if (deck.remaining() < length) deck.reset();
        const draw = () => deck.draw();
        let asked = 0, right = 0;
        const ask = () => {
          const q = asked < length ? draw() : null;
          if (!q) return summary();
          asked++;
          const p = order.current();
          const opts = ctx.rng.shuffle(q.options.map((o, i) => ({ o, i })));
          f.show(progress((asked / length) * 100), h('div', { class: 'eyebrow', text: `${p.name}, question ${asked} of ${length}` }),
            card([h('div', { class: 'prompt' }, h('div', { class: 'text', text: q.q }))]),
            h('div', { class: 'stack' }, opts.map(({ o, i }) => button(o, { kind: 'ghost', block: true, onClick: () => answer(q, p, i) }))),
            button('Ask the group (20 seconds)', { kind: 'ghost', block: true, onClick: (e) => { e.currentTarget.disabled = true; const t = f.timer({ seconds: 20, nowFn: ctx.now, onDone: () => beep(300, 440) }); f.body.append(t.el); t.start(); } }));
        };
        const answer = (q, p, i) => {
          const ok = i === q.answer;
          if (ok) right++;
          f.show(card([h('div', { class: 'prompt' }, h('div', { class: 'text', text: ok ? 'Correct!' : 'Not quite' }), h('div', { class: 'muted', text: `Answer: ${q.options[q.answer]}${q.ref ? ` (${q.ref})` : ''}` }))]),
            button('Next', { kind: 'sun', big: true, block: true, onClick: () => { const to = order.advance(); f.show(passScreen({ to, onReady: ask })); } }));
        };
        const summary = () => f.show(card([h('h2', { text: `${right} of ${asked} right` }), h('p', { class: 'muted', text: 'Well played.' })]), button('Another round', { kind: 'sun', block: true, onClick: begin }), button('Finish game', { kind: 'ghost', block: true, onClick: () => ctx.back() }));
        f.show(passScreen({ to: order.current(), onReady: ask }));
      };
      setup();
    })();
    return { destroy() { f.destroy(); } };
  },
};
