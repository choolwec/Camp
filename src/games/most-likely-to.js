import { h, button } from '../ui/components.js';
import { cardGame } from './_engine.js';

export default cardGame({
  id: 'most-likely-to', title: 'Most Likely To', blurb: 'Point at the person who fits best.', icon: '\u261D', content: ['party'], minPlayers: 3,
  how: ['Read the card. Everyone counts down 3, 2, 1 and points at the same time.', 'The person with the most fingers pointing at them tells the story, or can pass.', 'Keep it kind. It is teasing with love.'],
  items: (d) => d.party.mostLikely,
  render: (c) => {
    const count = h('div', { class: 'text', text: '' });
    const go = button('3-2-1 point!', { kind: 'ghost', onClick: () => {
      go.disabled = true; let n = 3; count.textContent = '3';
      const iv = setInterval(() => { n--; count.textContent = n > 0 ? String(n) : 'POINT!'; if (n <= 0) { clearInterval(iv); go.disabled = false; } }, 800);
    } });
    return h('div', { class: 'prompt' }, h('div', { class: 'eyebrow', text: 'Who is most likely to' }), h('div', { class: 'text' }, c.text + '?'), count, go);
  },
});
