// Camera QR scanner shared by the Scan, People Met and Leader screens. Works with no network (jsQR is bundled).
import { h } from '../ui/components.js';
import { scan } from '../lib/qrcodec.js';

// Returns {el, start(), stop()}. onText(text) is called for every code seen (the caller de-duplicates).
export function createScanner(onText, { onError } = {}) {
  const video = h('video', { playsinline: '', muted: '', class: 'scanview' });
  const frame = h('div', { class: 'scanframe', hidden: true }, video, h('div', { class: 'scanaim' }));
  const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
  let stream = null, running = false, last = '', lastAt = 0;
  async function tick() {
    if (!running) return;
    if (video.videoWidth) {
      const k = Math.min(1, 640 / video.videoWidth);
      cv.width = video.videoWidth * k; cv.height = video.videoHeight * k;
      g.drawImage(video, 0, 0, cv.width, cv.height);
      const t = await scan(g.getImageData(0, 0, cv.width, cv.height)).catch(() => null);
      if (t && (t !== last || Date.now() - lastAt > 3000)) { last = t; lastAt = Date.now(); onText(t); }
    }
    setTimeout(tick, 120);
  }
  return {
    el: frame,
    async start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        video.srcObject = stream; frame.hidden = false; await video.play(); running = true; tick(); return true;
      } catch { onError?.('The camera is not available. Check the permission, or paste the code instead.'); return false; }
    },
    stop() { running = false; stream?.getTracks().forEach((t) => t.stop()); stream = null; frame.hidden = true; },
    get running() { return running; },
  };
}
