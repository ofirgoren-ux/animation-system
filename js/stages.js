// מנוע "שלבים": אנימציה שבנויה מרצף שלבים סביב הכפתור.
// הכל מתחיל ונגמר בכפתור. כל שלב קובע מה קורה לכפתור ולרקע, אילו שכבות מוצגות,
// איזה קול מתנגן, ומה מעביר לשלב הבא: זמן, לחיצה על הכפתור, או לחיצה על אובייקט.
//
// מבנה config (כל המידות ביחידות של קוטר הכפתור, ומרכז הכפתור הוא 0,0):
// {
//   "wait_timeout_ms": 20000,          // כמה זמן לחכות ללחיצה לפני שהאנימציה נגמרת בלי להיחשב
//   "seamless": true,                  // אנימציה שמתחילה ונגמרת בדיוק בציור הכפתור (Lottie על תבנית הכפתור):
//                                      // הכפתור מתחלף בה בלי עמעום, וחוזר בלי עמעום
//   "stages": [{
//     "button": "show" | "hide",       // ברירת מחדל: show
//     "background": "#000000" | null,  // צבע רקע למסך מלא. null מחזיר לרקע הרגיל
//     "layers": [{ "id": "fly", "asset": "fly", "dx": 0, "dy": 0, "w": 0.7, "rot": 0,
//                  "z": "front" | "back", "enter": "fade" | "grow" | "pop" | "bounce" | "rise" | "none",
//                  "frames": ["water1", "water2"], "frame_ms": 1000,  // החלפת תמונות בלולאה
//                  "loop": "wander",                                  // תנועה חופשית על המסך
//                  "lottie": "alarm", "lottie_loop": false,           // שכבת Lottie (קובץ ‎.json)
//                  "lottie_segment": [0, 60],                         // לנגן רק חלק מהקובץ (מספרי פריימים)
//                  "lottie_loop_segment": [60, 120],                  // ואחריו לחזור על החלק הזה בלולאה
//                  "lottie_outro": { "loop": [60, 120], "every": 10, "first": 120, "stride": 16, "len": 15 },
//                      // יציאה מהלולאה בלי קפיצה: בקובץ יש כמה עותקים של סוף האנימציה, כל אחד ממשיך מנקודה
//                      // אחרת בלולאה (כל every פריימים). הלולאה ממשיכה עד הנקודה הקרובה, ומשם עוברים לעותק
//                      // המתאים, שמתחיל בפריים first + stride * j ואורכו len פריימים.
//                      // שכבת Lottie עם אותו id בשלב הבא נשארת על המסך, ורק החלק שמתנגן משתנה
//                  "text": "...", "size": 0.13, "color": "#707070" }],
//     "transition_ms": 400,            // משך המעבר מהשלב הקודם
//     "sound": "buzz", "sound_loop": false,
//     "duration": 1000 | "sound" | "lottie",  // כמה זמן השלב רץ. בזמן הזה אין לחיצות
//                                      // "lottie": עד שהחלק שמתנגן בשכבת ה-Lottie הראשונה בשלב נגמר
//     "advance": "auto" | "tap_button" | "tap_object",
//     "tap_target": "fly",             // ל-tap_object: מזהה השכבה שצריך ללחוץ עליה
//                                      // לשכבה אפשר לתת "hit": { "dx": 0, "dy": -0.17, "r": 1.16 }: אזור לחיצה עגול
//                                      // (ביחידות של קוטר הכפתור, ממרכז הכפתור). בלי hit: כל השכבה
//     "tap_sound": "drop",             // צליל ברגע הלחיצה שמעבירה שלב
//     "tap_haptic": true               // רטט ברגע הלחיצה. ברירת מחדל: רטט רק כשהכפתור מוצג
//   }]
// }
// הקבצים עצמם נמצאים ב-assets.files: { "fly": "assets/oba/fly.gif", "buzz": "assets/oba/buzz.mp3" }

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const AUDIO_EXT = /\.(mp3|m4a|aac|wav|ogg|oga|webm)(\?|$)/i;
const LOTTIE_EXT = /\.json(\?|$)/i;

export function vibrate(ms = 15) {
  try { navigator.vibrate?.(ms); } catch { /* לא נתמך */ }
}

// חיווי ויזואלי ללחיצה: הכפתור "נשקע" לרגע
export function pressFeedback(button, { haptic = true } = {}) {
  // כפתור עם לחיצה מציאותית (button-press.js): הוא כבר שקע, השמיע טיק ורטט ברגע המגע
  if (button?._press) { button._press.tapIfIdle(); return; }
  if (button) {
    button.classList.remove('pressed');
    void button.offsetWidth;
    button.classList.add('pressed');
    setTimeout(() => button.classList.remove('pressed'), 160);
  }
  if (haptic) vibrate(15);
}

// tools: { resolve(url), prepareSound(url), playBuffer(buffer, {loop}) }
export function createStagesEngine(tools) {
  return {
    async prepare(anim) {
      const files = anim.assets?.files || {};
      const stages = anim.config?.stages;
      if (!Array.isArray(stages) || !stages.length) throw new Error('לאנימציה אין שלבים (config.stages)');
      const used = new Set();
      for (const st of stages) {
        if (st.sound) used.add(st.sound);
        if (st.tap_sound) used.add(st.tap_sound);
        for (const l of st.layers || []) {
          if (l.asset) used.add(l.asset);
          for (const f of l.frames || []) used.add(f);
        }
      }
      const images = {};
      const sounds = {};
      const lotties = {};
      for (const st of stages) for (const l of st.layers || []) if (l.lottie) used.add(l.lottie);
      if ([...used].some((k) => LOTTIE_EXT.test(files[k] || ''))) await tools.lottie();
      // כל הקבצים של כל השלבים נטענים מראש, כדי שלא יהיה עיכוב בין שלב לשלב
      await Promise.all([...used].map(async (key) => {
        const url = files[key];
        if (!url) throw new Error('חסר קובץ: ' + key);
        const full = tools.resolve(url);
        if (AUDIO_EXT.test(url)) {
          sounds[key] = await tools.prepareSound(full).catch(() => null);
        } else if (LOTTIE_EXT.test(url)) {
          const res = await fetch(full);
          if (!res.ok) throw new Error('טעינת Lottie נכשלה: ' + key);
          const json = await res.json();
          lotties[key] = { json, ratio: json.h / json.w || 1, ms: ((json.op - json.ip) / json.fr) * 1000 };
        } else {
          const img = new Image();
          img.decoding = 'async';
          img.src = full;
          await img.decode().catch(() => { throw new Error('טעינת תמונה נכשלה: ' + key); });
          images[key] = { src: full, ratio: img.naturalHeight / img.naturalWidth || 1 };
        }
      }));
      return { images, sounds, lotties };
    },

    // env: { root, button } — root הוא האלמנט שבו מציירים, button הוא הכפתור האמיתי
    async play(anim, data, stageEl, env = {}) {
      const scene = new Scene(anim, data, stageEl, env, tools);
      try {
        return await scene.run();
      } finally {
        scene.cleanup();
      }
    },
  };
}

class Scene {
  constructor(anim, data, stageEl, env, tools) {
    this.anim = anim;
    this.data = data;
    this.tools = tools;
    this.root = env.root || stageEl;
    this.button = env.button || null;
    this.mock = null;
    if (!this.button) {
      // תצוגה מקדימה: אין כפתור אמיתי, אז יוצרים כפתור דמה במרכז
      this.mock = document.createElement('div');
      this.mock.className = 'mock-btn';
      this.root.appendChild(this.mock);
      this.button = this.mock;
    }
    this.layers = new Map();
    this.loops = [];
    this.players = [];
    this.sound = null;
    this.bg = document.createElement('div');
    this.bg.className = 'scene-bg';
    this.root.appendChild(this.bg);
    this.root.classList.add('scene-active');
    this.button.classList.add('in-scene');
  }

  geometry() {
    const r = this.root.getBoundingClientRect();
    const b = this.button.getBoundingClientRect();
    return { cx: b.left - r.left + b.width / 2, cy: b.top - r.top + b.height / 2, D: b.width || 120 };
  }

  playSound(key, loop = false) {
    const buf = this.data.sounds[key];
    if (!buf) return null;
    return this.tools.playBuffer(buf, { loop });
  }

  stopLoopSound() {
    try { this.loopSound?.stop(); } catch { /* כבר נעצר */ }
    this.loopSound = null;
  }

  async run() {
    const stages = this.anim.config.stages;
    const timeout = Number(this.anim.config.wait_timeout_ms) || 20000;
    this.g = this.geometry();
    for (let i = 0; i < stages.length; i++) {
      const st = stages[i];
      const t = st.transition_ms ?? 400;
      await this.apply(st, t);
      if (st.sound) {
        if (st.sound_loop) { this.stopLoopSound(); this.loopSound = this.playSound(st.sound, true); } else this.playSound(st.sound);
      }
      let dur = st.duration ?? t;
      if (dur === 'sound') dur = (this.data.sounds[st.sound]?.duration || 1) * 1000;
      if (dur === 'lottie') {
        const l = (st.layers || []).find((x) => x.lottie);
        const layer = this.layers.get(l?.id || l?.lottie);
        if (layer?.lottieDone) { await Promise.race([layer.lottieDone, wait(15000)]); dur = 0; }
        else dur = this.data.lotties[l?.lottie]?.ms || 1000;
      }
      await wait(Number(dur) || 0);
      const adv = st.advance || 'auto';
      if (adv === 'auto') continue;
      const ok = await this.waitTap(st, timeout);
      if (!ok) return { completed: false };
    }
    await this.finish();
    return { completed: true };
  }

  // מחכה ללחיצה, בלי שום רמז על המסך
  waitTap(st, timeout) {
    return new Promise((resolve) => {
      let target;
      let hitEl = null;
      if (st.advance === 'tap_object') {
        const layer = this.layers.get(st.tap_target);
        target = layer?.el;
        if (!target) { resolve(true); return; }
        const hit = layer.spec?.hit;
        if (hit) {
          // אזור לחיצה עגול בתוך השכבה (למשל רק הבועה, לא כל המסך)
          const { cx, cy, D } = this.g;
          const r = (hit.r ?? 0.5) * D;
          hitEl = document.createElement('div');
          hitEl.className = 'scene-hit tappable';
          Object.assign(hitEl.style, { left: cx + (hit.dx ?? 0) * D - r + 'px', top: cy + (hit.dy ?? 0) * D - r + 'px', width: 2 * r + 'px', height: 2 * r + 'px' });
          this.root.appendChild(hitEl);
          target = hitEl;
        } else {
          target.classList.add('tappable');
        }
      } else {
        target = this.button;
      }
      // הכפתור האמיתי מנוטרל בזמן האנימציה. כשהשלב מחכה ללחיצה עליו, מאפשרים לחיצה
      const wasDisabled = this.button.disabled;
      if (st.advance === 'tap_button' && wasDisabled) this.button.disabled = false;
      const done = (ok) => {
        if (st.advance === 'tap_button' && wasDisabled) this.button.disabled = true;
        clearTimeout(timer);
        target.removeEventListener('click', onTap);
        target.classList.remove('tappable');
        hitEl?.remove();
        document.removeEventListener('visibilitychange', onHide);
        resolve(ok);
      };
      const onTap = (e) => {
        e.stopPropagation();
        const buttonShown = st.button !== 'hide' && st.advance === 'tap_button';
        const haptic = st.tap_haptic ?? buttonShown;
        if (buttonShown) pressFeedback(this.button, { haptic });
        else if (haptic) vibrate(15);
        if (st.tap_sound) this.playSound(st.tap_sound);
        done(true);
      };
      // משתמש שיצא מהאפליקציה באמצע: האנימציה נגמרת ולא נחשבת
      const onHide = () => { if (document.hidden) done(false); };
      const timer = setTimeout(() => done(false), timeout);
      target.addEventListener('click', onTap);
      document.addEventListener('visibilitychange', onHide);
    });
  }

  async apply(st, t) {
    const { cx, cy, D } = this.g;
    const ready = [];
    this.bg.style.transition = `background-color ${t}ms ease`;
    this.bg.style.backgroundColor = st.background || 'transparent';
    const next = new Set();
    for (const spec of st.layers || []) {
      const id = spec.id || spec.asset || spec.text;
      next.add(id);
      const target = spec.clip === 'button'
        ? { dx: 0, dy: 0, w: 1, rot: 0, opacity: spec.opacity ?? 1 }
        : { dx: spec.dx ?? 0, dy: spec.dy ?? 0, w: spec.w ?? 1, rot: spec.rot ?? 0, opacity: spec.opacity ?? 1 };
      // אובייקט שצריך ללחוץ עליו (למשל הזבוב) תמיד נשאר בתוך המסך, כדי שאפשר יהיה ללחוץ עליו
      if ((st.advance === 'tap_object' && st.tap_target === id) || spec.keep_inside) this.keepInside(target, spec, D);
      let layer = this.layers.get(id);
      if (!layer) {
        layer = this.createLayer(id, spec, D);
        if (layer.ready) ready.push(layer.ready);
        layer.el.style.left = cx + 'px';
        layer.el.style.top = cy + 'px';
        this.layers.set(id, layer);
        this.enter(layer, spec, target, t, D);
      } else {
        this.moveTo(layer, target, t, D, spec.easing);
      }
      layer.el.style.zIndex = spec.z === 'back' ? 1 : 3;
      layer.spec = spec;
      if (spec.loop === 'wander' && !layer.wandering) this.wander(layer, D, t);
    }
    for (const [id, layer] of this.layers) {
      if (!next.has(id)) { this.exit(layer, t); this.layers.delete(id); }
    }
    // שכבות Lottie: מחכים שהפריים הראשון יצויר, ורק אז מסתירים את הכפתור, כדי שלא יהיה רגע ריק
    if (ready.length) await Promise.all(ready);
    // הכפתור נעלם ומופיע באותו קצב של השלב, כדי שהמעבר ייראה רציף (למשל כפתור שהופך בהדרגה לאדום)
    this.button.style.transition = `opacity ${t}ms ease`;
    this.button.classList.toggle('scene-hidden', st.button === 'hide');
    for (const [, layer] of this.layers) this.playLottie(layer);
  }

  // ניגון שכבת Lottie לפי השלב הנוכחי. שכבה שעוברת משלב לשלב (אותו id) לא נטענת מחדש,
  // רק החלק שמתנגן בה משתנה. layer.lottieDone מתמלא כשהחלק שהתחיל לרוץ נגמר
  playLottie(layer) {
    const p = layer.player;
    if (!p) return;
    const s = layer.spec || {};
    const key = JSON.stringify([s.lottie_segment, s.lottie_loop_segment, s.lottie_outro, !!s.lottie_loop]);
    if (layer.playKey === key) return;
    layer.playKey = key;
    if (!layer.hooked) {
      layer.hooked = true;
      p.addEventListener('complete', () => layer.onComplete?.());
      p.addEventListener('enterFrame', () => layer.onFrame?.());
    }
    layer.onFrame = layer.onComplete = null;
    let done;
    layer.lottieDone = new Promise((r) => { done = r; });
    const play = (seg, loop, then) => {
      p.loop = loop;
      layer.onComplete = loop ? null : () => { layer.onComplete = null; then?.(); };
      p.playSegments(seg, true);
    };

    if (s.lottie_outro) {
      const o = s.lottie_outro;
      const [a, b] = o.loop;
      const span = b - a, every = o.every || span, n = Math.round(span / every);
      const abs = p.firstFrame + p.currentFrame;
      const outro = (j, off = 0) => {
        const start = o.first + (o.stride ?? o.len) * (j % n);
        // off: כמה פריימים הלולאה כבר עברה את נקודת המעבר. מעגלים למעלה כדי שהגלים לא יזוזו אחורה.
        // מנגנים עד פריים אחד אחרי הסוף, כדי שהפריים האחרון שמוצג יהיה הכפתור הנקי
        play([start + Math.min(Math.ceil(off - 1e-6), o.len - 1), start + o.len + 1], false, done);
      };
      if (!(p.loop && abs >= a - 0.01 && abs <= b + 0.01)) { outro(0); return; }
      // ממשיכים את הלולאה עד נקודת המעבר הקרובה, ואז עוברים לסוף שממשיך בדיוק מאותו מקום
      const phase = abs - a;
      const j = Math.ceil((phase - 1e-6) / every);
      const goal = j * every;
      let base = 0, prev = phase;
      const check = () => {
        let cur = p.firstFrame + p.currentFrame - a;
        if (cur + base < prev - span / 2) base += span; // הלולאה התחילה מחדש
        cur += base;
        prev = cur;
        if (cur >= goal) { layer.onFrame = null; outro(j, cur - goal); }
      };
      layer.onFrame = check;
      return;
    }
    if (s.lottie_segment) {
      if (s.lottie_loop_segment) play(s.lottie_segment, false, () => { play(s.lottie_loop_segment, true); done(); });
      else play(s.lottie_segment, !!s.lottie_loop, done);
      return;
    }
    p.loop = !!s.lottie_loop;
    if (!p.loop) layer.onComplete = () => { layer.onComplete = null; done(); };
    else layer.lottieDone = null;
    p.play();
  }

  keepInside(target, spec, D) {
    const r = this.root.getBoundingClientRect();
    const { cx, cy } = this.g;
    const ratio = this.data.images[spec.asset || spec.frames?.[0]]?.ratio || 1;
    // רדיוס שמכסה את התמונה גם כשהיא מסובבת
    const hw = Math.hypot(target.w * D, target.w * D * ratio) / 2;
    const hh = hw;
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
    // שוליים: 16 פיקסלים מהצדדים, ומרווח גדול יותר למעלה ולמטה (כותרת, סרגל הדפדפן)
    // אובייקט גדול מהמסך (למשל הירח) כבר מכסה אותו, ולכן לא מזיזים אותו
    if (2 * hw <= r.width - 32) target.dx = clamp(target.dx, (16 + hw - cx) / D, (r.width - 16 - hw - cx) / D);
    if (2 * hh <= r.height - 160) target.dy = clamp(target.dy, (80 + hh - cy) / D, (r.height - 80 - hh - cy) / D);
  }

  createLayer(id, spec, D) {
    const el = document.createElement('div');
    el.className = 'scene-layer';
    el.dataset.id = id;
    const w0 = spec.w ?? 1;
    el.style.width = w0 * D + 'px';
    if (spec.lottie) {
      const lt = this.data.lotties[spec.lottie];
      el.classList.add('scene-lottie');
      el.style.height = w0 * D * (lt?.ratio || 1) + 'px';
      this.root.appendChild(el);
      const player = window.lottie.loadAnimation({
        container: el, renderer: 'svg', loop: !!spec.lottie_loop, autoplay: false,
        animationData: JSON.parse(JSON.stringify(lt.json)),
        rendererSettings: { preserveAspectRatio: 'xMidYMid meet' },
      });
      const ready = new Promise((r) => {
        if (player.isLoaded) r(); else player.addEventListener('DOMLoaded', r);
        setTimeout(r, 800);
      });
      this.players.push(player);
      const half = (w0 * D) / 2;
      return { el, w0, hw: half, hh: half * (lt?.ratio || 1), player, ready, state: { dx: 0, dy: 0, w: w0, rot: 0, opacity: 0 }, anim: null };
    } else if (spec.text) {
      el.classList.add('scene-text');
      el.textContent = spec.text;
      el.style.fontSize = (spec.size ?? 0.13) * D + 'px';
      if (spec.color) el.style.color = spec.color;
    } else {
      let holder = el;
      if (spec.clip === 'button') {
        // שכבה שנחתכת לעיגול של הכפתור (למשל מים בתוך הכפתור).
        // משתמשים בעיגול עם overflow:hidden, כי clip-path לא חותך היטב באייפון
        el.classList.add('clip-button');
        el.style.width = el.style.height = D + 'px';
        const W = (spec.w ?? 1) * D;
        holder = document.createElement('div');
        holder.className = 'clip-inner';
        holder.style.width = W + 'px';
        holder.style.left = D / 2 + (spec.dx ?? 0) * D - W / 2 + 'px';
        holder.dataset.dy = (spec.dy ?? 0) * D;
        el.appendChild(holder);
      }
      const keys = spec.frames || [spec.asset];
      keys.forEach((k, i) => {
        const im = this.data.images[k];
        if (!im) return;
        const img = document.createElement('img');
        img.src = im.src;
        img.alt = '';
        img.draggable = false;
        if (i > 0) img.classList.add(holder === el ? 'frame-next' : 'part-next');
        holder.appendChild(img);
      });
      if (holder !== el) {
        // ממקמים את התמונה כך שהמרכז שלה יהיה במקום שהוגדר ביחס לכפתור
        const ratio = this.data.images[keys[0]]?.ratio || 1;
        const W = (spec.w ?? 1) * D;
        holder.style.top = D / 2 + Number(holder.dataset.dy) - (W * ratio) / 2 + 'px';
        // תנועת גלים: בתוך הכפתור כל התמונות מוצגות יחד כשכבות, וכל שכבה גולשת לכיוון אחר
        // (כמו ב-XD: שכבת המים הכהה זזה ימינה והבהירה שמאלה, בלולאה רציפה של רוחב כפתור אחד)
        if (spec.sway !== false) {
          holder.querySelectorAll('img').forEach((img, i) => {
            const dir = i % 2 === 0 ? 1 : -1;
            img.animate(
              [{ transform: 'translateX(0)' }, { transform: `translateX(${dir * D}px)` }],
              { duration: spec.sway_ms || 2400, iterations: Infinity, easing: 'linear' },
            );
          });
        }
      }
      if (spec.frames?.length > 1 && holder === el) this.swapFrames(el, spec.frame_ms || 1000);
    }
    this.root.appendChild(el);
    const ratio = spec.text ? null : (this.data.images[(spec.frames || [spec.asset])[0]]?.ratio || 1);
    const box = (w) => ({ hw: (w * D) / 2, hh: ratio ? (w * D * ratio) / 2 : (el.offsetHeight || 0) / 2 });
    if (spec.clip === 'button') return { el, w0: 1, hw: D / 2, hh: D / 2, clip: true, state: { dx: 0, dy: 0, w: 1, rot: 0, opacity: 0 }, anim: null };
    // נקודת הסיבוב וההגדלה היא מרכז השכבה
    el.style.transformOrigin = 'center center';
    return { el, w0, ...box(w0), state: { dx: 0, dy: 0, w: w0, rot: 0, opacity: 0 }, anim: null };
  }

  // הכל בפיקסלים (בלי אחוזים): Safari מזיז שכבות הצידה כשמערבבים אחוזים עם מטריצה באנימציה
  transform(s, D, layer, extraScale = 1) {
    return `translate(${-layer.hw + s.dx * D}px, ${-layer.hh + s.dy * D}px) rotate(${s.rot}deg) scale(${(s.w / layer.w0) * extraScale})`;
  }

  enter(layer, spec, target, t, D) {
    const kind = spec.enter || 'fade';
    const to = { transform: this.transform(target, D, layer), opacity: target.opacity };
    let frames;
    let easing = spec.easing || 'ease-out';
    if (kind === 'none' || t === 0) frames = [to, to];
    else if (kind === 'grow') frames = [{ transform: this.transform(target, D, layer, 0.15), opacity: 0 }, to];
    else if (kind === 'pop') frames = [{ transform: this.transform(target, D, layer, 0.3), opacity: 0 }, { transform: this.transform(target, D, layer, 1.08), opacity: target.opacity, offset: 0.7 }, to];
    else if (kind === 'bounce') {
      easing = 'linear';
      frames = [0, 1.18, 0.9, 1.06, 0.97, 1].map((s, i, a) => ({ transform: this.transform(target, D, layer, s || 0.01), opacity: i ? target.opacity : 0, offset: i / (a.length - 1) }));
    } else if (kind === 'rise') {
      // מילוי מלמטה: התמונה עולה מתחתית העיגול של הכפתור (דורש clip: "button")
      const from = (spec.rise_from ?? 0.8) * D;
      const inner = layer.el.querySelector('.clip-inner') || layer.el;
      inner.animate([{ transform: `translateY(${from}px)` }, { transform: 'translateY(0)' }], { duration: Math.max(t, 1), easing: 'ease-out', fill: 'forwards' });
      frames = [to, to];
    } else frames = [{ transform: to.transform, opacity: 0 }, to];
    layer.anim = layer.el.animate(frames, { duration: Math.max(t, 1), easing, fill: 'forwards' });
    layer.state = { ...target };
  }

  moveTo(layer, target, t, D, easing = 'ease-in-out') {
    if (layer.wandering) { layer.wandering = false; layer.wanderAnim?.cancel(); }
    const from = { transform: getComputedStyle(layer.el).transform, opacity: getComputedStyle(layer.el).opacity };
    layer.anim?.cancel();
    layer.anim = layer.el.animate([from, { transform: this.transform(target, D, layer), opacity: target.opacity }],
      { duration: Math.max(t, 1), easing, fill: 'forwards' });
    layer.state = { ...target };
  }

  exit(layer, t) {
    if (layer.wandering) { layer.wandering = false; layer.wanderAnim?.cancel(); }
    const from = { transform: getComputedStyle(layer.el).transform, opacity: getComputedStyle(layer.el).opacity };
    layer.anim?.cancel();
    if (t === 0) { layer.el.remove(); return; }
    const a = layer.el.animate([from, { transform: from.transform, opacity: 0 }], { duration: Math.max(t, 1), fill: 'forwards' });
    a.finished.catch(() => {}).then(() => layer.el.remove());
  }

  // תנועה חופשית על המסך (למשל זבוב): כל פעם לנקודה אקראית, עם הפנייה לכיוון התנועה
  wander(layer, D, t) {
    layer.wandering = true;
    const r = this.root.getBoundingClientRect();
    const { cx, cy } = this.g;
    const step = async () => {
      await wait(t);
      while (layer.wandering && layer.el.isConnected) {
        const from = layer.state;
        const nx = (Math.random() * (r.width - 80) + 40 - cx) / D;
        const ny = (Math.random() * (r.height - 160) + 80 - cy) / D;
        const rot = (Math.atan2(ny - from.dy, nx - from.dx) * 180) / Math.PI + 90;
        const to = { ...from, dx: nx, dy: ny, rot };
        const dist = Math.hypot(nx - from.dx, ny - from.dy) * D;
        const ms = Math.max(350, Math.min(1100, dist * 2.2));
        layer.wanderAnim = layer.el.animate(
          [{ transform: getComputedStyle(layer.el).transform }, { transform: this.transform(to, D, layer) }],
          { duration: ms, easing: 'ease-in-out', fill: 'forwards' });
        layer.state = to;
        await layer.wanderAnim.finished.catch(() => {});
        if (Math.random() < 0.35) await wait(200 + Math.random() * 500); // עוצר לרגע, כמו זבוב
      }
    };
    step();
  }

  swapFrames(el, ms) {
    let on = false;
    const id = setInterval(() => {
      on = !on;
      el.querySelectorAll('.frame-next').forEach((img) => { img.style.opacity = on ? 1 : 0; });
    }, ms);
    this.loops.push(id);
    [...el.querySelectorAll('.frame-next')].forEach((img) => { img.style.transition = `opacity ${ms}ms linear`; });
  }

  // השלב האחרון נגמר: הכל חוזר לכפתור
  async finish() {
    // אנימציה שנגמרת בדיוק בציור הכפתור: מחליפים בחזרה מיד, בלי עמעום
    const t = this.anim.config.seamless ? 0 : 350;
    this.stopLoopSound();
    for (const [, layer] of this.layers) this.exit(layer, t);
    this.layers.clear();
    this.bg.style.transition = `background-color ${t}ms ease`;
    this.bg.style.backgroundColor = 'transparent';
    this.button.style.transition = `opacity ${t}ms ease`;
    this.button.classList.remove('scene-hidden');
    await wait(t);
  }

  cleanup() {
    this.stopLoopSound();
    this.players.forEach((p) => { try { p.destroy(); } catch { /* כבר נהרס */ } });
    this.loops.forEach(clearInterval);
    for (const [, layer] of this.layers) { layer.wandering = false; layer.el.remove(); }
    this.layers.clear();
    this.root.querySelectorAll('.scene-layer').forEach((el) => el.remove());
    this.bg.remove();
    this.root.classList.remove('scene-active');
    this.button.classList.remove('scene-hidden', 'in-scene');
    this.button.style.transition = '';
    this.mock?.remove();
  }
}
