import { h, button } from '../ui/components.js';
import { cardGame } from './_engine.js';

export default cardGame({
  id: 'never-have-i-ever', title: 'Never Have I Ever', blurb: 'Fingers down if you have.', icon: '\u270B', content: ['party'], minPlayers: 3,
  how: ['Everyone holds up five fingers.', 'Read the card. If you have done it, put one finger down.', 'Saying "I would rather not say" is always fine. Someone with a finger down can tell the story if they want to.'],
  items: (d) => d.party.never,
  render: (c) => {
    const story = h('p', { class: 'muted', text: '', hidden: true });
    const more = button('Any stories?', { kind: 'ghost', onClick: () => { story.hidden = false; story.textContent = 'Anyone with a finger down can tell the story. Only if they want to.'; } });
    return h('div', { class: 'prompt' }, h('span', { class: 'chip', text: c.theme }), h('div', { class: 'text', text: c.text }), more, story);
  },
});
