// A small rigid-body simulation for one or two dice, or a coin, thrown onto a table. No screen code, so it can be tested.
// Lengths are pixels, y is up, z is towards the player. The result is drawn first; because a die and a coin are
// symmetrical, the finished movement is then relabelled so that it lands on that result without bending the physics.

const G = 2400, DT = 1 / 600, FPS = 60;
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);

// Quaternions as [w, x, y, z].
export const qMul = (a, b) => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2], a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
const conj = (q) => [q[0], -q[1], -q[2], -q[3]];
const norm = (q) => { const l = Math.hypot(...q); return q.map((v) => v / l); };
export const rotate = (q, v) => { const t = mul(cross([q[1], q[2], q[3]], v), 2); return add(add(v, mul(t, q[0])), cross([q[1], q[2], q[3]], t)); };
export const axisAngle = (axis, a) => [Math.cos(a / 2), ...mul(axis, Math.sin(a / 2))];

// The six faces of a die in its own frame, as laid out on screen: opposite faces add to seven.
export const DIE_FACES = { 1: [0, 0, 1], 6: [0, 0, -1], 2: [1, 0, 0], 5: [-1, 0, 0], 3: [0, 1, 0], 4: [0, -1, 0] };
const upFace = (q) => Object.keys(DIE_FACES).map(Number).sort((a, b) => rotate(q, DIE_FACES[b])[1] - rotate(q, DIE_FACES[a])[1])[0];

const between = (a, b) => { // the quarter or half turn that takes axis a onto axis b
  const d = dot(a, b);
  if (d < -.5) return axisAngle(Math.abs(a[0]) > .5 ? [0, 1, 0] : [1, 0, 0], Math.PI);
  return norm([1 + d, ...cross(a, b)]);
};

export const dieShape = (side) => {
  const h = side / 2, points = [];
  for (const x of [-h, h]) for (const y of [-h, h]) for (const z of [-h, h]) points.push([x, y, z]);
  const i = side * side / 6;
  return { points, inertia: [i, i, i], radius: side * .69, rest: .32, grip: .45, drag: 3.2 };
};
export const coinShape = (r, thick) => {
  const points = [];
  for (let k = 0; k < 24; k++) for (const y of [-thick / 2, thick / 2]) points.push([r * Math.cos(k * Math.PI / 12), y, r * Math.sin(k * Math.PI / 12)]);
  return { points, inertia: [r * r / 4, r * r / 2, r * r / 4], radius: r, rest: .34, grip: .35, drag: 6 };
};

// Push one contact point of a body out of a surface with normal n: a bounce along n and friction across it.
function contact(b, r, n, shape) {
  const spin = (j) => { const t = rotate(conj(b.q), cross(r, j)); return rotate(b.q, [t[0] / shape.inertia[0], t[1] / shape.inertia[1], t[2] / shape.inertia[2]]); };
  const vel = () => add(b.v, cross(b.w, r));
  const give = (u) => 1 + dot(u, cross(spin(u), r));
  const vn = dot(vel(), n);
  if (vn >= 0) return 0;
  const jn = -(1 + (vn < -90 ? shape.rest : 0)) * vn / give(n);
  const push = (j) => { b.v = add(b.v, j); b.w = add(b.w, spin(j)); };
  push(mul(n, jn));
  const vt = sub(vel(), mul(n, dot(vel(), n))), s = len(vt);
  if (s > 1e-6) { const u = mul(vt, -1 / s); push(mul(u, Math.min(s / give(u), shape.grip * jn))); }
  return -vn;
}

// Runs the bodies until they are still. Returns a frame list per body, and the moments worth a knock.
function run(bodies, shape, box) {
  const frames = bodies.map(() => []), knocks = [];
  let still = 0, lastKnock = -1;
  for (let step = 0; step < 4 / DT; step++) {
    const time = step * DT;
    bodies.forEach((b) => {
      b.v[1] -= G * DT;
      b.p = add(b.p, mul(b.v, DT));
      b.q = norm(add4(b.q, qMul([0, ...b.w], b.q).map((v) => v * DT / 2)));
      let deep = 0, touching = false, hit = 0;
      for (const local of shape.points) {
        const r = rotate(b.q, local), at = add(b.p, r);
        if (at[1] < 0) { touching = true; deep = Math.max(deep, -at[1]); hit = Math.max(hit, contact(b, r, [0, 1, 0], shape)); }
        for (const [axis, limit] of [[0, box.x], [2, box.z]]) {
          if (Math.abs(at[axis]) > limit) { const n = [0, 0, 0]; n[axis] = -Math.sign(at[axis]); contact(b, r, n, shape); b.p[axis] += n[axis] * (Math.abs(at[axis]) - limit) * .5; }
        }
      }
      b.p[1] += deep * .6;
      // the table takes a little energy while something rests on it, so it settles instead of trembling
      if (touching) { b.v = mul(b.v, 1 - DT * 2.2); b.w = mul(b.w, 1 - DT * shape.drag); }
      if (hit > 140 && time - lastKnock > .07) { knocks.push({ at: time, hard: Math.min(1, hit / 700) }); lastKnock = time; }
    });
    if (bodies.length === 2) { // two dice knock each other apart
      const [a, b] = bodies, d = sub(b.p, a.p), dist = len(d), min = shape.radius * 2;
      if (dist < min && dist > 0) {
        const n = mul(d, 1 / dist), closing = dot(sub(b.v, a.v), n), push = mul(n, (min - dist) / 2);
        a.p = sub(a.p, push); b.p = add(b.p, push);
        if (closing < 0) { a.v = add(a.v, mul(n, closing * .7)); b.v = sub(b.v, mul(n, closing * .7)); }
      }
    }
    if (step % Math.round(1 / FPS / DT) === 0) bodies.forEach((b, i) => frames[i].push({ p: [...b.p], q: [...b.q] }));
    still = bodies.every((b) => len(b.v) < 14 && len(b.w) < .5) ? still + DT : 0;
    if (still > .15) break;
  }
  return { frames, knocks };
}
const add4 = (a, b) => a.map((v, i) => v + b[i]);

// Throw dice from where they lie. `from` is [{p, q}], `values` the numbers they must show, `rnd` returns 0..1.
export function throwDice({ from, values, side, box, rnd }) {
  const shape = dieShape(side);
  const range = (a, b) => a + rnd() * (b - a);
  let best = null;
  for (let attempt = 0; attempt < 12; attempt++) {
    const bodies = from.map(({ p, q }) => ({
      p: [p[0], side * .9, p[2]], q: [...q],
      v: [range(-130, 130) - p[0] * 1.3, range(520, 700), range(-150, 90) - p[2]],
      w: [range(-1, 1), range(-1, 1), range(-1, 1)],
    }));
    for (const b of bodies) b.w = mul(b.w, range(13, 22) / (len(b.w) || 1));
    const out = run(bodies, shape, box);
    const flat = out.frames.every((f) => { const q = f[f.length - 1].q; return rotate(q, DIE_FACES[upFace(q)])[1] > .995 && f[f.length - 1].p[1] < side * .6; });
    best = out;
    if (flat) break;
  }
  best.frames = best.frames.map((f, i) => {
    const end = f[f.length - 1].q, top = upFace(end);
    const relabel = between(DIE_FACES[values[i]], DIE_FACES[top]);
    // lay the last frames exactly flat
    const level = between3(rotate(end, DIE_FACES[top]), [0, 1, 0]);
    return f.map(({ p, q }, k) => ({ p, q: qMul(k === f.length - 1 ? qMul(level, q) : q, relabel) }));
  });
  return best;
}
const between3 = (a, b) => norm([1 + dot(a, b), ...cross(a, b)]);

// Flip a coin lying at `from`. Its heads side is +y in its own frame.
export function flipCoin({ from, heads, r, thick, box, rnd }) {
  const shape = coinShape(r, thick);
  const range = (a, b) => a + rnd() * (b - a);
  let out = null;
  for (let attempt = 0; attempt < 12; attempt++) {
    const spin = range(26, 38) * (rnd() < .85 ? -1 : 1);
    const body = { p: [from.p[0], r + 4, from.p[2]], q: [...from.q], v: [range(-45, 45) - from.p[0] * 1.4, range(600, 740), range(-40, 40) - from.p[2] * 1.4], w: [spin, range(-4, 4), range(-3.5, 3.5)] };
    out = run([body], shape, box);
    const q = out.frames[0][out.frames[0].length - 1].q;
    if (Math.abs(rotate(q, [0, 1, 0])[1]) > .99) break;
  }
  const f = out.frames[0], end = f[f.length - 1].q;
  const headsUp = rotate(end, [0, 1, 0])[1] > 0;
  let relabel = headsUp === heads ? [1, 0, 0, 0] : [0, 1, 0, 0]; // half a turn about x swaps the sides
  // turn the face about its own middle so the word reads nearly upright when it stops
  const word = [0, 0, heads ? -1 : 1];
  const want = rotate(conj(qMul(end, relabel)), [0, 0, -1]);
  const turn = Math.atan2(want[0], want[2]) - Math.atan2(word[0], word[2]) + range(-.22, .22);
  relabel = qMul(relabel, axisAngle([0, 1, 0], turn));
  const level = between3(rotate(end, [0, headsUp ? 1 : -1, 0]), [0, 1, 0]);
  out.frames = [f.map(({ p, q }, k) => ({ p, q: qMul(k === f.length - 1 ? qMul(level, q) : q, relabel) }))];
  return out;
}
