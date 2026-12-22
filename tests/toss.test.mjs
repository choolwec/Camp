import test from 'node:test';
import assert from 'node:assert/strict';
import { createRng } from '../src/lib/rng.js';
import { throwDice, flipCoin, rotate, DIE_FACES } from '../src/lib/toss-sim.js';

const box = { x: 120, z: 85 };
const rnd = (seed) => { const r = createRng(seed); return () => r.int(1000000) / 1000000; };
const last = (f) => f[f.length - 1];

test('thrown dice settle flat, on the table, showing the number that was drawn', () => {
  const r = rnd('dice');
  let from = [{ p: [-55, 34, 0], q: [1, 0, 0, 0] }, { p: [55, 34, 0], q: [1, 0, 0, 0] }];
  for (let i = 0; i < 60; i++) {
    const values = [1 + (i % 6), 6 - (i % 6)];
    const { frames } = throwDice({ from, values, side: 68, box, rnd: r });
    frames.forEach((f, k) => {
      const end = last(f);
      assert.ok(rotate(end.q, DIE_FACES[values[k]])[1] > .99, `throw ${i}: die ${k} does not show ${values[k]}`);
      assert.ok(Math.abs(end.p[1] - 34) < 4 && Math.abs(end.p[0]) < box.x && Math.abs(end.p[2]) < box.z, `throw ${i}: die ${k} is not resting on the table`);
      assert.ok(f.length > 30 && f.length < 241);
    });
    from = frames.map(last);
  }
});

test('a flipped coin lands flat on the side that was drawn', () => {
  const r = rnd('coin');
  let from = { p: [0, 5, 0], q: [1, 0, 0, 0] };
  for (let i = 0; i < 60; i++) {
    const heads = i % 3 !== 0;
    const { frames: [f] } = flipCoin({ from, heads, r: 56, thick: 10, box, rnd: r });
    const end = last(f);
    assert.ok(rotate(end.q, [0, 1, 0])[1] * (heads ? 1 : -1) > .99, `flip ${i} shows the wrong side or did not land flat`);
    assert.ok(end.p[1] < 9, `flip ${i} is not on the table`);
    assert.ok(Math.max(...f.map((x) => x.p[1])) > 90, `flip ${i} did not leave the table`);
    from = end;
  }
});
