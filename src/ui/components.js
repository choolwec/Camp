// Small DOM helpers. Pure functions that return elements. No global state except the theme attribute.
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}

export const THEMES = ['light', 'dark', 'sun'];
export function setTheme(name, root = document.documentElement) {
  const t = THEMES.includes(name) ? name : 'light';
  if (t === 'light') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', t);
  return t;
}

export const button = (label, { kind = '', onClick, big, block, type = 'button', disabled } = {}) =>
  h('button', { class: ['btn', kind, big && 'big', block && 'block'].filter(Boolean).join(' '), type, disabled, onClick }, label);

export const card = (kids, { hero, onClick, label } = {}) =>
  onClick ? h('button', { class: `card tap${hero ? ' hero' : ''}`, type: 'button', onClick, 'aria-label': label }, kids)
          : h('div', { class: `card${hero ? ' hero' : ''}` }, kids);

export const chip = (label, { pressed, onClick } = {}) =>
  h('button', { class: 'chip', type: 'button', 'aria-pressed': pressed ? 'true' : 'false', onClick }, label);

const LEVEL_SYMBOL = { chill: '\u25CB', spicy: '\u25B2', bold: '\u25C6', wild: '\u2605' };
export const levelPill = (id, name = id) => h('span', { class: `level ${id}` }, `${LEVEL_SYMBOL[id] || '\u2022'} ${name}`);

export const progress = (pct) => h('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(pct) }, h('i', { style: `width:${Math.max(0, Math.min(100, pct))}%` }));

export function screen(title, { back, eyebrow } = {}, ...kids) {
  return h('main', { class: 'screen' },
    h('div', { class: 'topbar' }, back ? button('\u2190', { kind: 'ghost iconbtn', onClick: back }) : null, h('h1', { text: title })),
    eyebrow ? h('div', { class: 'eyebrow', text: eyebrow }) : null, ...kids);
}

// A bottom sheet. Returns {el, close}. Closes on backdrop tap and Escape.
export function sheet({ title, body, actions = [], onClose } = {}, root = document.body) {
  const prev = document.activeElement;
  const back = h('div', { class: 'backdrop', role: 'presentation' });
  const close = () => { document.removeEventListener('keydown', esc); back.remove(); prev?.focus?.(); onClose?.(); };
  const esc = (e) => { if (e.key === 'Escape') close(); };
  const el = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title || 'Dialog' },
    h('div', { class: 'grab' }), title ? h('h2', { text: title }) : null, body,
    actions.length ? h('div', { class: 'row', style: 'margin-top:16px' }, actions.map((a) => button(a.label, { kind: a.kind, onClick: () => { if (a.onClick?.() !== false) close(); } }))) : null);
  back.append(el);
  back.addEventListener('click', (e) => { if (e.target === back) close(); });
  document.addEventListener('keydown', esc);
  root.append(back);
  el.querySelector('button')?.focus();
  return { el, close };
}

let toastEl = null, toastTimer = 0;
export function toast(msg, ms = 2400, root = document.body) {
  toastEl?.remove(); clearTimeout(toastTimer);
  toastEl = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite', text: msg });
  root.append(toastEl);
  toastTimer = setTimeout(() => toastEl?.remove(), ms);
}

export function tabs(items, selected, onChange) {
  const el = h('div', { class: 'tabs', role: 'tablist' });
  const paint = (id) => el.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.id === id)));
  for (const it of items) el.append(h('button', { role: 'tab', type: 'button', dataset: { id: it.id }, onClick: () => { paint(it.id); onChange(it.id); } }, it.label));
  paint(selected);
  return el;
}

// Countdown timer. Uses the clock it is given, so it can be tested. Beeps are the caller's job via onTick.
export function timer({ seconds, onTick, onDone, nowFn = Date.now, lowAt = 5 } = {}) {
  const el = h('div', { class: 'timer', role: 'timer', 'aria-live': 'off' });
  let left = seconds, endAt = 0, iv = 0;
  const paint = () => { el.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; el.classList.toggle('low', left <= lowAt && left > 0); };
  const tick = () => {
    left = Math.max(0, Math.ceil((endAt - nowFn()) / 1000));
    paint(); onTick?.(left);
    if (left <= 0) { clearInterval(iv); iv = 0; onDone?.(); }
  };
  paint();
  return {
    el,
    start() { if (iv) return; endAt = nowFn() + left * 1000; iv = setInterval(tick, 200); },
    pause() { if (!iv) return; clearInterval(iv); iv = 0; left = Math.max(0, Math.ceil((endAt - nowFn()) / 1000)); paint(); },
    reset(s = seconds) { clearInterval(iv); iv = 0; left = s; paint(); },
    running: () => !!iv, remaining: () => left,
  };
}

// Secret shown only while held, hidden again after autoHideMs. For role dealers and private prompts on a shared phone.
export function holdToReveal({ secret, hint = 'Hold to reveal', autoHideMs = 3000, onReveal } = {}) {
  const text = h('div', { class: 'hint', text: hint });
  const el = h('div', { class: 'reveal', role: 'button', tabindex: '0', 'aria-label': hint }, text);
  let t = 0;
  const show = () => { text.className = 'secret'; text.textContent = typeof secret === 'function' ? secret() : secret; onReveal?.(); clearTimeout(t); t = setTimeout(hide, autoHideMs); };
  const hide = () => { clearTimeout(t); text.className = 'hint'; text.textContent = hint; };
  el.addEventListener('pointerdown', show); el.addEventListener('pointerup', hide); el.addEventListener('pointerleave', hide); el.addEventListener('pointercancel', hide);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); show(); } });
  el.addEventListener('keyup', hide);
  return el;
}

export const emptyState = (title, body) => h('div', { class: 'card', style: 'text-align:center' }, h('h3', { text: title }), h('p', { class: 'muted', text: body }));

// Confetti burst. Skipped when the phone asks for reduced motion.
export function celebrate(root = document.body, n = 46) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colours = ['#FFD65A', '#FF9F4A', '#E8574B', '#E0446A', '#7A4BD6', '#35C48B'];
  const box = h('div', { class: 'confetti', 'aria-hidden': 'true' });
  for (let i = 0; i < n; i++) box.append(h('i', { style: `left:${Math.random() * 100}%;background:${colours[i % colours.length]};--dx:${(Math.random() - .5) * 160}px;--rot:${Math.random() * 720}deg;animation-delay:${Math.random() * .25}s` }));
  root.append(box);
  setTimeout(() => box.remove(), 2200);
}
