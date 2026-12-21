import { h } from '../ui/components.js';
import { cardGame } from './_engine.js';

export default cardGame({
  id: 'group-challenge', title: 'Group Challenge Deck', blurb: 'A quick challenge for the whole group. No props needed.', group: 'group', icon: '\uD83E\uDD1D', content: ['prompts'], minPlayers: 2,
  how: ['Draw a card and read it to the group. Everyone has a role.', 'Do it within the time. Be creative, not just fast.'],
  items: (d) => d.prompts.items.filter((x) => x.kind === 'group'),
  filter: null,
  timerSeconds: () => 300,
  render: (c) => h('div', { class: 'prompt' }, h('div', { class: 'eyebrow', text: 'Group challenge' }), h('div', { class: 'text', text: c.text }), h('div', { class: 'muted', text: 'Give everyone a part, and keep it safe. A leader can swap any card.' })),
});
