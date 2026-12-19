import { h } from '../ui/components.js';
import { cardGame, pickTeam, awardPoints } from './_engine.js';

export default cardGame({
  id: 'team-challenge', title: 'Team Challenge Deck', blurb: 'A quick challenge for a whole team. No props needed.', group: 'team', icon: '\uD83E\uDD1D', content: ['prompts'], minPlayers: 2,
  how: ['Draw a card and read it to your team. Everyone has a role.', 'Do it within the time. Be creative, not just fast.', 'A leader decides if it was done well. Then tap Team completed to give the team its points.'],
  items: (d) => d.prompts.items.filter((x) => x.kind === 'team'),
  filter: null,
  timerSeconds: () => 300,
  render: (c) => h('div', { class: 'prompt' }, h('div', { class: 'eyebrow', text: 'Team challenge' }), h('div', { class: 'text', text: c.text }), h('div', { class: 'muted', text: 'Give everyone a part, and keep it safe. A leader can swap any card.' })),
  buttons: (api) => [{ label: 'Team completed', onClick: (a, c) => pickTeam(api.ctx, 'Which team did it?', (t) => api.ctx.award({ team: t.id, who: null, pts: 10, reason: 'Team challenge', ref: 'team-challenge', cat: 'challenge' })) }],
});
