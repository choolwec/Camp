import { h, button, card, chip, progress } from '../ui/components.js';
import { gameFrame, turnOrder, passScreen, awardPoints, rulesCard, seenDeck, beep } from './_engine.js';

const TIER_PTS = { 1: 2, 2: 4, 3: 6 };

export default {
  id: 'quiz', title: 'Bible and Zambia Quiz', blurb: 'Pass the phone and answer in turn. Questions never repeat.', group: 'brain', icon: '\uD83D\uDCD6',
  minPlayers: 1, maxPlayers: 40, pass: true, content: ['quiz'],
  mount(root, ctx) {
    const f = gameFrame(root, ctx, 'Bible and Zambia Quiz', 'quiz');
    (async () => {
      const data = await ctx.content('quiz');
      let deckSel = 'bible', tierSel = 0;
      const order = turnOrder(ctx.players, ctx.rng);
      const setup = () => f.show(h('p', { class: 'muted', text: 'Ten questions a round. Harder questions score more.' }),
        card([h('div', { class: 'eyebrow', text: 'Topic' }), h('div', { class: 'row' }, [['bible', 'Bible'], ['zambia', 'Zambia'], ['both', 'Mixed']].map(([id, n]) => chip(n, { pressed: deckSel === id, onClick: () => { deckSel = id; setup(); } }))),
          h('div', { class: 'eyebrow', style: 'margin-top:12px', text: 'Difficulty' }), h('div', { class: 'row' }, [[0, 'Any'], [1, 'Easy'], [2, 'Medium'], [3, 'Hard']].map(([id, n]) => chip(n, { pressed: tierSel === id, onClick: () => { tierSel = id; setup(); } })))]),
        rulesCard(['Read the question aloud and pick an answer. Stuck? Tap Ask the team for 20 seconds of help.', 'Easy is 2 points, medium 4, hard 6 for your team.', 'A leader checks any answer that is disputed.']),
        button('Start', { kind: 'sun', big: true, block: true, onClick: begin }));
      const begin = async () => {
        const items = data.questions.filter((q) => (deckSel === 'both' || q.deck === deckSel) && (!tierSel || q.tier === tierSel));
        const deck = await seenDeck(ctx, `quiz-${deckSel}-${tierSel}`, items);
        let asked = 0, right = 0;
        const ask = () => {
          const q = asked < 10 ? deck.draw() : null;
          if (!q) return summary();
          asked++;
          const p = order.current();
          const opts = q.options.map((o, i) => ({ o, i }));
          f.show(progress(asked * 10), h('div', { class: 'eyebrow', text: `${p.name}, question ${asked} of 10` }),
            card([h('div', { class: 'prompt' }, h('div', { class: 'text', text: q.q }))]),
            h('div', { class: 'stack' }, opts.map(({ o, i }) => button(o, { kind: 'ghost', block: true, onClick: () => answer(q, p, i) }))),
            button('Ask the team (20 seconds)', { kind: 'ghost', block: true, onClick: () => { const t = f.timer({ seconds: 20, nowFn: ctx.now, onDone: () => beep(300, 440) }); f.body.append(t.el); t.start(); } }));
        };
        const answer = (q, p, i) => {
          const ok = i === q.answer;
          if (ok) { right++; awardPoints(ctx, p, TIER_PTS[q.tier], 'Quiz', 'quiz'); }
          f.show(card([h('div', { class: 'prompt' }, h('div', { class: 'text', text: ok ? 'Correct!' : 'Not quite' }), h('div', { class: 'muted', text: `Answer: ${q.options[q.answer]}${q.ref ? ` (${q.ref})` : ''}` }), ok && p.teamName ? h('div', { class: 'muted', text: `${p.teamName} +${TIER_PTS[q.tier]}` }) : null)]),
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
