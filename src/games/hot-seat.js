import { h } from '../ui/components.js';
import { cardGame } from './_engine.js';

export default cardGame({
  id: 'hot-seat', title: 'Hot Seat', blurb: 'One person, a friendly spotlight.', icon: '\u2615', content: ['party'], minPlayers: 3, turnBased: true,
  how: ['The person in the hot seat answers the question they are given.', 'Use Skip as often as you like, no questions asked.', 'About a minute or two each, then the phone moves to the next person.'],
  items: (d) => d.party.hotSeat,
  timerSeconds: () => 90,
  render: (c, api) => h('div', { class: 'prompt' }, h('div', { class: 'eyebrow', text: `${api.player?.name || 'Player'}, your question` }), h('div', { class: 'text', text: c.text })),
});
