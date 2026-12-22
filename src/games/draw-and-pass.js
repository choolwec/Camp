import { h, button, card } from '../ui/components.js';
import { gameFrame, turnOrder, passScreen, rulesCard } from './_engine.js';

const COLOURS = ['#2A1A14', '#C8372D', '#F2A65A', '#2F7D6B', '#3B5BA8'];
const NAMES = ['Brown', 'Red', 'Orange', 'Green', 'Blue'];

function canvasPad() {
  const c = h('canvas', { width: 600, height: 600, style: 'width:100%;aspect-ratio:1;border:2px solid var(--border);border-radius:16px;background:#fff;touch-action:none' });
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 600, 600); g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = 8;
  let colour = COLOURS[0], drawing = false, strokes = [], cur = null;
  const pos = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * 600 / r.width, (e.clientY - r.top) * 600 / r.height]; };
  const redraw = () => { g.fillStyle = '#fff'; g.fillRect(0, 0, 600, 600); for (const s of strokes) { g.strokeStyle = s.colour; g.beginPath(); s.pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (s.pts.length === 1) g.lineTo(s.pts[0][0] + 0.1, s.pts[0][1]); g.stroke(); } };
  c.addEventListener('pointerdown', (e) => { drawing = true; c.setPointerCapture(e.pointerId); cur = { colour, pts: [pos(e)] }; strokes.push(cur); redraw(); });
  c.addEventListener('pointermove', (e) => { if (!drawing) return; cur.pts.push(pos(e)); redraw(); });
  const up = () => { drawing = false; };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  const tools = h('div', { class: 'row' }, COLOURS.map((col, i) => h('button', { type: 'button', class: 'swatch', 'aria-label': NAMES[i], 'aria-pressed': String(i === 0), style: `background:${col}`, onClick: (e) => { colour = col; e.currentTarget.parentNode.querySelectorAll('.swatch').forEach((s) => s.setAttribute('aria-pressed', String(s === e.currentTarget))); } })),
    button('Undo', { kind: 'ghost', onClick: () => { strokes.pop(); redraw(); } }), button('Clear', { kind: 'ghost', onClick: () => { strokes = []; redraw(); } }));
  return { el: h('div', { class: 'stack' }, c, tools), image: () => c.toDataURL('image/png'), empty: () => strokes.length === 0 };
}

export default {
  id: 'draw-and-pass', title: 'Draw and Pass', blurb: 'Draw, guess, draw again. The chain gets funnier as it goes.', group: 'guess', icon: '\uD83C\uDFA8',
  minPlayers: 3, maxPlayers: 40, pass: true, content: ['words'],
  mount(root, ctx) {
    const f = gameFrame(root, ctx, 'Draw and Pass', 'draw-and-pass');
    (async () => {
      const { decks } = await ctx.content('words');
      const words = decks.filter((d) => ['zambia', 'camp', 'animals', 'bible'].includes(d.id)).flatMap((d) => d.words);
      const order = turnOrder(ctx.players, ctx.rng);
      const len = Math.min(Math.max(ctx.players.length, 4), 8);
      const chain = [];
      const step = () => {
        const i = chain.length;
        if (i >= len) return reveal();
        f.show(passScreen({ to: order.current(), onReady: () => (i % 2 === 0 ? drawTurn(i) : guessTurn(i)) }));
      };
      const advance = () => { order.advance(); step(); };
      const drawTurn = (i) => {
        const prompt = i === 0 ? ctx.rng.pick(words) : chain[i - 1].text;
        const pad = canvasPad();
        const t = f.timer({ seconds: Math.max(20, 45 - i * 3), nowFn: ctx.now });
        f.show(h('div', { class: 'eyebrow', text: `${order.current().name}: draw this` }), card([h('div', { class: 'prompt' }, h('div', { class: 'text', text: prompt }))]), pad.el, t.el,
          h('div', { class: 'muted', text: 'Stick figures are best. The timer is a guide.' }),
          button('Done drawing', { kind: 'sun', block: true, onClick: () => { chain.push({ type: 'draw', prompt, image: pad.image() }); advance(); } }));
        t.start();
      };
      const guessTurn = (i) => {
        const prev = chain[i - 1];
        const box = h('input', { type: 'text', maxlength: 60, placeholder: 'What is it?', style: 'width:100%;font:inherit;padding:12px;border-radius:12px;border:2px solid var(--border);background:var(--surface);color:var(--fg)' });
        f.show(h('div', { class: 'eyebrow', text: `${order.current().name}: what is this a drawing of?` }), h('img', { src: prev.image, alt: 'The drawing to guess', style: 'width:100%;border-radius:16px;border:2px solid var(--border)' }), box,
          button('Done', { kind: 'sun', block: true, onClick: () => { chain.push({ type: 'guess', text: box.value.trim() || '(no idea)' }); advance(); } }));
      };
      const reveal = () => f.show(h('h2', { text: 'The chain' }), ...chain.map((c, i) => card(c.type === 'draw'
        ? [h('div', { class: 'eyebrow', text: i === 0 ? `Started as: ${c.prompt}` : `Drawing of: ${c.prompt}` }), h('img', { src: c.image, alt: 'A drawing', style: 'width:100%;border-radius:12px' })]
        : [h('div', { class: 'eyebrow', text: 'Guessed' }), h('div', { class: 'text', style: 'font:600 1.3rem var(--font-display)', text: c.text })])),
        button('Play again', { kind: 'sun', block: true, onClick: () => { chain.length = 0; step(); } }), button('Finish game', { kind: 'ghost', block: true, onClick: () => ctx.back() }));
      f.show(h('p', { class: 'muted', text: blurb() }), rulesCard(['The first person draws a secret word. The next person sees only the drawing and writes what they think it is. Then the next person draws that guess.', 'Keep going. At the end the whole chain is revealed.', 'Not an artist? Perfect. Stick figures are best.']), button('Start', { kind: 'sun', big: true, block: true, onClick: step }));
      function blurb() { return 'Draw, guess, draw again. The chain gets funnier as it goes.'; }
    })();
    return { destroy() { f.destroy(); } };
  },
};
