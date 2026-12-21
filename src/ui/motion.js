// Touch feedback and movement: screen transitions, haptics, soft sounds, swipes. All of it is optional polish.
let soundOn = true;
export const setSound = (v) => { soundOn = !!v; };
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const haptic = (p = 8) => { try { if (navigator.userActivation?.hasBeenActive !== false) navigator.vibrate?.(p); } catch { /* not supported */ } };

let ac = null;
// Short, soft, generated tones, so there are no audio files to download.
const TONES = { tick: [[520, 0, .05, .035]], flip: [[330, 0, .09, .05], [495, .05, .1, .04]], win: [[523, 0, .16, .07], [659, .09, .16, .07], [784, .18, .34, .07]], soft: [[392, 0, .18, .045]] };
export function sound(name = 'tick') {
  if (!soundOn || navigator.userActivation?.hasBeenActive === false) return;
  try {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return;
    ac ||= new AC(); if (ac.state === 'suspended') ac.resume();
    for (const [hz, at, len, vol] of TONES[name] || TONES.tick) {
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at;
      o.type = 'sine'; o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + len);
      o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + len + .02);
    }
  } catch { /* sound is a bonus */ }
}

// Cross-fade and grow between screens where the browser can; otherwise the new screen just rises in.
export async function transition(fn) {
  if (!document.startViewTransition || calm() || document.visibilityState !== 'visible') return fn();
  const t = document.startViewTransition(fn);
  t.ready.catch(() => {}); t.finished.catch(() => {});
  return t.updateCallbackDone.catch(() => {});
}

// Drag an element sideways; past the threshold it flies off and onDone runs.
export function swipe(el, { onLeft, onRight, threshold = 80 } = {}) {
  let x0 = null, y0 = 0, dx = 0, live = false;
  const reset = () => { el.style.transition = 'transform .45s var(--spring), opacity .3s'; el.style.transform = ''; el.style.opacity = ''; };
  el.addEventListener('pointerdown', (e) => { if (e.target.closest('button,input,a,textarea')) return; x0 = e.clientX; y0 = e.clientY; dx = 0; live = false; });
  el.addEventListener('pointermove', (e) => {
    if (x0 == null) return;
    dx = e.clientX - x0;
    if (!live) { if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(e.clientY - y0)) return; live = true; el.setPointerCapture?.(e.pointerId); el.style.transition = 'none'; }
    el.style.transform = `translateX(${dx}px) rotate(${dx / 28}deg)`;
  });
  const end = () => {
    if (x0 == null) return; x0 = null;
    if (!live) return;
    const fn = dx > threshold ? onRight : dx < -threshold ? onLeft : null;
    if (!fn) return reset();
    haptic(14); sound('flip');
    el.style.transition = 'transform .25s ease-in, opacity .25s'; el.style.transform = `translateX(${Math.sign(dx) * 120}vw) rotate(${Math.sign(dx) * 16}deg)`; el.style.opacity = '0';
    setTimeout(fn, 200);
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', () => { x0 = null; reset(); });
}

// Counts a number up, for scores and totals.
export function countUp(el, to, ms = 900) {
  if (calm() || !to) { el.textContent = String(to); return; }
  const t0 = performance.now();
  const step = (t) => { const p = Math.min(1, (t - t0) / ms); el.textContent = String(Math.round(to * (1 - (1 - p) ** 3))); if (p < 1 && el.isConnected) requestAnimationFrame(step); else el.textContent = String(to); };
  requestAnimationFrame(step);
}
