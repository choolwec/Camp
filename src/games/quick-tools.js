import { h, button, card, tabs } from '../ui/components.js';
import { gameFrame } from './_engine.js';
import { tossStage } from '../ui/toss.js';

export default {
  id: 'quick-tools', title: 'Dice, Coin and Numbers', blurb: 'Quick random helpers for any game.', group: 'fast', icon: '\uD83C\uDFB2',
  minPlayers: 1, maxPlayers: 40, pass: false, content: [],
  mount(root, ctx) {
    const f = gameFrame(root, ctx, 'Dice, Coin and Numbers', 'quick-tools');
    let mode = 'dice', max = 100;
    const big = (t) => h('div', { class: 'timer', style: 'font-size:4rem', text: t });
    let dice = 1;
    // Set up the stage for the mode, throw on a tap, and say the result once it has landed.
    const toss = (kind) => {
      const out = h('p', { class: 'tossout', 'aria-live': 'polite', text: '\u00A0' });
      let stage, busy = false;
      const put = () => { stage = tossStage(kind, dice); stage.el.addEventListener('click', () => go()); holder.replaceChildren(stage.el); };
      const go = async (n = dice) => {
        if (busy) return;
        if (kind === 'dice' && n !== dice) { dice = n; put(); }
        busy = true; out.textContent = '\u00A0';
        let text;
        try {
          if (kind === 'coin') { const heads = ctx.rng.chance(0.5); text = heads ? 'Heads' : 'Tails'; await stage.flip(heads); }
          else { const v = Array.from({ length: dice }, () => 1 + ctx.rng.int(6)); text = dice === 1 ? String(v[0]) : `${v[0]} + ${v[1]} = ${v[0] + v[1]}`; await stage.roll(v); }
          out.textContent = text;
        } catch { /* the stage was replaced mid-throw */ }
        busy = false;
      };
      const holder = h('div');
      put();
      const pad = kind === 'coin' ? button('Flip', { kind: 'sun', big: true, block: true, onClick: () => go() })
        : h('div', { class: 'row' }, button('Roll one', { kind: 'sun', big: true, onClick: () => go(1) }), button('Roll two', { kind: 'ghost', big: true, onClick: () => go(2) }));
      return [card([holder, out]), pad];
    };
    const numbers = () => {
      const out = h('div', { class: 'timer', style: 'font-size:4rem', 'aria-live': 'polite', text: '\u00A0' });
      return [card([out]), h('div', { class: 'stack' }, h('div', { class: 'row' }, [10, 100, 1000].map((n) => button(`1 to ${n}`, { kind: n === max ? 'sun' : 'ghost', onClick: () => { max = n; render(); } }))), button('Pick', { kind: 'sun', big: true, block: true, onClick: () => { out.textContent = String(1 + ctx.rng.int(max)); } }))];
    };
    const render = () => f.show(tabs([{ id: 'dice', label: 'Dice' }, { id: 'coin', label: 'Coin' }, { id: 'number', label: 'Number' }], mode, (id) => { mode = id; render(); }), ...(mode === 'number' ? numbers() : toss(mode)));
    render();
    return { destroy() { f.destroy(); } };
  },
};
