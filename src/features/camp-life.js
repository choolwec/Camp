// The camp life screens: join a team, points board, stamp hunt, people met, awards, fire words, letter, wrapped.
// mount(root, ctx) -> { destroy }. ctx: content(), now(), store, back(), go(id), getMe(), setMe(m), record(partial), events().
import { h, screen, card, button, chip, emptyState, toast, celebrate, progress } from '../ui/components.js';
import { icon } from '../ui/icons.js';
import { crest } from '../ui/art.js';
import { haptic, countUp, sound } from '../ui/motion.js';
import { newId } from '../lib/ids.js';
import { formatCode } from '../lib/teamcode.js';
import { pack, createAssembler, qrSvg, scan } from '../lib/qrcodec.js';
import { toEpochDT } from '../lib/time.js';
import { joinWithCode, redeem, board, tallyAwards, wrapped, badgesEarned, camperStats } from './camp-life-logic.js';

const out = (root, ctx, title, ...kids) => { root.replaceChildren(screen(title, { back: ctx.back }, ...kids)); return { destroy() { root.replaceChildren(); } }; };
const needJoin = (root, ctx) => out(root, ctx, 'Join first', emptyState('Join your team first', 'Enter your team code card on the Join screen.'), button('Join a team', { kind: 'sun', block: true, onClick: () => ctx.go('join') }));

const hue = (str) => { let n = 0; for (const c of String(str)) n = (n * 31 + c.charCodeAt(0)) % 360; return n; };
const avatar = (name) => h('span', { class: 'avatar', style: `--h:${hue(name)}`, text: (String(name).trim()[0] || '?').toUpperCase() });

export async function join(root, ctx) {
  const camp = await ctx.content('camp');
  const me = await ctx.getMe();
  if (me) {
    const t = camp.teams.find((x) => x.id === me.teamId);
    return out(root, ctx, 'Your team', h('div', { class: 'teamreveal', style: `--team:${t.colour}` }, h('div', { class: 'crestwrap', html: crest(t, 'reveal-in') }), h('div', { class: 'eyebrow', text: `Welcome, ${me.name}` }), h('h2', { text: `Team ${t.name}` }), h('p', { class: 'mottoline', text: t.motto }), h('p', { class: 'muted', text: `Your code: ${formatCode(me.code)}` })), button('Go to my team', { kind: 'sun', block: true, onClick: () => ctx.go('team') }));
  }
  const name = h('input', { class: 'input', placeholder: 'Your first name', 'aria-label': 'Your name', autocomplete: 'off' });
  const code = h('input', { class: 'input codein', placeholder: 'ABC-DEF', 'aria-label': 'Team code', autocapitalize: 'characters', autocomplete: 'off', maxlength: '8' });
  const msg = h('p', { class: 'warnline', role: 'alert' });
  const submit = async () => {
    const n = name.value.trim(); if (!n) { msg.textContent = 'Type your name first.'; return; }
    const r = joinWithCode(camp, code.value);
    if (!r.ok) { msg.textContent = r.reason; haptic(30); return; }
    await ctx.setMe({ cid: newId(ctx.now()), name: n, teamId: r.team.id, code: r.code });
    await join(root, ctx); celebrate();
  };
  return out(root, ctx, 'Join your team', h('p', { class: 'lead', text: 'Your team code is on the card a leader gave you. Type it in to find out which team you are on.' }), card([h('label', { class: 'fld' }, 'Your name', name), h('label', { class: 'fld' }, 'Team code', code), msg, button('Find my team', { kind: 'sun', big: true, block: true, onClick: submit })]));
}

export async function pointsBoard(root, ctx) {
  const [camp, rules] = await Promise.all([ctx.content('camp'), ctx.content('rules')]);
  const reveal = toEpochDT(camp.awardsReveal || '2026-12-26T20:00');
  const body = h('div', { class: 'lanes' });
  const paint = () => {
    const b = board(ctx.events(), rules, camp, ctx.now(), reveal);
    const max = Math.max(1, ...b.rows.map((r) => r.total || 0));
    body.replaceChildren(...b.rows.map((r, i) => {
      const hid = r.hidden, w = hid ? 58 : Math.max(6, ((r.total || 0) / max) * 100);
      const score = h('b', { class: 'score', text: hid ? '? pts' : '' });
      if (!hid) { const n = h('span'); score.append(n, ' pts'); countUp(n, r.total || 0); }
      const lane = h('div', { class: `lane${hid ? ' secret' : ''}`, style: `--team:${r.team.colour || '#F4B860'};--n:${i}` },
        h('span', { class: 'rank', text: hid ? '?' : String(r.rank) }),
        h('span', { class: 'lcrest', html: hid ? icon('moon') : crest(r.team) }),
        h('div', { class: 'lmain' }, h('span', { class: 'lname', text: hid ? 'Secret team' : r.team.name }), h('div', { class: 'track' }, h('div', { class: 'run', style: 'width:0%' }))),
        score);
      requestAnimationFrame(() => requestAnimationFrame(() => { lane.querySelector('.run').style.width = `${w}%`; }));
      return lane;
    }));
    return b.hidden;
  };
  const hidden = paint();
  const snap = await ctx.store.get('lbSnap', null);
  const snapCard = snap ? card([h('h3', { text: `Latest from the leaders, ${new Date(snap.t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` }), ...snap.rows.map((r) => { const t = camp.teams.find((x) => x.id === r.team); return h('div', { class: 'row between' }, h('span', { text: `${r.rank}. ${t ? t.symbol + ' ' + t.name : r.team}` }), h('strong', { text: r.total == null ? 'Secret until Awards Night' : `${r.total} pts` })); })]) : null;
  return out(root, ctx, 'Team points', hidden ? h('div', { class: 'secretbanner' }, 'The top three stay secret until Awards Night!') : null, body, snapCard, h('p', { class: 'muted', text: 'Points show what this phone knows. Send your scores to a leader to add yours to the camp total.' }), h('div', { class: 'row' }, button('Send my scores', { kind: 'sun', onClick: () => ctx.go('share') }), button('Scan a code', { kind: 'ghost', onClick: () => ctx.go('scan') })));
}

export async function hunt(root, ctx) {
  const me = await ctx.getMe(); if (!me) return needJoin(root, ctx);
  const [data] = await Promise.all([ctx.content('hunt')]);
  const input = h('input', { class: 'input codein', placeholder: 'SECRET WORD', 'aria-label': 'Codeword', autocomplete: 'off', autocapitalize: 'characters' });
  const grid = h('div', { class: 'stamps' }), meter = h('div'), msg = h('p', { class: 'scanmsg', role: 'status' });
  const paint = () => {
    const have = new Set(ctx.events().filter((e) => e.type === 'stamp' && e.cid === me.cid).map((e) => e.ref));
    meter.replaceChildren(h('b', { class: 'big', text: `${have.size} of ${data.stations.length} stamps` }), progress((have.size / data.stations.length) * 100));
    grid.replaceChildren(...data.stations.map((s, i) => { const f = have.has(s.id); return h('div', { class: `stamp${f ? ' got' : ''}`, style: `--n:${i}` }, h('div', { class: 'seal', html: icon(f ? 'check' : 'stamp') }), h('small', { class: 'tier', text: f ? `+${s.points} points` : `${s.tier} \u00B7 ${s.points} pts` }), h('p', { text: s.clue })); }));
  };
  const submit = async () => {
    const r = redeem(data, ctx.events(), me.cid, input.value);
    if (!r.ok) { msg.textContent = r.reason; haptic(30); return; }
    if (r.already) { msg.textContent = 'You already found that one.'; return; }
    await ctx.record({ type: 'stamp', cid: me.cid, who: me.name, team: me.teamId, ref: r.station.id, reason: 'Stamp hunt' });
    await ctx.record({ type: 'points', cid: me.cid, who: me.name, team: me.teamId, pts: r.station.points, reason: `Station ${r.station.id}`, ref: r.station.id, meta: { cat: 'hunt' } });
    input.value = ''; msg.textContent = `Found it! +${r.station.points} points for your team.`; celebrate(); paint();
  };
  paint();
  return out(root, ctx, 'Stamp hunt', card([meter], { hero: true }), card([h('h3', { text: 'Found a station?' }), h('p', { class: 'muted', text: 'Each station has a secret word. Type it in to collect the stamp.' }), input, msg, button('Collect stamp', { kind: 'sun', big: true, block: true, onClick: submit })]), grid);
}

export async function people(root, ctx) {
  const me = await ctx.getMe(); if (!me) return needJoin(root, ctx);
  const camp = await ctx.content('camp'); const t = camp.teams.find((x) => x.id === me.teamId);
  const mine = pack('card', { c: me.cid, n: me.name })[0];
  const album = h('div', { class: 'album' });
  const paint = () => {
    const met = ctx.events().filter((e) => e.type === 'met' && e.cid === me.cid);
    album.replaceChildren(h('h3', { text: `Friends met: ${met.length}` }), met.length ? h('div', { class: 'faces' }, ...met.map((e) => h('div', { class: 'face' }, avatar(e.meta?.name || e.ref), h('span', { text: e.meta?.name || 'Friend' })))) : h('p', { class: 'muted', text: 'Nobody yet. Scan a friend\'s card to start your album.' }));
  };
  paint();
  return out(root, ctx, 'People met',
    h('div', { class: 'pass', style: `--team:${t.colour}` }, h('div', { class: 'passtop' }, h('span', { text: t.symbol }), h('b', { text: `Team ${t.name}` })), h('div', { class: 'qrbox', html: qrSvg(mine, { cell: 6, margin: 3 }) }), h('h2', { text: me.name }), h('p', { class: 'muted', text: 'Show this to a new friend to scan.' })),
    button('Scan a friend', { kind: 'sun', big: true, block: true, onClick: () => ctx.go('scan') }), card([album]));
}

export async function awards(root, ctx) {
  const me = await ctx.getMe(); if (!me) return needJoin(root, ctx);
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
  return out(root, ctx, 'Awards Night', h('p', { class: 'lead', text: showWinners ? 'The winners are in!' : 'Vote for the people who made camp special. Winners are shown at Awards Night.' }), list);
}

async function writer(root, ctx, { title, kind, promptKind, note, label, icon: ic }) {
  const me = await ctx.getMe(); if (!me) return needJoin(root, ctx);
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
  const me = await ctx.getMe(); if (!me) return needJoin(root, ctx);
  const [camp, huntData] = await Promise.all([ctx.content('camp'), ctx.content('hunt')]);
  const w = wrapped(ctx.events(), me.cid, camp, huntData, me.name);
  const team = camp.teams.find((t) => t.id === me.teamId);
  const card5 = (n, ...kids) => h('section', { class: `pcard p${n}` }, h('div', { class: 'pinner' }, ...kids, h('small', { class: 'pfoot', text: `Higher Ground 2026  ${n} of 5` })));
  const num = (v) => h('div', { class: 'num', text: String(v) });
  const lab = (t) => h('div', { class: 'lab', text: t });
  const badges = w.badges.length ? w.badges.map((b) => b.name).join(', ') : 'Keep going';
  const story = h('div', { class: 'story' },
    card5(1, h('div', { class: 'eyebrow', text: 'Camp passport' }), h('div', { class: 'crestwrap', html: crest(team, 'float') }), h('h2', { text: `${w.name}'s camp` }), lab(`Team ${team.name}`), h('p', { class: 'hint', text: 'Swipe to turn the page' })),
    card5(2, num(w.points), lab('points earned for your team')),
    card5(3, num(w.stamps), lab(`of ${w.stations} stations found`)),
    card5(4, num(w.met), lab('people met')),
    card5(5, num(w.badges.length), lab(w.badges.length === 1 ? 'badge earned' : 'badges earned'), h('p', { class: 'muted', text: badges })));
  const dots = h('div', { class: 'dots', 'aria-hidden': 'true' }, ...[0, 1, 2, 3, 4].map((i) => h('i', { class: i ? '' : 'on' })));
  let at = 0;
  story.addEventListener('scroll', () => { const i = Math.round(story.scrollLeft / Math.max(1, story.clientWidth)); if (i !== at) { at = i; haptic(8); sound('tick'); dots.querySelectorAll('i').forEach((d, k) => d.classList.toggle('on', k === i)); } }, { passive: true });
  root.replaceChildren(story, dots, h('button', { class: 'iconbtn storyclose', type: 'button', 'aria-label': 'Close', onClick: ctx.back, html: icon('close') }));
  celebrate();
  return { destroy() { root.replaceChildren(); } };
}

export const LIFE_PAGES = { join, points: pointsBoard, hunt, people, awards, 'fire-words': fireWords, letter, wrapped: wrappedPage };
