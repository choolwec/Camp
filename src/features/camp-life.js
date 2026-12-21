// The camp life screens: stamp hunt, people met, awards, fire words, letter, wrapped.
// mount(root, ctx) -> { destroy }. ctx: content(), now(), store, back(), go(id), getMe(), setMe(m), record(partial), events().
import { h, screen, card, button, chip, emptyState, toast, celebrate, progress } from '../ui/components.js';
import { icon } from '../ui/icons.js';
import { haptic, sound } from '../ui/motion.js';
import { newId } from '../lib/ids.js';
import { pack, qrSvg } from '../lib/qrcodec.js';
import { toEpochDT } from '../lib/time.js';
import { redeem, tallyAwards, wrapped } from './camp-life-logic.js';

const out = (root, ctx, title, ...kids) => { root.replaceChildren(screen(title, { back: ctx.back }, ...kids)); return { destroy() { root.replaceChildren(); } }; };
// The pages that keep a record need a first name, asked once. Nothing else about the camper is stored here.
function needName(root, ctx, then) {
  const name = h('input', { class: 'input', placeholder: 'Your first name', 'aria-label': 'Your name', autocomplete: 'off', maxlength: '30', enterkeyhint: 'done' });
  const msg = h('p', { class: 'warnline', role: 'alert' });
  let inner = null;
  const submit = async () => {
    const n = name.value.trim(); if (!n) { msg.textContent = 'Type your name first.'; return; }
    await ctx.setMe({ cid: newId(ctx.now()), name: n });
    inner = await then(root, ctx);
  };
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
  out(root, ctx, 'What is your name?', h('p', { class: 'lead', text: 'Asked once, so this phone can keep your stamps, votes and friends.' }), card([h('label', { class: 'fld' }, 'Your name', name), msg, button('Save my name', { kind: 'sun', big: true, block: true, onClick: submit })]));
  return { destroy() { if (inner) inner.destroy(); else root.replaceChildren(); } };
}

const hue = (str) => { let n = 0; for (const c of String(str)) n = (n * 31 + c.charCodeAt(0)) % 360; return n; };
const avatar = (name) => h('span', { class: 'avatar', style: `--h:${hue(name)}`, text: (String(name).trim()[0] || '?').toUpperCase() });

export async function hunt(root, ctx) {
  const me = await ctx.getMe(); if (!me) return needName(root, ctx, hunt);
  const [data] = await Promise.all([ctx.content('hunt')]);
  const input = h('input', { class: 'input codein', placeholder: 'SECRET WORD', 'aria-label': 'Codeword', autocomplete: 'off', autocapitalize: 'characters' });
  const grid = h('div', { class: 'stamps' }), meter = h('div'), msg = h('p', { class: 'scanmsg', role: 'status' });
  const paint = () => {
    const have = new Set(ctx.events().filter((e) => e.type === 'stamp' && e.cid === me.cid).map((e) => e.ref));
    meter.replaceChildren(h('b', { class: 'big', text: `${have.size} of ${data.stations.length} stamps` }), progress((have.size / data.stations.length) * 100));
    grid.replaceChildren(...data.stations.map((s, i) => { const f = have.has(s.id); return h('div', { class: `stamp${f ? ' got' : ''}`, style: `--n:${i}` }, h('div', { class: 'seal', html: icon(f ? 'check' : 'stamp') }), h('small', { class: 'tier', text: f ? 'Found' : s.tier }), h('p', { text: s.clue })); }));
  };
  const submit = async () => {
    const r = redeem(data, ctx.events(), me.cid, input.value);
    if (!r.ok) { msg.textContent = r.reason; haptic(30); return; }
    if (r.already) { msg.textContent = 'You already found that one.'; return; }
    await ctx.record({ type: 'stamp', cid: me.cid, who: me.name, ref: r.station.id, reason: 'Stamp hunt' });
    input.value = ''; msg.textContent = 'Found it! Stamp collected.'; celebrate(); paint();
  };
  paint();
  return out(root, ctx, 'Stamp hunt', card([meter], { hero: true }), card([h('h3', { text: 'Found a station?' }), h('p', { class: 'muted', text: 'Each station has a secret word. Type it in to collect the stamp.' }), input, msg, button('Collect stamp', { kind: 'sun', big: true, block: true, onClick: submit })]), grid);
}

export async function people(root, ctx) {
  const me = await ctx.getMe(); if (!me) return needName(root, ctx, people);
  const mine = pack('card', { c: me.cid, n: me.name })[0];
  const album = h('div', { class: 'album' });
  const paint = () => {
    const met = ctx.events().filter((e) => e.type === 'met' && e.cid === me.cid);
    album.replaceChildren(h('h3', { text: `Friends met: ${met.length}` }), met.length ? h('div', { class: 'faces' }, ...met.map((e) => h('div', { class: 'face' }, avatar(e.meta?.name || e.ref), h('span', { text: e.meta?.name || 'Friend' })))) : h('p', { class: 'muted', text: 'Nobody yet. Scan a friend\'s card to start your album.' }));
  };
  paint();
  return out(root, ctx, 'People met',
    h('div', { class: 'pass' }, h('div', { class: 'passtop' }, h('b', { text: 'Higher Ground 2026' })), h('div', { class: 'qrbox', html: qrSvg(mine, { cell: 6, margin: 3 }) }), h('h2', { text: me.name }), h('p', { class: 'muted', text: 'Show this to a new friend to scan.' })),
    button('Scan a friend', { kind: 'sun', big: true, block: true, onClick: () => ctx.go('scan') }), card([album]));
}

export async function awards(root, ctx) {
  const me = await ctx.getMe(); if (!me) return needName(root, ctx, awards);
  const data = await ctx.content('awards'), camp = await ctx.content('camp');
  const reveal = toEpochDT(camp.awardsReveal || '2026-12-26T20:00');
  const showWinners = ctx.now() >= reveal;
  const list = h('div', { class: 'stack' });
  const paint = () => {
    const tally = tallyAwards(ctx.events(), data);
    list.replaceChildren(...tally.map((a) => {
      const voted = ctx.events().some((e) => e.type === 'vote' && e.cid === me.cid && e.ref === a.id);
      const inp = h('input', { class: 'input', placeholder: 'Who gets it?', 'aria-label': `Nominee for ${a.category}` });
      return card([h('div', { class: 'row nowrap' }, h('span', { class: 'ib big', html: icon('trophy') }), h('div', {}, h('h3', { text: a.category, style: 'margin:0' }), h('p', { class: 'muted', text: a.text, style: 'margin:2px 0 0' }))),
        showWinners ? h('div', { class: 'winner', text: a.winner ? `Winner: ${a.winner}` : 'No votes' }) : voted ? h('p', { class: 'okline', text: 'Your vote is in.' }) : h('div', { class: 'stack', style: 'margin-top:12px' }, inp, button('Vote', { kind: 'sun', block: true, onClick: async () => { if (!inp.value.trim()) return; await ctx.record({ type: 'vote', cid: me.cid, who: me.name, ref: a.id, reason: 'Awards vote', meta: { nominee: inp.value.trim() } }); celebrate(); paint(); } }))]);
    }));
  };
  paint();
  return out(root, ctx, 'Awards Night', h('p', { class: 'lead', text: showWinners ? 'The winners are in!' : 'Vote for the people who made camp special. Winners are shown at Awards Night.' }), list,
    showWinners ? null : button('Send my votes to a leader', { kind: 'ghost', block: true, onClick: () => ctx.go('share') }));
}

async function writer(root, ctx, opts) {
  const { title, kind, promptKind, note, label } = opts;
  const me = await ctx.getMe(); if (!me) return needName(root, ctx, (r, c) => writer(r, c, opts));
  const prompts = (await ctx.content('prompts')).items.filter((p) => p.kind === promptKind);
  const prompt = prompts[Math.floor(Math.random() * prompts.length)];
  const ta = h('textarea', { class: 'input paper', rows: 7, placeholder: 'Write here...', 'aria-label': label });
  const old = await ctx.store.get(`words:${kind}`, []);
  return out(root, ctx, title, h('p', { class: 'lead', text: note }), prompt ? h('div', { class: 'promptnote' }, h('span', { class: 'tack' }), prompt.text) : null, ta,
    button('Save it', { kind: 'sun', big: true, block: true, onClick: async () => { const t = ta.value.trim(); if (!t) return; await ctx.store.set(`words:${kind}`, [...old, { t: ctx.now(), text: t }]); await ctx.record({ type: 'letter', cid: me.cid, who: me.name, ref: kind, reason: label, meta: { kind } }); ta.value = ''; toast('Saved on this phone'); celebrate(); } }),
    old.length ? h('div', { class: 'stack' }, h('div', { class: 'grouphead', text: 'Saved on this phone' }), ...old.map((o) => h('div', { class: 'saved', text: o.text }))) : null);
}
export const fireWords = (root, ctx) => writer(root, ctx, { title: 'Fire Words', kind: 'fire', promptKind: 'fire', label: 'Fire words', note: 'Write a few words for the fire. What you write stays on your phone. Nothing is sent to anyone.' });
export const letter = (root, ctx) => writer(root, ctx, { title: 'Letter to 2030 me', kind: 'letter', promptKind: 'letter', label: 'Letter', note: 'Write to the person you will be in 2030. It stays on this phone only.' });

export async function wrappedPage(root, ctx) {
  const me = await ctx.getMe(); if (!me) return needName(root, ctx, wrappedPage);
  const [camp, huntData] = await Promise.all([ctx.content('camp'), ctx.content('hunt')]);
  const w = wrapped(ctx.events(), me.cid, camp, huntData, me.name);
  const page = (n, ...kids) => h('section', { class: `pcard p${n}` }, h('div', { class: 'pinner' }, ...kids, h('small', { class: 'pfoot', text: `Higher Ground 2026  ${n} of 4` })));
  const num = (v) => h('div', { class: 'num', text: String(v) });
  const lab = (t) => h('div', { class: 'lab', text: t });
  const badges = w.badges.length ? w.badges.map((b) => b.name).join(', ') : 'Keep going';
  const story = h('div', { class: 'story' },
    page(1, h('div', { class: 'eyebrow', text: 'Camp passport' }), h('h2', { text: `${w.name}'s camp` }), lab(camp.location.name), h('p', { class: 'hint', text: 'Swipe to turn the page' })),
    page(2, num(w.stamps), lab(`of ${w.stations} stations found`)),
    page(3, num(w.met), lab('people met')),
    page(4, num(w.badges.length), lab(w.badges.length === 1 ? 'badge earned' : 'badges earned'), h('p', { class: 'muted', text: badges })));
  const dots = h('div', { class: 'dots', 'aria-hidden': 'true' }, ...[0, 1, 2, 3].map((i) => h('i', { class: i ? '' : 'on' })));
  let at = 0;
  story.addEventListener('scroll', () => { const i = Math.round(story.scrollLeft / Math.max(1, story.clientWidth)); if (i !== at) { at = i; haptic(8); sound('tick'); dots.querySelectorAll('i').forEach((d, k) => d.classList.toggle('on', k === i)); } }, { passive: true });
  root.replaceChildren(story, dots, h('button', { class: 'iconbtn storyclose', type: 'button', 'aria-label': 'Close', onClick: ctx.back, html: icon('close') }));
  celebrate();
  return { destroy() { root.replaceChildren(); } };
}

export const LIFE_PAGES = { hunt, people, awards, 'fire-words': fireWords, letter, wrapped: wrappedPage };
