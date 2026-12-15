// מנוע ההתקדמות של המשתמש: אוסף, סטטיסטיקה והישגים.
// ההישגים מחושבים כאן מיד בלחיצה (Instant Unlock). השרת מחשב אותם שוב בסנכרון ושומר אותם.
import { DEMO_LIST } from './demo-data.js';

const DEMO_KEY = 'anim.demoProgress.v1';

// הישגי בדיקה למצב הדגמה. בשרת הם מגיעים מטבלת achievements.
const DEMO_ACHIEVEMENTS = [
  { id: 'plays-10', kind: 'plays', threshold: 10, title: '10 לחיצות', description: 'לחצת על הכפתור 10 פעמים', icon: '👆' },
  { id: 'plays-50', kind: 'plays', threshold: 50, title: '50 לחיצות', description: 'לחצת על הכפתור 50 פעמים', icon: '👆' },
  { id: 'unique-3', kind: 'unique', threshold: 3, title: '3 אנימציות באוסף', description: 'אספת 3 אנימציות שונות', icon: '🗂️' },
  { id: 'unique-6', kind: 'unique', threshold: 6, title: '6 אנימציות באוסף', description: 'אספת 6 אנימציות שונות', icon: '🗂️' },
  { id: 'rare-1', kind: 'rarity', param: 'rare', threshold: 1, title: 'נדירה ראשונה', description: 'קיבלת אנימציה נדירה', icon: '💎' },
  { id: 'epic-1', kind: 'rarity', param: 'epic', threshold: 1, title: 'אפית ראשונה', description: 'קיבלת אנימציה אפית', icon: '🔮' },
  { id: 'legendary-1', kind: 'rarity', param: 'legendary', threshold: 1, title: 'אגדית ראשונה', description: 'קיבלת אנימציה אגדית', icon: '👑' },
  { id: 'tag-celebrate-3', kind: 'tag', param: 'חגיגה', threshold: 3, title: '3 אנימציות חגיגה', description: 'אספת 3 אנימציות עם התגית חגיגה', icon: '🎉' },
  { id: 'streak-3', kind: 'streak', threshold: 3, title: '3 ימים ברצף', description: 'לחצת לפחות פעם אחת ב-3 ימים רצופים', icon: '🔥' },
];

export function localDay(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function streaks(daySet) {
  const days = [...daySet].sort();
  let best = 0, run = 0, prev = null;
  for (const d of days) {
    const t = Date.parse(d + 'T00:00:00Z');
    run = prev !== null && t - prev === 86400000 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = t;
  }
  const today = Date.parse(localDay() + 'T00:00:00Z');
  const current = prev !== null && today - prev <= 86400000 ? run : 0;
  return { best, current };
}

export class Progress {
  constructor({ stats = {}, collection = [], achievements = [], totals = {} } = {}, { demo = false } = {}) {
    this.demo = demo;
    this.plays = Number(stats.plays) || 0;
    this.firstPlay = stats.first_play || null;
    this.days = new Set(stats.days || []);
    this.collection = new Map(collection.map((c) => [c.id, c]));
    this.achievements = achievements;
    this.totals = totals;
    this.serverBest = Number(stats.best_streak) || 0;
  }

  static demoState() {
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(DEMO_KEY) || '{}'); } catch { /* ריק */ }
    const byRarity = {}, byTag = {};
    for (const a of DEMO_LIST) {
      byRarity[a.rarity_tier] = (byRarity[a.rarity_tier] || 0) + 1;
      for (const t of a.tags || []) byTag[t] = (byTag[t] || 0) + 1;
    }
    const unlocked = saved.unlocked || {};
    return new Progress({
      stats: { plays: saved.plays, days: saved.days, first_play: saved.firstPlay },
      collection: saved.collection || [],
      achievements: DEMO_ACHIEVEMENTS.map((a) => ({ ...a, unlocked_at: unlocked[a.id] || null })),
      totals: { published: DEMO_LIST.length, by_rarity: byRarity, by_tag: byTag },
    }, { demo: true });
  }

  save() {
    if (!this.demo) return;
    const unlocked = {};
    for (const a of this.achievements) if (a.unlocked_at) unlocked[a.id] = a.unlocked_at;
    try {
      localStorage.setItem(DEMO_KEY, JSON.stringify({
        plays: this.plays, days: [...this.days], firstPlay: this.firstPlay,
        collection: [...this.collection.values()], unlocked,
      }));
    } catch { /* מלא */ }
  }

  get stats() {
    const byRarity = {}, byTag = {};
    for (const c of this.collection.values()) {
      byRarity[c.rarity_tier] = (byRarity[c.rarity_tier] || 0) + 1;
      for (const t of c.tags || []) byTag[t] = (byTag[t] || 0) + 1;
    }
    const s = streaks(this.days);
    return {
      plays: this.plays,
      unique: this.collection.size,
      by_rarity: byRarity,
      by_tag: byTag,
      best_streak: Math.max(s.best, this.serverBest),
      current_streak: s.current,
      first_play: this.firstPlay,
    };
  }

  // ערך נוכחי מול הסף של הישג
  current(a, st = this.stats) {
    switch (a.kind) {
      case 'plays': return st.plays;
      case 'unique': return st.unique;
      case 'rarity': return st.by_rarity[a.param] || 0;
      case 'tag': return st.by_tag[a.param] || 0;
      case 'streak': return st.best_streak;
      default: return 0;
    }
  }

  // רושם לחיצה ומחזיר את ההישגים שנפתחו בה
  recordPlay(anim) {
    const now = new Date();
    this.plays += 1;
    this.days.add(localDay(now));
    if (!this.firstPlay) this.firstPlay = now.toISOString();
    const c = this.collection.get(anim.id);
    if (c) c.plays = (c.plays || 0) + 1;
    else {
      this.collection.set(anim.id, {
        id: anim.id, name: anim.name, rarity_tier: anim.rarity_tier, engine_type: anim.engine_type,
        assets: anim.assets, config: anim.config, tags: anim.tags || [], has_sound: anim.has_sound,
        first_seen_at: now.toISOString(), plays: 1,
      });
    }
    const unlocked = this.evaluate();
    this.save();
    return unlocked;
  }

  evaluate() {
    const st = this.stats;
    const fresh = [];
    for (const a of this.achievements) {
      if (!a.unlocked_at && this.current(a, st) >= a.threshold) {
        a.unlocked_at = new Date().toISOString();
        fresh.push(a);
      }
    }
    return fresh;
  }

  // השרת פתח הישגים (למשל רצף שהושג במכשיר אחר). מחזיר את אלה שהמשתמש עוד לא ראה.
  applyServerUnlocks(ids = []) {
    const fresh = [];
    for (const id of ids) {
      const a = this.achievements.find((x) => x.id === id);
      if (a && !a.unlocked_at) { a.unlocked_at = new Date().toISOString(); fresh.push(a); }
    }
    return fresh;
  }
}
