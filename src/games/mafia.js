import { h, button, card, timer } from '../ui/components.js';
import { gameFrame, dealRoles, rulesCard, beep } from './_engine.js';

// Pure: how many of each role for n players, shuffled. Everyone gets something to do.
export function mafiaRoles(n, rng) {
  const mafia = n <= 6 ? 1 : n <= 9 ? 2 : 3;
  const roles = [...Array(mafia).fill('Mafia')];
  roles.push('Detective'); if (n >= 6) roles.push('Doctor');
  while (roles.length < n) roles.push('Townsperson');
  return rng.shuffle(roles.slice(0, n));
}
export const ROLE_TEXT = {
  Mafia: 'You are MAFIA. At night, quietly choose someone to take out. By day, blend in.',
  Detective: 'You are the DETECTIVE. Each night, the narrator tells you whether one person is mafia.',
  Doctor: 'You are the DOCTOR. Each night, pick one person to protect from the mafia.',
  Townsperson: 'You are a TOWNSPERSON. Find the mafia by talking, and vote carefully.',
};
const NARRATION = [
  ['Night falls', 'Everyone closes their eyes and keeps quiet.'],
  ['Mafia wakes', 'The mafia open their eyes and silently point at the person to take out. Then they close their eyes.'],
  ['Doctor wakes', 'The doctor points at someone to protect, then closes their eyes. (Skip with fewer than 6 players.)'],
  ['Detective wakes', 'The detective points at someone. The narrator shows a thumbs up for mafia or thumbs down for not. Then the detective closes their eyes.'],
  ['Morning', 'Everyone opens their eyes. Say who was taken out, unless the doctor protected them. Players who are out stay on as timekeepers and vote counters.'],
  ['Discuss', 'Two minutes to talk. Anyone can accuse. Be kind: this is a story game.'],
  ['Vote', 'Count 3, 2, 1 and everyone points at who they think is mafia. The person with the most votes shows their role and is out.'],
];

export default {
  id: 'mafia', title: 'Mafia', blurb: 'Find the mafia hiding in the town.', group: 'deduction', icon: '\uD83C\uDFA9',
  minPlayers: 5, maxPlayers: 40, pass: true, content: [],
  mount(root, ctx) {
    const f = gameFrame(root, ctx, 'Mafia', 'mafia');
    const players = ctx.players;
    const roles = mafiaRoles(players.length, ctx.rng);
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
        button('Narrator: who is who?', { kind: 'ghost', block: true, onClick: () => f.show(card([h('div', { class: 'eyebrow', text: 'For the narrator only' }), h('ul', {}, players.map((p) => h('li', { text: `${p.name}: ${assigned.get(p.id)}` })))]), button('Back to the story', { block: true, onClick: narrate })) }),
        button('Finish game', { kind: 'ghost', block: true, onClick: () => ctx.back() }));
    };
    f.show(h('p', { class: 'muted', text: 'Choose a narrator and leave them off the player list. Everyone on the list takes the phone in turn to see their secret role, then hands it back to the narrator.' }),
      rulesCard([`${players.length} players: ${roles.filter((r) => r === 'Mafia').length} mafia, a detective${players.length >= 6 ? ', a doctor' : ''} and townspeople.`, 'The town wins when all the mafia are out. The mafia win when they are as many as everyone else still in.', 'Players who are out keep time and count votes.', 'Games take about 20 minutes. Keep it a story, never personal.']),
      button('Deal the roles', { kind: 'sun', big: true, block: true, onClick: () => dealRoles(f, players, (p) => ROLE_TEXT[assigned.get(p.id)], () => { step = 0; narrate(); }, { label: 'your role' }) }));
    return { destroy() { f.destroy(); } };
  },
};
