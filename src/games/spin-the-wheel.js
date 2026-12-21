import { h, button, card, tabs } from '../ui/components.js';
import { gameFrame } from './_engine.js';

const COLS = ['#F4B860', '#E5774B', '#B8405E', '#6E3A80', '#3D4A8C', '#1F6F7A', '#3E7A52'];

// Pure: the angle that lands slice `index` under the pointer (pointer at the top).
export function targetAngle(index, n, turns = 5) {
  const slice = 360 / n;
  return turns * 360 + (360 - (index * slice + slice / 2));
}

function wheelSvg(labels) {
  const n = labels.length, r = 150, cx = 160, cy = 160, ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 320 320'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Wheel');
  svg.style.cssText = 'width:100%;max-width:340px;display:block;margin:0 auto;transition:transform 3.2s cubic-bezier(.12,.7,.15,1)';
  const pt = (a) => [cx + r * Math.sin((a * Math.PI) / 180), cy - r * Math.cos((a * Math.PI) / 180)];
  labels.forEach((label, i) => {
    const a0 = (i * 360) / n, a1 = ((i + 1) * 360) / n;
    const [x0, y0] = pt(a0), [x1, y1] = pt(a1);
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', n === 1 ? `M${cx} ${cy - r}A${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r}Z` : `M${cx} ${cy}L${x0} ${y0}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1} ${y1}Z`);
    path.setAttribute('fill', COLS[i % COLS.length]); path.setAttribute('stroke', 'rgba(255,255,255,.35)'); path.setAttribute('stroke-width', '1');
    svg.append(path);
    const t = document.createElementNS(ns, 'text'); const mid = (a0 + a1) / 2;
    t.setAttribute('transform', `rotate(${mid} ${cx} ${cy}) translate(${cx} ${cy - r * 0.62})`);
    t.setAttribute('text-anchor', 'middle'); t.setAttribute('font-size', n > 10 ? '10' : '13'); t.setAttribute('font-weight', '700'); t.setAttribute('fill', i % COLS.length > 1 ? '#FFF8EA' : '#1A0F06');
    t.textContent = label.length > 14 ? label.slice(0, 13) + '\u2026' : label; svg.append(t);
  });
  return svg;
}

export default {
  id: 'spin-the-wheel', title: 'Spin the Wheel', blurb: 'Pick a player, a team, a level or a game at random.', group: 'fast', icon: '\uD83C\uDFA1',
  minPlayers: 1, maxPlayers: 40, pass: false, content: [],
  mount(root, ctx) {
    const f = gameFrame(root, ctx, 'Spin the Wheel', 'spin-the-wheel');
    let mode = 'players', spinning = false, rot = 0, recent = [];
    const sets = () => ({
      players: ctx.players.map((p) => p.name), teams: (ctx.teams || []).map((t) => `${t.symbol} ${t.name}`),
      levels: ['Chill', 'Spicy', 'Bold', 'Wild'], games: (ctx.games || ['Truth or Dare', 'Who Am I?', 'Charades', 'Wolves', 'Pass the Bomb']).slice(0, 12),
    });
    const render = () => {
      const labels = sets()[mode];
      const svg = wheelSvg(labels); svg.style.transform = `rotate(${rot}deg)`;
      const out = h('div', { class: 'timer', style: 'font-size:1.8rem', text: '\u00A0' });
      const spin = button('Spin', { kind: 'sun', big: true, block: true, onClick: () => {
        if (spinning) return; spinning = true; spin.disabled = true;
        let idx; do { idx = ctx.rng.int(labels.length); } while (labels.length > 3 && recent.includes(labels[idx]) && ctx.rng.chance(0.9));
        recent = [...recent, labels[idx]].slice(-Math.min(10, Math.floor(labels.length / 2)));
        rot = Math.ceil(rot / 360) * 360 + targetAngle(idx, labels.length);
        svg.style.transform = `rotate(${rot}deg)`;
        setTimeout(() => { out.textContent = labels[idx]; spinning = false; spin.disabled = false; }, 3300);
      } });
      f.show(tabs([{ id: 'players', label: 'Players' }, { id: 'teams', label: 'Teams' }, { id: 'levels', label: 'Levels' }, { id: 'games', label: 'Games' }], mode, (id) => { mode = id; render(); }),
        h('div', { style: 'position:relative' }, h('div', { style: 'text-align:center;font-size:1.6rem;line-height:1', 'aria-hidden': 'true', text: '\u25BC' }), svg), out, spin);
    };
    render();
    return { destroy() { f.destroy(); } };
  },
};
