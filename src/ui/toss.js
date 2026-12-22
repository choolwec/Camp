// A die that is really thrown and a coin that is really flipped. The result is drawn first, the movement ends on it.
import { h } from './components.js';
import { calm, haptic, sound } from './motion.js';

// Where each face sits on the cube, and the turn that brings it to the front.
const PIPS = { 1: [5], 2: [3, 7], 3: [3, 5, 7], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const SIDES = { 1: 'rotateY(0deg)', 6: 'rotateY(180deg)', 2: 'rotateY(90deg)', 5: 'rotateY(-90deg)', 3: 'rotateX(90deg)', 4: 'rotateX(-90deg)' };
const FRONT = { 1: [0, 0], 6: [0, 180], 2: [0, -90], 5: [0, 90], 3: [-90, 0], 4: [90, 0] };
const turn = (x, y, z = 0) => `rotateX(-14deg) rotateY(16deg) rotateZ(${z}deg) rotateX(${x}deg) rotateY(${y}deg)`;

const up = 'cubic-bezier(.2,.6,.45,1)', down = 'cubic-bezier(.55,0,.8,.4)';
// Thrown up, falls, bounces twice and settles. `high` is the top of the throw in pixels.
const flight = (high, fromX) => [
  { offset: 0, transform: `translate3d(${fromX}px,0,0)`, easing: up },
  { offset: .34, transform: `translate3d(${fromX * .5}px,${-high}px,0)`, easing: down },
  { offset: .66, transform: `translate3d(${fromX * .1}px,0,0)`, easing: up },
  { offset: .78, transform: `translate3d(0,${-high * .22}px,0)`, easing: down },
  { offset: .89, transform: 'translate3d(0,0,0)', easing: up },
  { offset: .95, transform: `translate3d(0,${-high * .05}px,0)`, easing: down },
  { offset: 1, transform: 'translate3d(0,0,0)' },
];
const shade = [{ offset: 0, transform: 'scale(1)', opacity: .5 }, { offset: .34, transform: 'scale(.45)', opacity: .18 }, { offset: .66, transform: 'scale(1)', opacity: .5 }, { offset: .78, transform: 'scale(.82)', opacity: .36 }, { offset: .89, transform: 'scale(1)', opacity: .5 }, { offset: 1, transform: 'scale(1)', opacity: .5 }];
const knock = (ms, live) => [[.66, 16], [.89, 8]].forEach(([at, buzz]) => setTimeout(() => { if (live()) { haptic(buzz); sound('tick'); } }, ms * at));

function die(value) {
  const cube = h('div', { class: 'cube' }, ...Object.entries(SIDES).map(([n, side]) => h('div', { class: 'face3d', style: `transform:${side} translateZ(var(--half))` },
    ...PIPS[n].map((p) => h('i', { style: `grid-area:${Math.ceil(p / 3)}/${((p - 1) % 3) + 1}` })))));
  const body = h('div', { class: 'thrown' }, cube), shadow = h('span', { class: 'shadow' });
  let shown = value;
  cube.style.transform = turn(...FRONT[shown]);
  return {
    el: h('div', { class: 'die' }, shadow, body),
    throwTo(n, { ms, side, live }) {
      const [x0, y0] = FRONT[shown], [x, y] = FRONT[n];
      shown = n;
      cube.style.transform = turn(x, y);
      if (calm()) return Promise.resolve();
      knock(ms, live);
      shadow.animate(shade, { duration: ms });
      cube.animate([{ transform: turn(x0, y0) }, { offset: .66, transform: turn(x + 720, y + 360 * side, 14 * side), easing: up }, { transform: turn(x + 720, y + 360 * side) }], { duration: ms, easing: 'cubic-bezier(.25,.5,.4,1)' });
      return body.animate(flight(118, 70 * side), { duration: ms }).finished;
    },
  };
}

function coin() {
  const face = (cls, mark, word) => h('div', { class: `coinface ${cls}` }, h('span', { html: mark }), h('b', { text: word }));
  const sun = '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="24" cy="24" r="9"/><path d="M24 4v6M24 38v6M4 24h6M38 24h6M10 10l4 4M34 34l4 4M38 10l-4 4M14 34l-4 4"/></svg>';
  const tent = '<svg viewBox="0 0 48 48" width="54" height="54" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="M5 40L24 9l19 31zM24 9V4M17 40l7-13 7 13"/></svg>';
  // Thin slices between the two faces give the coin an edge when it is side on.
  const disc = h('div', { class: 'disc3d' }, ...[-4, -2, 0, 2, 4].map((z) => h('i', { class: 'rim', style: `transform:translateZ(${z}px)` })), face('heads', sun, 'Heads'), face('tails', tent, 'Tails'));
  const body = h('div', { class: 'thrown' }, disc), shadow = h('span', { class: 'shadow' });
  const flat = (deg) => `rotateX(${deg}deg)`;
  let angle = 0;
  disc.style.transform = flat(angle);
  return {
    el: h('div', { class: 'coin' }, shadow, body),
    flipTo(heads, { ms, live }) {
      const from = angle % 360;
      angle = 360 * 7 + (heads ? 0 : 180);
      disc.style.transform = flat(angle);
      if (calm()) return Promise.resolve();
      sound('flip');
      knock(ms, live);
      shadow.animate(shade, { duration: ms });
      disc.animate([{ transform: flat(from) }, { offset: .66, transform: flat(angle), easing: up }, { offset: .78, transform: flat(angle + 14), easing: down }, { offset: .89, transform: flat(angle - 6) }, { transform: flat(angle) }], { duration: ms, easing: 'cubic-bezier(.3,.3,.55,.9)' });
      return body.animate(flight(150, 0), { duration: ms }).finished;
    },
  };
}

// One stage for both. `roll(values)` throws one or two dice; `flip(heads)` tosses the coin. Each resolves on landing.
export function tossStage(kind, count = 1) {
  const el = h('button', { class: 'tossstage', type: 'button', 'aria-label': kind === 'coin' ? 'Flip the coin' : 'Throw the dice' });
  const things = kind === 'coin' ? [coin()] : Array.from({ length: count }, (_, i) => die(i ? 3 : 5));
  el.append(...things.map((t) => t.el));
  const live = () => el.isConnected;
  return {
    el,
    roll: (values) => Promise.all(things.map((d, i) => d.throwTo(values[i], { ms: 1350 + i * 140, side: i % 2 ? 1 : -1, live }))),
    flip: (heads) => things[0].flipTo(heads, { ms: 1500, live }),
  };
}
