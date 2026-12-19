// The camp life screens: join a team, points board, stamp hunt, people met, awards, fire words, letter, wrapped.
// mount(root, ctx) -> { destroy }. ctx: content(), now(), store, back(), go(id), getMe(), setMe(m), record(partial), events().
import { h, screen, card, button, chip, emptyState, toast, celebrate } from '../ui/components.js';
import { newId } from '../lib/ids.js';
import { formatCode } from '../lib/teamcode.js';
import { pack, createAssembler, qrSvg, scan } from '../lib/qrcodec.js';
import { toEpochDT } from '../lib/time.js';
import { joinWithCode, redeem, board, tallyAwards, wrapped, badgesEarned, camperStats } from './camp-life-logic.js';

const out = (root, ctx, title, ...kids) => { root.replaceChildren(screen(title, { back: ctx.back }, ...kids)); return { destroy() { root.replaceChildren(); } }; };
const needJoin = (root, ctx) => out(root, ctx, 'Join first', emptyState('Join your team first', 'Enter your team code card on the Join screen.'), button('Join a team', { kind: 'sun', block: true, onClick: () => ctx.go('join') }));

export async function join(root, ctx) {
  const camp = await ctx.content('camp');
  const me = await ctx.getMe();
  if (me) return out(root, ctx, 'Your team', teamCard(camp, me), button('Done', { block: true, onClick: ctx.back }));
  const name = h('input', { class: 'input', placeholder: 'Your first name', 'aria-label': 'Your name', autocomplete: 'off' });
  const code = h('input', { class: 'input', placeholder: 'ABC-DEF', 'aria-label': 'Team code', autocapitalize: 'characters', autocomplete: 'off' });
  const msg = h('p', { class: 'muted', role: 'alert' });
  const submit = async () => {
    const n = name.value.trim(); if (!n) { msg.textContent = 'Type your name first.'; return; }
    const r = joinWithCode(camp, code.value);
    if (!r.ok) { msg.textContent = r.reason; return; }
    await ctx.setMe({ cid: newId(ctx.now()), name: n, teamId: r.team.id, code: r.code });
    join(root, ctx);
  };
  return out(root, ctx, 'Join your team', card([h('label', {}, 'Name', name), h('label', {}, 'Team code from your card', code), msg, button('Join', { kind: 'sun', block: true, onClick: submit })]));
}
const teamCard = (camp, me) => { const t = camp.teams.find((x) => x.id === me.teamId); return card([h('div', { class: 'eyebrow', text: me.name }), h('h2', { text: `${t.symbol} ${t.name}` }), h('p', { text: t.motto }), h('p', { class: 'muted', text: `Code ${formatCode(me.code)}` })], { hero: true }); };

export async function pointsBoard(root, ctx) {
  const [camp, rules] = await Promise.all([ctx.content('camp'), ctx.content('rules')]);
  const reveal = toEpochDT(camp.awardsReveal || '2026-12-26T20:00');
  const body = h('div');
  const paint = () => {
    const b = board(ctx.events(), rules, camp, ctx.now(), reveal);
    body.replaceChildren(b.hidden ? card([h('p', { text: 'The top three stay secret until Awards Night.' })], { hero: true }) : null,
      ...b.rows.map((r) => card([h('div', { class: 'row' }, h('h3', { text: `${r.hidden ? '?' : r.rank}. ${r.team.symbol || ''} ${r.team.name}` }), h('strong', { text: r.total == null ? 'Hidden' : `${r.total} pts` }))])));
  };
  paint();
  const snap = await ctx.store.get('lbSnap', null);
  const snapCard = snap ? card([h('h3', { text: `Latest from the leaders, ${new Date(snap.t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` }), ...snap.rows.map((r) => { const t = camp.teams.find((x) => x.id === r.team); return h('div', { class: 'row' }, h('span', { text: `${r.rank}. ${t ? t.symbol + ' ' + t.name : r.team}` }), h('strong', { text: r.total == null ? 'Secret until Awards Night' : `${r.total} pts` })); })]) : null;
  return out(root, ctx, 'Team points', body, snapCard, h('div', { class: 'row' }, button('Scan a code', { kind: 'ghost', onClick: () => ctx.go('scan') }), button('Send my scores', { kind: 'ghost', onClick: () => ctx.go('share') })));
}

export async function hunt(root, ctx) {
  const me = await ctx.getMe(); if (!me) return needJoin(root, ctx);
  const [data, camp] = await Promise.all([ctx.content('hunt'), ctx.content('camp')]);
  const input = h('input', { class: 'input', placeholder: 'Codeword', 'aria-label': 'Codeword', autocomplete: 'off', autocapitalize: 'characters' });
  const list = h('div'), msg = h('p', { class: 'muted', role: 'alert' });
  const paint = () => {
    const have = new Set(ctx.events().filter((e) => e.type === 'stamp' && e.cid === me.cid).map((e) => e.ref));
    list.replaceChildren(...data.stations.map((s) => card([h('div', { class: 'eyebrow', text: have.has(s.id) ? `Found, ${s.points} pts` : `${s.tier}, ${s.points} pts` }), h('p', { text: have.has(s.id) ? s.clue : s.clue })])));
  };
  const submit = async () => {
    const r = redeem(data, ctx.events(), me.cid, input.value);
    if (!r.ok) { msg.textContent = r.reason; return; }
    if (r.already) { msg.textContent = 'You already found that one.'; return; }
    await ctx.record({ type: 'stamp', cid: me.cid, who: me.name, team: me.teamId, ref: r.station.id, reason: 'Stamp hunt' });
    await ctx.record({ type: 'points', cid: me.cid, who: me.name, team: me.teamId, pts: r.station.points, reason: `Station ${r.station.id}`, ref: r.station.id, meta: { cat: 'hunt' } });
    input.value = ''; msg.textContent = `Found it! +${r.station.points} points for your team.`; toast('Station found'); celebrate(); paint();
  };
  paint();
  return out(root, ctx, 'Stamp hunt', card([input, msg, button('Check codeword', { kind: 'sun', block: true, onClick: submit })]), list);
}

export async function people(root, ctx) {
  const me = await ctx.getMe(); if (!me) return needJoin(root, ctx);
  const mine = pack('card', { c: me.cid, n: me.name })[0];
  const metList = h('div'), msg = h('p', { class: 'muted', role: 'alert' });
  const names = new Map();
  const paint = () => {
    const met = ctx.events().filter((e) => e.type === 'met' && e.cid === me.cid);
    metList.replaceChildren(h('h3', { text: `People met: ${met.length}` }), ...met.map((e) => h('p', { text: e.who2 || e.meta?.name || e.ref })));
  };
  const accept = async (text) => {
    const r = createAssembler().add(text);
    if (r.state !== 'complete' || r.kind !== 'card') { msg.textContent = 'That is not a camper card.'; return false; }
    const { c, n } = r.data;
    if (c === me.cid) { msg.textContent = 'That is your own card.'; return false; }
    if (ctx.events().some((e) => e.type === 'met' && e.cid === me.cid && e.ref === c)) { msg.textContent = `You already met ${n}.`; return false; }
    await ctx.record({ type: 'met', cid: me.cid, who: me.name, team: me.teamId, ref: c, reason: 'People met', meta: { name: n } });
    msg.textContent = `Met ${n}!`; paint(); return true;
  };
  const paste = h('input', { class: 'input', placeholder: 'Paste a friend\'s card code', 'aria-label': 'Card code' });
  const video = h('video', { playsinline: '', muted: '', style: 'width:100%;border-radius:12px;display:none' });
  let stream = null, stop = false;
  const startScan = async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      video.srcObject = stream; video.style.display = 'block'; await video.play();
      const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
      const tick = async () => {
        if (stop) return;
        if (video.videoWidth) { cv.width = video.videoWidth; cv.height = video.videoHeight; g.drawImage(video, 0, 0); const t = await scan(g.getImageData(0, 0, cv.width, cv.height)); if (t && await accept(t)) { halt(); return; } }
        setTimeout(tick, 250);
      };
      tick();
    } catch { msg.textContent = 'The camera is not available. Paste the code instead.'; }
  };
  const halt = () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); video.style.display = 'none'; };
  paint();
  const p = out(root, ctx, 'People met',
    card([h('h3', { text: 'Your card' }), h('div', { html: qrSvg(mine), style: 'max-width:260px;margin:auto' }), h('p', { class: 'muted', text: 'Let a new friend scan this. You can also copy the code.' }), button('Copy my code', { kind: 'ghost', block: true, onClick: () => { navigator.clipboard?.writeText(mine); toast('Copied'); } })]),
    card([button('Scan a friend', { kind: 'sun', block: true, onClick: startScan }), video, paste, button('Add pasted code', { kind: 'ghost', block: true, onClick: async () => { if (await accept(paste.value)) paste.value = ''; } }), msg]), metList);
  return { destroy() { halt(); p.destroy(); } };
}

export async function awards(root, ctx) {
  const me = await ctx.getMe(); if (!me) return needJoin(root, ctx);
  const data = await ctx.content('awards'), camp = await ctx.content('camp');
  const reveal = toEpochDT(camp.awardsReveal || '2026-12-26T20:00');
  const showWinners = ctx.now() >= reveal;
  const list = h('div');
  const paint = () => {
    const tally = tallyAwards(ctx.events(), data);
    list.replaceChildren(...tally.map((a) => {
      const voted = ctx.events().some((e) => e.type === 'vote' && e.cid === me.cid && e.ref === a.id);
      const inp = h('input', { class: 'input', placeholder: 'Who gets it?', 'aria-label': `Nominee for ${a.category}` });
      return card([h('h3', { text: a.category }), h('p', { class: 'muted', text: a.text }),
        showWinners ? h('p', { text: a.winner ? `Winner: ${a.winner}` : 'No votes' }) : voted ? h('p', { text: 'Your vote is in.' }) : h('div', {}, inp, button('Vote', { kind: 'sun', block: true, onClick: async () => { if (!inp.value.trim()) return; await ctx.record({ type: 'vote', cid: me.cid, who: me.name, ref: a.id, reason: 'Awards vote', meta: { nominee: inp.value.trim() } }); paint(); } }))]);
    }));
  };
  paint();
  return out(root, ctx, 'Awards Night', list);
}

async function writer(root, ctx, { title, kind, promptKind, note, label }) {
  const me = await ctx.getMe(); if (!me) return needJoin(root, ctx);
  const prompts = (await ctx.content('prompts')).items.filter((p) => p.kind === promptKind);
  const prompt = prompts[Math.floor(Math.random() * prompts.length)];
  const ta = h('textarea', { class: 'input', rows: 6, placeholder: prompt ? prompt.text : 'Write here', 'aria-label': label });
  const old = await ctx.store.get(`words:${kind}`, []);
  return out(root, ctx, title, h('p', { class: 'muted', text: note }), card([prompt ? h('p', { text: prompt.text }) : null, ta,
    button('Save', { kind: 'sun', block: true, onClick: async () => { const t = ta.value.trim(); if (!t) return; await ctx.store.set(`words:${kind}`, [...old, { t: ctx.now(), text: t }]); await ctx.record({ type: 'letter', cid: me.cid, who: me.name, ref: kind, reason: label, meta: { kind } }); ta.value = ''; toast('Saved on this phone'); } })]),
    old.length ? card([h('h3', { text: 'Saved' }), ...old.map((o) => h('p', { text: o.text }))]) : null);
}
export const fireWords = (root, ctx) => writer(root, ctx, { title: 'Fire Words', kind: 'fire', promptKind: 'fire', label: 'Fire words', note: 'What you write stays on your phone. Nothing is sent to anyone.' });
export const letter = (root, ctx) => writer(root, ctx, { title: 'Letter to 2030 me', kind: 'letter', promptKind: 'letter', label: 'Letter', note: 'Written for you to read in 2030. It stays on this phone only.' });

export async function wrappedPage(root, ctx) {
  const me = await ctx.getMe(); if (!me) return needJoin(root, ctx);
  const [camp, huntData] = await Promise.all([ctx.content('camp'), ctx.content('hunt')]);
  const w = wrapped(ctx.events(), me.cid, camp, huntData, me.name);
  const team = camp.teams.find((t) => t.id === me.teamId);
  const slide = (big, lab, hint = true) => h('section', {}, h('div', { class: 'num', text: String(big) }), h('div', { class: 'lab', text: lab }), hint ? h('div', { class: 'hint', text: 'Swipe up' }) : null);
  const badges = w.badges.length ? w.badges.map((b) => b.name).join(', ') : 'Keep going';
  const story = h('div', { class: 'story' },
    h('section', {}, h('div', { class: 'lab', text: `${w.name}'s camp` }), h('div', { class: 'num', text: `${team.symbol}` }), h('div', { class: 'lab', text: `Team ${team.name}. Higher Ground 2026.` }), h('div', { class: 'hint', text: 'Swipe up' })),
    slide(w.points, 'points earned for your team'),
    slide(w.stamps, `of ${w.stations} stations found`),
    slide(w.met, 'people met'),
    h('section', {}, h('div', { class: 'num', text: String(w.badges.length) }), h('div', { class: 'lab', text: w.badges.length === 1 ? 'badge earned' : 'badges earned' }), h('p', { class: 'lab', style: 'font-size:1.1rem', text: badges })));
  root.replaceChildren(story, button('Close', { kind: 'ghost storyclose', onClick: ctx.back }));
  celebrate();
  return { destroy() { root.replaceChildren(); } };
}

export const LIFE_PAGES = { join, points: pointsBoard, hunt, people, awards, 'fire-words': fireWords, letter, wrapped: wrappedPage };
