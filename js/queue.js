// משיכה אגירתית (Sliding Window & Batching) + סנכרון Piggyback
import { QUEUE } from './config.js';
import { getSupabase } from './supabase.js';
import { demoBatch } from './demo-data.js';

const LOG_KEY = 'anim.playLog.v2';
const MAX_LOG = 500;
const TZ = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } })();

function storage() {
  try { return window.localStorage; } catch { return null; }
}
function readLog() {
  try { return JSON.parse(storage()?.getItem(LOG_KEY) || '[]'); } catch { return []; }
}
function writeLog(log) {
  try { storage()?.setItem(LOG_KEY, JSON.stringify(log.slice(-MAX_LOG))); } catch { /* מלא או חסום */ }
}

export class AnimationQueue {
  // onServerUnlocks: נקרא עם מזהי הישגים שהשרת פתח בסנכרון
  constructor(renderer, { onServerUnlocks } = {}) {
    this.renderer = renderer;
    this.items = [];          // [{ anim, prepared: Promise|null }]
    this.fetching = null;
    this.onServerUnlocks = onServerUnlocks || (() => {});
  }

  get pendingEvents() { return readLog().length; }

  // רושם הפעלה מקומית, עם השעה המקומית ואזור הזמן. נשלח עם המשיכה הבאה.
  logPlay(anim, { replay = false } = {}) {
    const now = new Date();
    const log = readLog();
    log.push({
      id: crypto.randomUUID(), animation_id: anim.id, played_at: now.toISOString(),
      tz: TZ, local_hour: now.getHours(), local_dow: now.getDay(), replay,
    });
    writeLog(log);
  }

  // שולח את הלוג לשרת. size=0: רק סנכרון, בלי לבקש אנימציות.
  async call(size, exclude = []) {
    const sb = await getSupabase();
    if (!sb) {
      writeLog([]); // במצב הדגמה אין שרת לשלוח אליו
      return demoBatch(size, exclude);
    }
    const events = readLog();
    const { data, error } = await sb.rpc('next_batch_v2', { p_events: events, p_size: size, p_exclude: exclude });
    if (error) throw error;
    const sent = new Set(events.map((e) => e.id));
    writeLog(readLog().filter((e) => !sent.has(e.id))); // אירועים חדשים שנוספו בינתיים נשארים
    if (data?.unlocked?.length) this.onServerUnlocks(data.unlocked);
    return data?.batch || [];
  }

  sync() {
    if (!this.pendingEvents) return Promise.resolve();
    return this.call(0).catch(() => {});
  }

  async fetchBatch() {
    if (this.fetching) return this.fetching;
    const exclude = this.items.map((i) => i.anim.id);
    this.fetching = (async () => {
      const batch = await this.call(QUEUE.batchSize, exclude);
      for (const anim of batch) this.items.push({ anim, prepared: null });
      this.preloadAhead();
      return batch.length;
    })().finally(() => { this.fetching = null; });
    return this.fetching;
  }

  // טוען מראש רק את מספר הקבצים הקטן שבראש התור (כולל הקול)
  preloadAhead() {
    this.items.slice(0, QUEUE.preload).forEach((item) => {
      if (!item.prepared) {
        item.prepared = this.renderer.prepare(item.anim);
        item.prepared.catch(() => {}); // השגיאה תטופל בזמן ההפעלה
      }
    });
  }

  // אנימציה שלא הושלמה חוזרת לתור, במקום אקראי
  requeue(item) {
    const i = Math.floor(Math.random() * (this.items.length + 1));
    this.items.splice(i, 0, item);
  }

  async next() {
    if (!this.items.length) await this.fetchBatch();
    const item = this.items.shift();
    if (!item) return null;
    this.preloadAhead();
    if (this.items.length < QUEUE.lowWater) this.fetchBatch().catch(() => {});
    return item;
  }
}
