import { h, button, card, timer } from '../ui/components.js';
import { gameFrame, dealRoles, rulesCard, beep } from './_engine.js';

// Pure: how many of each role for n players, shuffled. Everyone gets something to do.
export function wolvesRoles(n, rng) {
  const wolves = n <= 6 ? 1 : n <= 9 ? 2 : 3;
  const roles = [...Array(wolves).fill('Wolf')];
  roles.push('Seer'); if (n >= 6) roles.push('Doctor');
  while (roles.length < n) roles.push('Villager');
  return rng.shuffle(roles.slice(0, n));
}
export const ROLE_TEXT = {
  Wolf: 'You are a WOLF. At night, quietly choose someone to catch. By day, blend in.',
  Seer: 'You are the SEER. Each night, the narrator tells you whether one person is a wolf.',
  Doctor: 'You are the DOCTOR. Each night, pick one person to protect from the wolves.',
  Villager: 'You are a VILLAGER. Find the wolves by talking, and vote carefully.',
};
const NARRATION = [
  ['Night falls', 'Everyone closes their eyes and keeps quiet.'],
  ['Wolves wake', 'Wolves open their eyes and silently point at the person to catch. Then they close their eyes.'],
  ['Doctor wakes', 'The doctor points at someone to protect, then closes their eyes. (Skip with fewer than 6 players.)'],
  ['Seer wakes', 'The seer points at someone. The narrator shows a thumbs up for wolf or thumbs down for not. Then the seer closes their eyes.'],
  ['Morning', 'Everyone opens their eyes. Say who was caught, unless the doctor protected them. Caught players stay in the game as timekeepers and vote counters.'],
  ['Discuss', 'Two minutes to talk. Anyone can accuse. Be kind: this is a story game.'],
  ['Vote', 'Count 3, 2, 1 and everyone points at who they think is a wolf. The person with the most votes shows their card.'],
];

export default {
  id: 'wolves', title: 'Wolves', blurb: 'Find the wolves hiding among the villagers.', group: 'deduction', icon: '\uD83D\uDC3A',
  minPlayers: 5, maxPlayers: 40, pass: true, content: [],
  mount(root, ctx) {
    const f = gameFrame(root, ctx, 'Wolves', 'wolves');
    const players = ctx.players;
    const roles = wolvesRoles(players.length, ctx.rng);
    const assigned = new Map(players.map((p, i) => [p.id, roles[i]]));
    let step = 0;
    const narrate = () => {
      const [title, text] = NARRATION[step];
      const isDiscuss = title === 'Discuss';
      const t = isDiscuss ? f.timer({ seconds: 120, nowFn: ctx.now, onDone: () => beep(500, 440) }) : null;
      f.show(h('div', { class: 'eyebrow', text: `Narrator, step ${step + 1} of ${NARRATION.length}` }), card([h('div', { class: 'prompt' }, h('div', { class: 'text', text: title }), h('div', { class: 'muted', text }))]),
        t ? t.el : null,
        h('div', { class: 'row' },
          t ? button('Start discussion timer', { kind: 'ghost', onClick: () => t.start() }) : null,
          button(step < NARRATION.length - 1 ? 'Next step' : 'Play another night', { kind: 'sun', onClick: () => { step = (step + 1) % NARRATION.length; narrate(); } })),
        button('Narrator: who is who?', { kind: 'ghost', block: true, onClick: () => f.show(card([h('div', { class: 'eyebrow', text: 'For the narrator only' }), h('ul', {}, players.map((p) => h('li', { text: `${p.name}: ${assigned.get(p.id)}` })))]), button('Back', { block: true, onClick: narrate })) }),
        button('Finish game', { kind: 'ghost', block: true, onClick: () => ctx.back() }));
    };
    f.show(h('p', { class: 'muted', text: 'One person is the narrator and keeps the phone at the end. Everyone else takes the phone in turn to see their secret role.' }),
      rulesCard([`${players.length} players: ${roles.filter((r) => r === 'Wolf').length} wolf(ves), a seer${players.length >= 6 ? ', a doctor' : ''} and villagers.`, 'Caught players are never out: they keep time and count votes.', 'Games take about 20 minutes. Keep it a story, never personal.']),
      button('Deal the roles', { kind: 'sun', big: true, block: true, onClick: () => dealRoles(f, players, (p) => ROLE_TEXT[assigned.get(p.id)], () => { step = 0; narrate(); }, { label: 'your role' }) }));
    return { destroy() { f.destroy(); } };
  },
};
