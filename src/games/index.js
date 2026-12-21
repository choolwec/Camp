// The list of games. The lobby loads each module to read its title and rules for players.
export const GAME_IDS = ['truth-or-dare', 'would-you-rather', 'most-likely-to', 'never-have-i-ever', 'two-truths-and-a-lie', 'hot-seat', 'finish-the-sentence', 'who-am-i', 'charades', 'hum-the-tune', 'wolves', 'odd-one-out', 'pass-the-bomb', 'quiz', 'story-chain', 'draw-and-pass', 'spin-the-wheel', 'categories', 'group-challenge', 'quick-tools'];
export const loadGame = async (id) => (await import(`./${id}.js`)).default;
