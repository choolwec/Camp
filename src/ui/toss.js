// A die that is really thrown and a coin that is really flipped, onto a table seen from a little above.
// The movement comes from a small simulation (lib/toss-sim.js), so no two throws are the same.
import { h } from './components.js';
import { calm, haptic, sound } from './motion.js';
import { throwDice, flipCoin, axisAngle, qMul, rotate } from '../lib/toss-sim.js';

const SIDE = 68, RADIUS = 56, THICK = 10;
// Where each face sits on the cube.
const PIPS = { 1: [5], 2: [3, 7], 3: [3, 5, 7], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
const SIDES = { 1: 'rotateY(0deg)', 6: 'rotateY(180deg)', 2: 'rotateY(90deg)', 5: 'rotateY(-90deg)', 3: 'rotateX(90deg)', 4: 'rotateX(-90deg)' };

// The simulation counts y upwards and the screen counts it downwards.
const matrix = (p, q) => {
  const c = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((axis, j) => rotate(q, axis).map((v, i) => v * (i === 1 ? -1 : 1) * (j === 1 ? -1 : 1)));
  return `matrix3d(${c.map((col) => `${col.map((v) => v.toFixed(5)).join(',')},0`).join(',')},${p[0].toFixed(2)},${(-p[1]).toFixed(2)},${p[2].toFixed(2)},1)`;
};

function thing(cls, mesh, size, height) {
  const body = h('div', { class: `body3d ${cls}` }, mesh);
  const shadow = h('span', { class: `shadow ${cls}` });
  const t = {
    body, shadow, rest: null,
    place({ p, q }) {
      t.rest = { p, q };
      body.style.transform = matrix(p, q);
      const lift = Math.min(1, Math.max(0, (p[1] - height) / 180));
      shadow.style.transform = `translate3d(${p[0].toFixed(1)}px,0,${p[2].toFixed(1)}px) rotateX(90deg) scale(${(1 - lift * .45).toFixed(3)})`;
      shadow.style.opacity = (.55 - lift * .4).toFixed(3);
    },
  };
  return t;
}

function die(value, x) {
  const cube = h('div', { class: 'cube' }, ...Object.entries(SIDES).map(([n, side]) => h('div', { class: 'face3d', dataset: { n }, style: `transform:${side} translateZ(${SIDE / 2}px)` },
    ...PIPS[n].map((p) => h('i', { style: `grid-area:${Math.ceil(p / 3)}/${((p - 1) % 3) + 1}` })))));
  const t = thing('die', cube, SIDE, SIDE / 2);
  // resting with `value` on top, a little askew
  const toTop = { 1: axisAngle([1, 0, 0], -Math.PI / 2), 6: axisAngle([1, 0, 0], Math.PI / 2), 2: axisAngle([0, 0, 1], Math.PI / 2), 5: axisAngle([0, 0, 1], -Math.PI / 2), 3: [1, 0, 0, 0], 4: axisAngle([1, 0, 0], Math.PI) };
  t.place({ p: [x, SIDE / 2, 0], q: qMul(axisAngle([0, 1, 0], x < 0 ? .35 : -.28), toTop[value]) });
  return t;
}

function coin() {
  const face = (cls, mark, word) => h('div', { class: `coinface ${cls}` }, h('span', { html: mark }), h('b', { text: word }));
  const sun = '<svg viewBox="0 0 48 48" width="50" height="50" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="24" cy="24" r="9"/><path d="M24 4v6M24 38v6M4 24h6M38 24h6M10 10l4 4M34 34l4 4M38 10l-4 4M14 34l-4 4"/></svg>';
  const tent = '<svg viewBox="0 0 48 48" width="50" height="50" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="M5 40L24 9l19 31zM24 9V4M17 40l7-13 7 13"/></svg>';
  // Thin slices between the two faces give the coin an edge when it is side on.
  const disc = h('div', { class: 'disc3d' }, ...[-4, -2, 0, 2, 4].map((z) => h('i', { class: 'rim', style: `transform:translateZ(${z}px)` })), face('heads', sun, 'Heads'), face('tails', tent, 'Tails'));
  const t = thing('coin', disc, RADIUS * 2, THICK / 2);
  t.place({ p: [0, THICK / 2, 0], q: axisAngle([0, 1, 0], .12) });
  return t;
}

// Plays the simulated frames against the clock, knocking when something hits the table.
function play(things, { frames, knocks }, live) {
  const last = Math.max(...frames.map((f) => f.length)) - 1;
  const show = (i) => things.forEach((t, k) => t.place(frames[k][Math.min(i, frames[k].length - 1)]));
  if (calm()) { show(last); return Promise.resolve(); }
  return new Promise((done) => {
    let start = null, next = 0;
    const step = (now) => {
      if (!live()) return done();
      start ??= now;
      const t = (now - start) / 1000, i = Math.min(last, Math.floor(t * 60));
      show(i);
      while (next < knocks.length && knocks[next].at <= t) { const k = knocks[next++]; haptic(Math.round(4 + k.hard * 14)); sound('tick'); }
      if (i >= last) done(); else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

// One stage for both. `roll(values)` throws one or two dice; `flip(heads)` tosses the coin. Each resolves when it is still.
export function tossStage(kind, count = 1) {
  const el = h('button', { class: 'tossstage', type: 'button', 'aria-label': kind === 'coin' ? 'Flip the coin' : 'Throw the dice' });
  const things = kind === 'coin' ? [coin()] : Array.from({ length: count }, (_, i) => die(i ? 3 : 5, count === 1 ? 0 : i ? 55 : -55));
  el.append(h('div', { class: 'world' }, ...things.flatMap((t) => [t.shadow, t.body])));
  const live = () => el.isConnected;
  const box = () => ({ x: Math.max(100, (el.clientWidth || 300) / 2 - 22), z: 85 });
  return {
    el,
    roll: (values) => play(things, throwDice({ from: things.map((t) => t.rest), values, side: SIDE, box: box(), rnd: Math.random }), live),
    flip: (heads) => { sound('flip'); return play(things, flipCoin({ from: things[0].rest, heads, r: RADIUS, thick: THICK, box: box(), rnd: Math.random }), live); },
  };
}
