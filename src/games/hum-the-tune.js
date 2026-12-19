import { wordRound } from './_engine.js';
export default wordRound({
  id: 'hum-the-tune', title: 'Hum the Tune', blurb: 'Hum a song. The group names it.', icon: '\uD83C\uDFB5',
  decks: ['hymns'], seconds: 60,
  how: ['The hummer sees the song title and hums the tune. No words, no clapping the rhythm.', 'The group guesses. A friend taps Got it or Pass.', 'Your team earns a point per song, up to ten.'],
  role: (p) => `${p.name} is the hummer`, prep: 'Only the hummer looks at the screen. Hum quietly if you are shy.',
});
