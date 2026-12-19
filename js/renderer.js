// מנוע רינדור צד לקוח (Client Renderer)
// קורא את engine_type של האנימציה ומפעיל את הספרייה המתאימה.
// כל ספרייה נטענת רק בפעם הראשונה שצריך אותה.

const LIBS = {
  confetti: 'https://cdn.jsdelivr.net/npm/canvas-confetti@1.9.3/dist/confetti.browser.js',
  lottie: 'https://cdnjs.cloudflare.com/ajax/libs/lottie-web/5.12.2/lottie.min.js',
};

const scriptCache = new Map();
function loadScript(src) {
  if (!scriptCache.has(src)) {
    scriptCache.set(src, new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = resolve;
      s.onerror = () => { scriptCache.delete(src); reject(new Error('טעינת ספרייה נכשלה: ' + src)); };
      document.head.appendChild(s);
    }));
  }
  return scriptCache.get(src);
}

import { createStagesEngine } from './stages.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// כתובת יחסית (למשל assets/oba/fly.gif) נפתרת ביחס לשורש האתר, גם מתוך ממשק הניהול
// טוען את נגן ה-Lottie (פעם אחת) ומחזיר אותו
export async function lottieLib() {
  await loadScript(LIBS.lottie);
  return window.lottie;
}

// גרסת הקבצים: משנים אותה כשמעדכנים קבצי אנימציה, כדי שהדפדפן (בעיקר ספארי באייפון) יטען את כולם
// מחדש יחד, ולא יערבב קובץ כפתור ישן עם אנימציה חדשה
export const ASSET_VERSION = '2026-12-19b';

export function resolveAsset(url) {
  if (!url || /^(https?:|data:|blob:|\/)/.test(url)) return url;
  const u = new URL('../' + url, import.meta.url);
  u.searchParams.set('v', ASSET_VERSION);
  return u.href;
}

// ---------- מנועים ----------
const engines = {
  confetti: {
    async prepare() {
      await loadScript(LIBS.confetti);
      return {};
    },
    async play(anim, _data, stage) {
      const canvas = document.createElement('canvas');
      canvas.className = 'fx-layer';
      stage.appendChild(canvas);
      const fire = window.confetti.create(canvas, { resize: true, useWorker: true });
      const bursts = Array.isArray(anim.config?.bursts) && anim.config.bursts.length
        ? anim.config.bursts
        : [anim.config || {}];
      const shots = bursts.map(async ({ delay = 0, ...opts }) => {
        if (delay) await wait(delay);
        if (Array.isArray(opts.shapes)) {
          opts.shapes = opts.shapes.filter((s) => ['square', 'circle', 'star'].includes(s));
        }
        return fire({ disableForReducedMotion: true, ...opts });
      });
      await Promise.all(shots);
      fire.reset();
      canvas.remove(); // ניקוי זיכרון מיד לאחר ההפעלה
    },
  },

  lottie: {
    async prepare(anim) {
      const url = resolveAsset(anim.assets?.file);
      if (!url) throw new Error('לאנימציה אין קובץ Lottie');
      const [, res] = await Promise.all([loadScript(LIBS.lottie), fetch(url)]);
      if (!res.ok) throw new Error('הורדת קובץ Lottie נכשלה');
      return { json: await res.json() };
    },
    play(anim, data, stage) {
      return new Promise((resolve) => {
        const box = document.createElement('div');
        box.className = 'fx-layer fx-lottie';
        stage.appendChild(box);
        const player = window.lottie.loadAnimation({
          container: box,
          renderer: 'svg',
          loop: false,
          autoplay: true,
          animationData: data.json,
          rendererSettings: { preserveAspectRatio: 'xMidYMid meet' },
        });
        if (anim.config?.speed) player.setSpeed(Number(anim.config.speed) || 1);
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          player.destroy();
          box.remove();
          resolve();
        };
        player.addEventListener('complete', finish);
        player.addEventListener('data_failed', finish);
        setTimeout(finish, Number(anim.config?.maxDuration) || 10000); // רשת ביטחון
      });
    },
  },

  emoji: {
    async prepare() { return {}; },
    async play(anim, _data, stage) {
      const cfg = anim.config || {};
      const emojis = Array.isArray(cfg.emojis) && cfg.emojis.length ? cfg.emojis : ['🎉'];
      const count = Math.min(Number(cfg.count) || 30, 150);
      const duration = Math.min(Number(cfg.duration) || 2500, 8000);
      const layer = document.createElement('div');
      layer.className = 'fx-layer fx-emoji';
      stage.appendChild(layer);
      const h = stage.clientHeight || window.innerHeight;
      const runs = [];
      for (let i = 0; i < count; i++) {
        const el = document.createElement('span');
        el.textContent = emojis[i % emojis.length];
        el.style.left = Math.random() * 100 + '%';
        el.style.fontSize = 18 + Math.random() * 22 + 'px';
        layer.appendChild(el);
        const drift = (Math.random() - 0.5) * 120;
        const a = el.animate(
          [
            { transform: 'translate(0, -60px) rotate(0deg)', opacity: 1 },
            { transform: `translate(${drift}px, ${h + 60}px) rotate(${(Math.random() - 0.5) * 540}deg)`, opacity: 0.9 },
          ],
          { duration: duration * (0.6 + Math.random() * 0.4), delay: Math.random() * duration * 0.4, easing: 'cubic-bezier(.3,.1,.6,1)', fill: 'forwards' },
        );
        runs.push(a.finished.catch(() => {}));
      }
      await Promise.all(runs);
      layer.remove();
    },
  },
  // וידאו (MP4/WebM): הקול נמצא בתוך הקובץ עצמו
  video: {
    async prepare(anim) {
      const url = resolveAsset(anim.assets?.file);
      if (!url) throw new Error('לאנימציה אין קובץ וידאו');
      const res = await fetch(url);
      if (!res.ok) throw new Error('הורדת הווידאו נכשלה');
      return { src: URL.createObjectURL(await res.blob()) };
    },
    play(anim, data, stage) {
      return new Promise((resolve) => {
        const v = document.createElement('video');
        v.className = 'fx-layer fx-video';
        v.src = data.src;
        v.playsInline = true;
        v.muted = isMuted();
        v.style.objectFit = anim.config?.fit === 'cover' ? 'cover' : 'contain';
        stage.appendChild(v);
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          v.pause();
          v.remove();
          URL.revokeObjectURL(data.src); // ניקוי זיכרון
          resolve();
        };
        v.addEventListener('ended', finish);
        v.addEventListener('error', finish);
        setTimeout(finish, Number(anim.config?.maxDuration) || 15000);
        v.play().catch(() => { v.muted = true; v.play().catch(finish); });
      });
    },
  },
};


// ---------- קול ----------
// קול נפרד מנוגן דרך Web Audio: נטען ומפוענח מראש, ומתחיל באותו רגע עם האנימציה.
const MUTE_KEY = 'anim.muted.v1';
let audioCtx = null;
let muted = (() => { try { return localStorage.getItem(MUTE_KEY) === '1'; } catch { return false; } })();

export const isMuted = () => muted;
export function setMuted(value) {
  muted = Boolean(value);
  try { localStorage.setItem(MUTE_KEY, muted ? '1' : '0'); } catch { /* חסום */ }
}

function ctx() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
  }
  return audioCtx;
}

// חייב להיקרא מתוך הלחיצה עצמה, כדי שהדפדפן יאפשר השמעת קול
export function unlockAudio() {
  const c = ctx();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

async function prepareSound(url) {
  const c = ctx();
  if (!c || !url) return null;
  const res = await fetch(url);
  if (!res.ok) throw new Error('הורדת הקול נכשלה');
  const buf = await res.arrayBuffer();
  return new Promise((resolve, reject) => c.decodeAudioData(buf, resolve, reject));
}

function playSound(buffer, volume = 1, loop = false) {
  const c = ctx();
  if (!c || !buffer || muted) return null;
  const src = c.createBufferSource();
  const gain = c.createGain();
  gain.gain.value = Math.max(0, Math.min(1, Number(volume) || 1));
  src.buffer = buffer;
  src.loop = loop;
  src.connect(gain).connect(c.destination);
  src.start();
  return src;
}

// "טיק" קצר של לחיצה על הכפתור, שנוצר בדפדפן (בלי קובץ), כדי שיתנגן בלי שום עיכוב.
// 'down': טיק עמום יותר ברגע המגע. 'up': טיק רך וגבוה יותר בשחרור
export function playClick(kind = 'down') {
  const c = ctx();
  if (!c || muted) return;
  try {
    const [freq, gain, len] = kind === 'up' ? [3400, 0.25, 0.008] : [2200, 0.5, 0.012];
    const t = c.currentTime;
    const n = Math.max(1, Math.floor(c.sampleRate * len));
    const buf = c.createBuffer(1, n, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 4);
    const src = c.createBufferSource();
    src.buffer = buf;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = freq; bp.Q.value = 1.2;
    const g = c.createGain();
    g.gain.value = gain;
    // "גוף" קטן לטיק: צליל נמוך וקצר מאוד
    const o = c.createOscillator();
    const og = c.createGain();
    o.frequency.setValueAtTime(freq / 14, t);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.03);
    og.gain.setValueAtTime(gain * 0.6, t);
    og.gain.exponentialRampToValueAtTime(0.001, t + 0.035);
    src.connect(bp).connect(g).connect(c.destination);
    o.connect(og).connect(c.destination);
    src.start(t); o.start(t); o.stop(t + 0.04);
  } catch { /* הדפדפן לא תומך: בלי צליל */ }
}

// מנוע השלבים מקבל את כלי הקול והקבצים מכאן
engines.stages = createStagesEngine({
  resolve: resolveAsset,
  lottie: lottieLib,
  prepareSound: (url) => prepareSound(url),
  playBuffer: (buffer, { loop = false, volume = 1 } = {}) => playSound(buffer, volume, loop),
});

export class Renderer {
  constructor(stage) {
    this.stage = stage;
  }

  // מחזיר Promise לכל מה שהאנימציה צריכה (קבצים וקול) לטעינה מראש
  prepare(anim) {
    const engine = engines[anim.engine_type];
    if (!engine) return Promise.reject(new Error('מנוע לא מוכר: ' + anim.engine_type));
    const soundUrl = resolveAsset(anim.assets?.sound);
    return Promise.all([
      engine.prepare(anim),
      soundUrl ? prepareSound(soundUrl).catch(() => null) : null,
    ]).then(([data, sound]) => ({ data, sound }));
  }

  // env (רק למנוע השלבים): { root, button }. מחזיר { completed } — false כשאנימציה לא הושלמה
  async play(anim, prepared, env) {
    const engine = engines[anim.engine_type];
    const { data, sound } = await (prepared || this.prepare(anim));
    this.stopSound();
    // האנימציה והקול מתחילים יחד. אם האנימציה נגמרת קודם, הקול ממשיך עד הסוף.
    this.currentSound = playSound(sound, anim.config?.volume ?? 1);
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches && anim.engine_type === 'confetti') {
      await wait(sound ? sound.duration * 1000 : 300);
      return { completed: true };
    }
    const result = await engine.play(anim, data, this.stage, env);
    return { completed: result?.completed !== false };
  }

  stopSound() {
    try { this.currentSound?.stop(); } catch { /* כבר נעצר */ }
    this.currentSound = null;
  }
}

export const ENGINE_TYPES = Object.keys(engines);
