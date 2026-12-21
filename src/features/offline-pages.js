// Screens for moving information between phones with no network: Scan, Send my votes, Leader tools.
import { h, screen, card, button, toast, emptyState, celebrate } from '../ui/components.js';
import { qrSvg } from '../lib/qrcodec.js';
import { newId } from '../lib/ids.js';
import { createScanner } from './scanner.js';
import { createReceiver, unsharedEvents, packEvents, packNews, checkPin } from './offline-share-logic.js';

const out = (root, ctx, title, ...kids) => { root.replaceChildren(screen(title, { back: ctx.back }, ...kids)); return { destroy() { root.replaceChildren(); } }; };
const qrBox = (text) => h('div', { class: 'qrbox', html: qrSvg(text, { cell: 6, margin: 3 }) });

// Applies whatever a scan produced. Returns a sentence for the screen.
export async function applyResult(ctx, r) {
  if (r.state === 'partial') return `Reading... ${r.have} of ${r.total} parts`;
  if (r.state === 'duplicate') return null;
  if (r.state === 'bad') return 'That code could not be read. Try again.';
  if (r.state === 'ev') { const fresh = await ctx.mergeEvents(r.events); return `Added ${fresh} new record${fresh === 1 ? '' : 's'}.${r.dropped ? ` ${r.dropped} were ignored.` : ''}`; }
  if (r.state === 'an') { await ctx.addNews(r.item); return `News added: ${r.item.title}`; }
  if (r.state === 'card') {
    const me = await ctx.getMe();
    if (!me) return 'Add your name under You, People met, then scan cards.';
    if (r.cid === me.cid) return 'That is your own card.';
    if (ctx.events().some((e) => e.type === 'met' && e.cid === me.cid && e.ref === r.cid)) return `You already met ${r.name}.`;
    await ctx.record({ type: 'met', cid: me.cid, who: me.name, ref: r.cid, reason: 'People met', meta: { name: r.name } });
    celebrate(); return `Met ${r.name}!`;
  }
  return null;
}

// One scanner for everything: votes, news and camper cards.
export async function scanPage(root, ctx) {
  const rx = createReceiver();
  const msg = h('p', { class: 'scanmsg', role: 'status', text: 'Point the camera at a code from a friend or a leader.' });
  const paste = h('input', { class: 'input', placeholder: 'Or paste a code here', 'aria-label': 'Pasted code' });
  const handle = async (t) => { const m = await applyResult(ctx, rx.add(t)); if (m) { msg.textContent = m; navigator.vibrate?.(15); } };
  const sc = createScanner(handle, { onError: (m) => { msg.textContent = m; } });
  const p = out(root, ctx, 'Scan a code', card([sc.el, msg, button('Open camera', { kind: 'sun', block: true, onClick: () => sc.start() }), paste, button('Use pasted code', { kind: 'ghost', block: true, onClick: async () => { await handle(paste.value.trim()); paste.value = ''; } })]),
    h('p', { class: 'muted', text: 'This works with no signal. Codes can be a friend\'s card, someone\'s votes or a news item.' }));
  return { destroy() { sc.stop(); p.destroy(); } };
}

// Show my votes as a short slideshow of QR codes. A leader scans them.
export async function sharePage(root, ctx) {
  const me = await ctx.getMe();
  const shared = await ctx.store.get('shared', []);
  const todo = unsharedEvents(ctx.events(), ctx.dev, shared);
  const packets = packEvents(todo);
  const body = h('div', { class: 'stack' });
  if (!packets.length) return out(root, ctx, 'Send my votes', emptyState('Nothing new to send', 'Vote on Awards Night, then come back. Only new votes are sent.'));
  let i = 0, timer = null;
  const box = h('div'), count = h('p', { class: 'scanmsg' });
  const paint = () => { box.replaceChildren(qrBox(packets[i])); count.textContent = `Code ${i + 1} of ${packets.length}. A leader scans each one. It repeats until they have them all.`; };
  paint();
  if (packets.length > 1) timer = setInterval(() => { i = (i + 1) % packets.length; paint(); }, 900);
  const done = button('A leader got them all', { kind: 'sun', block: true, onClick: async () => { await ctx.store.set('shared', [...shared, ...todo.map((e) => e.id)]); toast('Marked as sent'); celebrate(); ctx.back(); } });
  const p = out(root, ctx, 'Send my votes', card([h('p', { text: `${todo.length} new vote${todo.length === 1 ? '' : 's'} from ${me?.name || 'this phone'}.` }), box, count]), done);
  return { destroy() { clearInterval(timer); p.destroy(); } };
}

// Leader tools: PIN gate, collect votes, post news.
export async function leaderPage(root, ctx) {
  const camp = await ctx.content('camp');
  if (!camp.leaderPinHash) return out(root, ctx, 'Leader tools', emptyState('Not set up yet', 'A camp leader sets a PIN before camp. See DEPLOY.md, "Leader PIN".'));
  if (!ctx.leaderOk) {
    const pin = h('input', { class: 'input', type: 'password', inputmode: 'numeric', placeholder: 'Leader PIN', 'aria-label': 'Leader PIN', autocomplete: 'off' });
    const msg = h('p', { class: 'muted', role: 'alert' });
    return out(root, ctx, 'Leader tools', card([pin, msg, button('Unlock', { kind: 'sun', block: true, onClick: async () => { if (await checkPin(camp, pin.value)) { ctx.leaderOk = true; leaderPage(root, ctx); } else msg.textContent = 'That PIN is not right.'; } })]));
  }
  const newsBox = h('div');
  const nt = h('input', { class: 'input', placeholder: 'Headline', 'aria-label': 'Headline' }), nb = h('textarea', { class: 'input', rows: 3, placeholder: 'Message', 'aria-label': 'Message' });
  const showNews = () => { if (!nt.value.trim()) return; const n = { id: newId(), t: new Date().toISOString(), title: nt.value.trim(), body: nb.value.trim() }; ctx.addNews(n); newsBox.replaceChildren(h('p', { class: 'muted', text: 'Campers scan this to get the news. It is saved on this phone too.' }), qrBox(packNews(n))); };
  return out(root, ctx, 'Leader tools',
    card([h('h3', { text: 'Collect votes' }), h('p', { class: 'muted', text: 'Campers open Send my votes. Scan every code they show.' }), button('Open scanner', { block: true, onClick: () => ctx.go('scan') })]),
    card([h('h3', { text: 'Post news' }), nt, nb, button('Make news code', { block: true, onClick: showNews }), newsBox]));
}

export const OFFLINE_PAGES = { scan: scanPage, share: sharePage, leader: leaderPage };
