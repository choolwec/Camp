import { wordRound } from './_engine.js';
export default wordRound({
  id: 'who-am-i', title: 'Who Am I?', blurb: 'Guess the word on the screen from your friends\' clues.', icon: '\uD83E\uDD14',
  decks: ['bible', 'zambia', 'camp', 'animals'], seconds: 60,
  how: ['The guesser holds the phone up so the group can see the word, but they cannot.', 'The group gives clues without saying the word. A friend taps Got it or Pass.', 'You have 60 seconds. Your team earns a point for each word, up to ten.'],
  role: (p) => `${p.name} is the guesser`, prep: 'Hold the phone above your head, screen facing the group. Do not look.',
});
