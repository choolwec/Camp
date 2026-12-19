import { h } from '../ui/components.js';
import { cardGame } from './_engine.js';

export default cardGame({
  id: 'finish-the-sentence', title: 'Finish the Sentence', blurb: 'Complete it in the funniest way you can.', icon: '\u270D', content: ['party'], minPlayers: 3, turnBased: true,
  how: ['Read the start of the sentence aloud. Each person finishes it in turn, in under 30 seconds.', 'The group votes for the best one by pointing.', 'The winner earns a cheer.'],
  items: (d) => d.party.finish,
  timerSeconds: () => 30,
  render: (c, api) => h('div', { class: 'prompt' }, h('div', { class: 'eyebrow', text: `${api.player?.name || 'Player'} starts` }), h('div', { class: 'text', text: c.text })),
  hint: 'Keep it clean and kind. Never at someone else\'s expense.',
});
