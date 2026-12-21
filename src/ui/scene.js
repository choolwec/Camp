// The living sky: a painted view of camp that follows the clock. One SVG, recoloured by time of day.
// createScene() returns { el, setHour(h) }. h is camp time as a decimal hour, 0 to 24.

// hour, sky top, sky middle, horizon, far hill, mid hill, near hill, ground, night (0 to 1)
const KEYS = [
  [0,    '#04061A', '#0B1130', '#1B2250', '#161B44', '#0F1331', '#090C22', '#05071A', 1],
  [4.8,  '#070A24', '#161A48', '#3A2F66', '#242458', '#171840', '#0D0F2A', '#07081A', .92],
  [6.2,  '#1F2A62', '#7A5A8C', '#F5A27A', '#6C5482', '#453867', '#261F45', '#141128', .25],
  [8.5,  '#245CA8', '#5E9FD6', '#FFDFA6', '#7E8FBF', '#4C8C86', '#4F7F3A', '#1F4526', 0],
  [13,   '#14529F', '#3D8FD2', '#C6ECF2', '#6F95C4', '#3C8C7C', '#5C8F35', '#234C22', 0],
  [16.5, '#2F4C92', '#B9789A', '#FFBE6E', '#A56C8E', '#8A5C62', '#7A5C2A', '#332711', 0],
  [18.1, '#251F55', '#8E3F72', '#FF8A55', '#6E3463', '#48264F', '#271636', '#150C20', .3],
  [19.3, '#0E1240', '#342266', '#A8487A', '#2E1F55', '#1F163F', '#120D29', '#0A0719', .75],
  [21,   '#05081F', '#111843', '#27306A', '#1A2150', '#111640', '#0A0D28', '#05071A', 1],
  [24,   '#04061A', '#0B1130', '#1B2250', '#161B44', '#0F1331', '#090C22', '#05071A', 1],
];
const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => { const x = hex(a), y = hex(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`; };

// Bright sun: a light, vivid midday picture that dark ink still reads on outdoors.
const BRIGHT = { s1: '#74BEF0', s2: '#A9DBF8', s3: '#FFEDBE', h1: '#9FB6E4', h2: '#62BFAD', h3: '#94C94E', h4: '#5C9F43' };

export function skyAt(hour) {
  const h = ((hour % 24) + 24) % 24;
  let i = 0; while (i < KEYS.length - 2 && h >= KEYS[i + 1][0]) i++;
  const a = KEYS[i], b = KEYS[i + 1], t = Math.min(1, Math.max(0, (h - a[0]) / (b[0] - a[0] || 1)));
  const [s1, s2, s3, h1, h2, h3, h4] = [1, 2, 3, 4, 5, 6, 7].map((k) => mix(a[k], b[k], t));
  const night = a[8] + (b[8] - a[8]) * t;
  // The sun rides an arc from 05:45 to 18:45. The moon takes the rest.
  const day = (h - 5.75) / 13;
  const up = day > 0 && day < 1;
  const p = up ? day : (((h - 18.75 + 24) % 24) / 11);
  const arc = Math.sin(Math.min(1, p) * Math.PI);
  // The sun crosses the whole sky. The moon stays high on the right, clear of the headline.
  return { s1, s2, s3, h1, h2, h3, h4, night, sun: up, orbX: up ? 40 + p * 320 : 316 - p * 24, orbY: up ? 300 - arc * 190 : 128 - arc * 30 };
}

// Deterministic scatter, so the stars sit in the same place every time.
const scatter = (n, seed, fn) => { let s = seed; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; let o = ''; for (let i = 0; i < n; i++) o += fn(r, i); return o; };
const f = (n) => n.toFixed(1);
const acacia = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-2 0C-1-18-3-26-12-36M0 0C1-22 4-30 16-40M-1-14C-6-24-16-28-24-34" fill="none" stroke="var(--h4)" stroke-width="3.4" stroke-linecap="round"/><path d="M-46-36q8-13 26-12q6-10 20-7q14-7 28 1q17-2 24 11q-10 6-26 3q-12 6-26 0q-14 7-28 1q-10 4-18 3z" fill="var(--h4)"/></g>`;
const tent = (x, y, s, d) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-24 0L0-32L24 0z" fill="var(--h4)"/><path d="M-9 0L0-20L9 0z" fill="#FFB45E" class="lit" style="animation-delay:${d}s"/><path d="M0-32L0-20" stroke="var(--h3)" stroke-width="1"/></g>`;

// Daytime has its own life, as the night has stars and fireflies: cloud, birds, butterflies, flowers and bright canvas.
const cloud = (x, y, s, o, d) => `<g class="cloud" style="animation-duration:${d}s;animation-delay:${-d * (x / 400)}s"><g transform="translate(0 ${y}) scale(${s})" opacity="${o}"><path d="M-52 10q-16 0-16-11t17-12q3-17 23-17q13 0 19 9q8-17 28-15q22 3 24 23q21-1 22 12t-18 11z" fill="#fff"/><path d="M-60 6q40 8 116 1q-4 7-13 7H-52q-7-1-8-8z" style="fill:var(--s2)" opacity=".35"/></g></g>`;
const bird = (x, y, s, d) => `<g transform="translate(${x} ${y}) scale(${s})"><path class="wing" style="animation-delay:${d}s" d="M-9 0q5-6 9 0q4-6 9 0" fill="none" stroke="#1B2A44" stroke-width="1.7" stroke-linecap="round"/></g>`;
const butterfly = (x, y, c, d) => `<g class="bfly" style="animation-delay:${d}s"><g transform="translate(${x} ${y})"><g class="flap"><path d="M0 0C-7-9-12-3-7 1C-10 6-3 8 0 2C3 8 10 6 7 1C12-3 7-9 0 0z" fill="${c}"/></g><path d="M0-2v7" stroke="#2A1530" stroke-width="1.2"/></g></g>`;
const dayTent = (x, y, s, c, c2) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-24 0L0-32L24 0z" fill="${c}"/><path d="M0-32L24 0H9z" fill="${c2}"/><path d="M-9 0L0-20L9 0z" fill="#3A1E14"/></g>`;
const bunting = () => { let o = '<path d="M236 486q50 22 108-6" fill="none" stroke="#3A2A20" stroke-width=".8"/>'; const c = ['#FF7A35', '#FFD071', '#4FC3C7', '#F76E8C']; for (let i = 0; i < 11; i++) { const t = (i + .5) / 11, x = 236 + 108 * t, y = (1 - t) ** 2 * 486 + 2 * (1 - t) * t * 505 + t * t * 480; o += `<path d="M${f(x - 3.5)} ${f(y)}h7l-3.5 8z" fill="${c[i % 4]}"/>`; } return o; };
const meadow = () => scatter(34, 123, (r, i) => { const x = r() * 400, y = 548 + r() * 150, c = ['#FFD071', '#FF8F6B', '#FFFFFF', '#E9A6FF'][i % 4]; return `<path d="M${f(x)} ${f(y)}q-1-7-5-10M${f(x)} ${f(y)}q0-8 1-13M${f(x)} ${f(y)}q2-6 6-9" fill="none" stroke="#A9CF5C" stroke-width="1.3" stroke-linecap="round" opacity=".7"/><circle cx="${f(x + 1)}" cy="${f(y - 14)}" r="${f(1.4 + r() * 1.4)}" fill="${c}"/>`; });

const SVG = () => `<svg viewBox="0 0 400 720" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
<defs>
<linearGradient id="sc-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--s1)"/><stop offset=".48" style="stop-color:var(--s2)"/><stop offset=".74" style="stop-color:var(--s3)"/></linearGradient>
<radialGradient id="sc-orb"><stop offset="0" stop-color="#FFF6DC" stop-opacity=".75"/><stop offset=".25" stop-color="#FFD9A0" stop-opacity=".28"/><stop offset="1" stop-color="#FFD9A0" stop-opacity="0"/></radialGradient>
<radialGradient id="sc-fire"><stop offset="0" stop-color="#FFB25A" stop-opacity=".95"/><stop offset=".3" stop-color="#FF7A35" stop-opacity=".38"/><stop offset="1" stop-color="#FF5A1F" stop-opacity="0"/></radialGradient>
<linearGradient id="sc-water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--s3)"/><stop offset="1" style="stop-color:var(--s1)"/></linearGradient>
</defs>
<rect x="-200" y="-400" width="800" height="1000" style="fill:url(#sc-sky)"/>
<g class="stars">${scatter(90, 7, (r, i) => `<circle cx="${f(r() * 400)}" cy="${f(r() * 330 - 20)}" r="${f(.35 + r() * r() * 1.3)}" fill="#fff"${i % 5 ? '' : ` class="tw" style="animation-delay:${f(-r() * 4)}s"`}/>`)}<path class="shoot" d="M300 60l34-17" stroke="#fff" stroke-width="1.2" stroke-linecap="round"/></g>
<g class="orb"><g class="day"><g class="rays" fill="#FFF3C4" opacity=".16">${Array.from({ length: 12 }, (_, i) => `<path d="M-6 0L0-125L6 0z" transform="rotate(${i * 30})"/>`).join('')}</g></g><circle r="88" fill="url(#sc-orb)"/><circle class="disc" r="15" fill="#FFF3D2"/><path class="moon" d="M-4-16a16 16 0 1 0 20 20A13.500 13.500 0 0 1-4-16z" fill="#FFF3D2"/></g>
<g class="day">${cloud(60, 96, .72, .92, 120)}${cloud(300, 206, .95, .85, 170)}${cloud(170, 268, .55, .7, 145)}${cloud(380, 58, .5, .6, 200)}<g class="flock">${bird(96, 188, 1, 0)}${bird(120, 176, .8, -.4)}${bird(138, 196, .7, -.9)}${bird(282, 142, .6, -.2)}</g></g>
<path d="M-10 372C30 350 58 330 96 340C130 350 148 308 196 302C240 298 262 346 298 348C336 350 352 322 410 318V740H-10z" style="fill:var(--h1)"/>
<path d="M-10 398C40 372 78 398 122 384C168 368 196 392 236 398C290 406 326 356 410 372V740H-10z" style="fill:var(--h2)"/>
<g class="day" style="fill:var(--h3)">${scatter(30, 211, (r) => { const x = r() * 400, y = 396 + Math.sin(x / 47) * 9 + r() * 14, s = 2.5 + r() * 4; return `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(s * 1.3)}" ry="${f(s)}"/>`; })}</g>
<path d="M-10 430C60 408 112 436 170 428C238 420 268 402 322 414C360 422 386 414 410 408V740H-10z" style="fill:var(--h3)"/>
<path d="M-10 462C80 446 140 470 214 456C290 442 340 462 410 450V500C330 510 270 492 196 504C120 516 60 496 -10 512z" style="fill:url(#sc-water)" opacity=".72"/>
<g class="glint" stroke="#FFF1D6" stroke-width="1" stroke-linecap="round">${scatter(16, 91, (r) => { const x = r() * 380, y = 466 + r() * 30; return `<path d="M${f(x)} ${f(y)}h${f(5 + r() * 16)}" style="animation-delay:${f(-r() * 5)}s"/>`; })}</g>
<path d="M-10 506C54 488 118 514 196 500C268 488 330 504 410 492V740H-10z" style="fill:var(--h4)"/>
${acacia(46, 508, 1.15)}${acacia(368, 500, .86)}${acacia(12, 520, .7)}
${tent(286, 520, 1.05, 0)}${tent(326, 514, .76, -1.3)}${tent(248, 512, .62, -2.1)}
<g class="day">${dayTent(286, 520, 1.05, '#F6A452', '#C96A2E')}${dayTent(326, 514, .76, '#4FB8B0', '#2E7F7C')}${dayTent(248, 512, .62, '#EE6B6B', '#B5434F')}${bunting()}${meadow()}</g>
<g class="camp" transform="translate(150 532)">
<ellipse class="glow" cy="-6" rx="108" ry="70" fill="url(#sc-fire)"/>
<g class="flames"><path class="fl a" d="M0 2C-14 0-13-14-5-22C-6-14-1-13 0-17C0-28 6-33 5-40C15-28 17-17 13-9C11-1 8 2 0 2z" fill="#FF7A35"/><path class="fl b" d="M1 2C-7 1-7-7-2-13C-1-8 2-8 3-12C4-18 7-20 7-23C12-15 13-8 9-3C7 1 5 2 1 2z" fill="#FFD071"/></g>
<path d="M-16 6L14-1M-14-1L16 6" stroke="#1B0E0A" stroke-width="4.5" stroke-linecap="round"/>
<g fill="var(--h4)"><g transform="translate(-34 4)"><circle cy="-21" r="6.5"/><path d="M-9 4C-10-12-4-14 1-14C7-14 11-6 12 4z"/></g><g transform="translate(36 5)"><circle cy="-22" r="6.5"/><path d="M-12 4C-11-8-7-15-1-15C5-15 9-10 9 4z"/></g></g>
<g class="day"><g class="smoke" fill="#F4F1EA">${[0, 1, 2, 3].map((i) => `<circle cx="0" cy="-42" r="${5 + i}" style="animation-delay:${-i * 1.6}s"/>`).join('')}</g></g>
<g class="embers" fill="#FFC56E">${scatter(9, 33, (r) => `<circle cx="${f(r() * 16 - 8)}" cy="-30" r="${f(.6 + r())}" style="--dx:${f(r() * 44 - 22)}px;animation-delay:${f(-r() * 4)}s;animation-duration:${f(2.6 + r() * 2)}s"/>`)}</g>
</g>
<g class="day">${butterfly(70, 566, '#FFB13D', 0)}${butterfly(318, 548, '#FF7FA8', -2.4)}${butterfly(214, 604, '#8FD3FF', -4.1)}${butterfly(352, 624, '#FFE066', -1.2)}</g>
<g class="flies" fill="#E9FF9C">${scatter(14, 57, (r) => `<circle cx="${f(r() * 400)}" cy="${f(430 + r() * 140)}" r="${f(.9 + r())}" style="--dx:${f(r() * 40 - 20)}px;--dy:${f(r() * -34)}px;animation-delay:${f(-r() * 7)}s"/>`)}</g>
</svg>`;

export function createScene() {
  const el = document.createElement('div');
  el.className = 'scene';
  el.innerHTML = SVG();
  const orb = el.querySelector('.orb'), disc = el.querySelector('.disc'), moon = el.querySelector('.moon');
  let last = null;
  return {
    el,
    setHour(hour, bright = false) {
      const key = `${hour}|${bright}`;
      if (key === last) return; last = key;
      const c = { ...skyAt(hour), ...(bright ? BRIGHT : {}) };
      for (const k of ['s1', 's2', 's3', 'h1', 'h2', 'h3', 'h4']) el.style.setProperty(`--${k}`, c[k]);
      el.style.setProperty('--night', c.night.toFixed(3));
      orb.setAttribute('transform', `translate(${f(c.orbX)} ${f(c.orbY)})`);
      disc.style.display = c.sun ? '' : 'none';
      moon.style.display = c.sun ? 'none' : '';
    },
  };
}
