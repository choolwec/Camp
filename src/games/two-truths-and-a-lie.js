import { h } from '../ui/components.js';
import { cardGame } from './_engine.js';

export default cardGame({
  id: 'two-truths-and-a-lie', title: 'Two Truths and a Lie', blurb: 'Fool the group, or spot the lie.', icon: '\u2461', content: ['party'], minPlayers: 3, turnBased: true,
  how: ['The player in the spotlight thinks of two true things and one lie, using the prompt.', 'They say all three. The group counts 3-2-1 and points to the one they think is the lie.', 'Score a point for fooling people, and a point for spotting the lie.'],
  items: (d) => d.party.twoTruths,
  timerSeconds: () => 60,
  render: (c, api) => h('div', { class: 'prompt' }, h('div', { class: 'eyebrow', text: 'Prompt' }), h('div', { class: 'text', text: c.scaffold }), h('div', { class: 'muted', text: `${api.player?.name || 'Player'}: you have 60 seconds to think.` })),
  hint: 'Avoid anything about illness, loss or private family matters.',
});
