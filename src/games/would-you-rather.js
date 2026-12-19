import { h } from '../ui/components.js';
import { cardGame } from './_engine.js';

export default cardGame({
  id: 'would-you-rather', title: 'Would You Rather', blurb: 'Pick a side and defend it.', icon: '\u2696', content: ['party'], minPlayers: 2,
  how: ['Read the card aloud.', 'Everyone moves to a side, or points to A or B.', 'The smaller group speaks first and gets about a minute to make their case.'],
  items: (d) => d.party.wyr,
  render: (c) => h('div', { class: 'prompt' },
    h('div', { class: 'eyebrow', text: 'Would you rather' }),
    h('div', { class: 'text' }, h('em', { text: 'A  ' }), c.a), h('div', { class: 'muted', text: 'or' }), h('div', { class: 'text' }, h('em', { text: 'B  ' }), c.b)),
  hint: 'Nobody has to explain if they would rather not.',
});
