// Drawn artwork: a poster for every game and a crest for every team. Line art on deep gradients, no image files.
// Each poster: two gradient colours and a glyph drawn in a 100 x 100 box.
const card = (x, y, r, extra = '') => `<rect x="${x}" y="${y}" width="34" height="48" rx="6" transform="rotate(${r} ${x + 17} ${y + 24})" ${extra}/>`;
const ART = {
  'truth-or-dare': ['#B8327A', '#2B0B3F', '<path d="M50 14c5 18 24 26 24 46a24 24 0 01-48 0c0-10 5-17 11-23 1 9 5 12 8 11C40 36 47 27 50 14z"/><path d="M50 56c5 6 10 10 10 17a10 10 0 01-20 0c0-6 5-10 10-17z"/>'],
  'would-you-rather': ['#1F7A8C', '#0A1F3C', '<path d="M50 86V58M50 58C50 40 26 44 26 22M50 58c0-18 24-14 24-36"/><path d="M17 30l9-11 9 11M65 30l9-11 9 11"/>'],
  'most-likely-to': ['#C2571A', '#33100A', '<circle cx="50" cy="50" r="32"/><circle cx="50" cy="50" r="17"/><circle cx="50" cy="50" r="3"/><path d="M50 8v18M50 74v18M8 50h18M74 50h18"/>'],
  'never-have-i-ever': ['#5B3FA8', '#130B32', '<path d="M34 54V26a5 5 0 0110 0v22M44 46V18a5 5 0 0110 0v28M54 46V22a5 5 0 0110 0v28M64 52V34a5 5 0 0110 0v26c0 18-10 28-24 28-12 0-18-6-24-17l-7-13c-2-6 5-9 9-4l6 8"/>'],
  'two-truths-and-a-lie': ['#20705A', '#06231F', card(12, 30, -14) + card(33, 24, 0) + card(54, 30, 14) + '<path d="M44 42l12 12M56 42L44 54"/>'],
  'hot-seat': ['#B33A2B', '#2A0710', '<path d="M50 6v14M24 16l8 12M76 16l-8 12"/><path d="M34 40v26h32V40M28 66h44M34 66v24M66 66v24"/>'],
  'finish-the-sentence': ['#3552A6', '#0B1238', '<path d="M18 24h64v40H46L28 80V64H18z"/><circle cx="36" cy="44" r="2.5"/><circle cx="50" cy="44" r="2.5"/><circle cx="64" cy="44" r="2.5"/>'],
  'who-am-i': ['#8C3A8C', '#200A2E', '<circle cx="50" cy="52" r="34"/><path d="M39 42c0-16 22-16 22-2 0 9-11 9-11 19"/><circle cx="50" cy="72" r="2.5"/>'],
  charades: ['#C24A62', '#2E0A22', '<path d="M14 24h38v24c0 14-9 22-19 22S14 62 14 48zM24 40h6M37 40h6M24 54q9 9 18 0"/><path d="M58 38h28v26c0 14-7 22-17 22-7 0-12-3-15-9M66 54h5M76 54h5M66 74q7-7 14 0"/>'],
  'hum-the-tune': ['#167E86', '#08202C', '<path d="M40 72V24l38-8v48"/><circle cx="30" cy="72" r="10"/><circle cx="68" cy="64" r="10"/><path d="M40 38l38-8"/>'],
  wolves: ['#3A4A8C', '#070A1E', '<path d="M20 14l18 22h24l18-22 4 36-12 22-14 6-8 10-8-10-14-6-12-22z"/><path d="M34 50l10 6M66 50l-10 6M45 76h10"/>'],
  'odd-one-out': ['#A8792A', '#281704', '<circle cx="30" cy="30" r="12"/><circle cx="70" cy="30" r="12"/><circle cx="30" cy="70" r="12"/><path d="M70 55l15 28H55z"/>'],
  'pass-the-bomb': ['#C43D2F', '#1C0508', '<circle cx="44" cy="60" r="28"/><path d="M62 39l8-9M70 30c4-10 10-12 18-8M32 52c2-6 6-9 12-10"/><path d="M84 8v6M94 18h-6M92 8l-4 5"/>'],
  quiz: ['#2F6B3E', '#071F14', '<path d="M50 28C38 18 24 18 12 24v54c12-6 26-6 38 4 12-10 26-10 38-4V24c-12-6-26-6-38 4zM50 28v54"/><path d="M22 38h16M22 50h16M62 38h16M62 50h16"/>'],
  'story-chain': ['#7A4BB3', '#1B0C33', '<rect x="10" y="36" width="34" height="22" rx="11" transform="rotate(-28 27 47)"/><rect x="33" y="40" width="34" height="22" rx="11" transform="rotate(20 50 51)"/><rect x="57" y="36" width="34" height="22" rx="11" transform="rotate(-28 74 47)"/>'],
  'draw-and-pass': ['#B4563C', '#2B0D08', '<path d="M18 82l6-22 40-40 16 16-40 40zM56 28l16 16M24 60l16 16"/><path d="M50 84c10-8 16 6 34-4"/>'],
  'spin-the-wheel': ['#2B5FA8', '#08142E', '<circle cx="50" cy="55" r="34"/><circle cx="50" cy="55" r="6"/><path d="M50 21v68M16 55h68M26 31l48 48M74 31L26 79M42 8h16l-8 14z"/>'],
  categories: ['#587A28', '#111E06', '<rect x="14" y="14" width="30" height="30" rx="8"/><circle cx="71" cy="29" r="15"/><path d="M29 56l17 30H12z"/><path d="M71 54v34M54 71h34"/>'],
  'team-challenge': ['#A8611C', '#241203', '<path d="M8 82L38 30l14 24 10-16 30 44z"/><path d="M38 30V10l18 7-18 7"/>'],
  'quick-tools': ['#4D5A78', '#10131F', '<rect x="14" y="30" width="44" height="44" rx="10" transform="rotate(-10 36 52)"/><circle cx="26" cy="44" r="3"/><circle cx="36" cy="52" r="3"/><circle cx="46" cy="60" r="3"/><circle cx="72" cy="40" r="19"/><path d="M72 30v20"/>'],
};
export function gameArt(id) {
  const [a, b, glyph] = ART[id] || ART['quick-tools'];
  return `<svg class="art" viewBox="0 0 160 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><radialGradient id="g-${id}" cx=".25" cy=".1" r="1.15"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></radialGradient></defs><rect width="160" height="200" fill="url(#g-${id})"/><g fill="none" stroke="#fff" opacity=".09"><circle cx="112" cy="62" r="46"/><circle cx="112" cy="62" r="70"/><circle cx="112" cy="62" r="96"/></g><g class="glyph" transform="translate(48 22) scale(.96)" fill="none" stroke="#FFF4E2" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${glyph}</g></svg>`;
}
export const artColour = (id) => (ART[id] || ART['quick-tools'])[0];

const SHAPE = {
  t1: '<path d="M50 30l21 36H29z"/>', t2: '<path d="M50 27l20 23-20 23-20-23z"/>', t3: '<circle cx="50" cy="50" r="19"/>',
  t4: '<rect x="33" y="33" width="34" height="34" rx="3"/>', t5: '<path d="M50 27l6.5 15.5 17 1.5-13 11 4 16.5L50 62.5 35.5 71.5l4-16.5-13-11 17-1.5z"/>',
};
// A faceted crest in the team colour. The shape repeats the team symbol, so colour is never the only signal.
export function crest(team, cls = '') {
  const c = team?.colour || '#F4B860', id = team?.id || 't0';
  return `<svg class="crest ${cls}" viewBox="0 0 100 112" aria-hidden="true"><defs><linearGradient id="c-${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></linearGradient></defs><path d="M50 3l43 22v40c0 22-22 36-43 44C29 101 7 87 7 65V25z" fill="${c}"/><path d="M50 3l43 22v40c0 22-22 36-43 44C29 101 7 87 7 65V25z" fill="url(#c-${id})"/><path d="M50 11l35 18v36c0 17-17 29-35 36-18-7-35-19-35-36V29z" fill="none" stroke="#fff" stroke-opacity=".5"/><g transform="translate(0 4)" fill="#FFF8EA">${SHAPE[id] || SHAPE.t3}</g></svg>`;
}
