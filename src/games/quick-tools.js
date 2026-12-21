import { h, button, card, tabs } from '../ui/components.js';
import { gameFrame } from './_engine.js';

export default {
  id: 'quick-tools', title: 'Dice, Coin and Numbers', blurb: 'Quick random helpers for any game.', group: 'fast', icon: '\uD83C\uDFB2',
  minPlayers: 1, maxPlayers: 40, pass: false, content: [],
  mount(root, ctx) {
    const f = gameFrame(root, ctx, 'Dice, Coin and Numbers', 'quick-tools');
    let mode = 'dice', max = 100;
    const big = (t) => h('div', { class: 'timer', style: 'font-size:4rem', text: t });
    const render = (result = '\u00A0') => {
      const out = big(result);
      const go = (fn) => () => { out.textContent = fn(); };
      const pad = mode === 'dice' ? h('div', { class: 'row' }, button('Roll one', { kind: 'sun', big: true, onClick: go(() => String(1 + ctx.rng.int(6))) }), button('Roll two', { kind: 'ghost', big: true, onClick: go(() => { const a = 1 + ctx.rng.int(6), b = 1 + ctx.rng.int(6); return `${a} + ${b} = ${a + b}`; }) }))
        : mode === 'coin' ? button('Flip', { kind: 'sun', big: true, block: true, onClick: go(() => (ctx.rng.chance(0.5) ? 'Heads' : 'Tails')) })
        : h('div', { class: 'stack' }, h('div', { class: 'row' }, [10, 100, 1000].map((n) => button(`1 to ${n}`, { kind: n === max ? 'sun' : 'ghost', onClick: () => { max = n; render(); } }))), button('Pick', { kind: 'sun', big: true, block: true, onClick: go(() => String(1 + ctx.rng.int(max))) }));
      f.show(tabs([{ id: 'dice', label: 'Dice' }, { id: 'coin', label: 'Coin' }, { id: 'number', label: 'Number' }], mode, (id) => { mode = id; render(); }), card([out]), pad);
    };
    render();
    return { destroy() { f.destroy(); } };
  },
};
