import { wordRound } from './_engine.js';
export default wordRound({
  id: 'charades', title: 'Charades', blurb: 'Act it out. No sound, no words.', icon: '\uD83C\uDFAD',
  decks: ['actions', 'bible', 'animals', 'camp'], seconds: 60,
  how: ['The actor sees the word and acts it out. Any sound ends the turn.', 'The group shouts guesses. A friend taps Got it or Pass.', 'Your team earns a point for each word, up to ten. Pairs can act together if someone is shy.'],
  role: (p) => `${p.name} is the actor`, prep: 'Only the actor looks at the screen. Everyone else, get ready to guess.',
});
