// משיכה אגירתית (Sliding Window & Batching) + סנכרון Piggyback
import { QUEUE } from './config.js';
import { getSupabase } from './supabase.js';
import { demoBatch } from './demo-data.js';

const LOG_KEY = 'anim.playLog.v1';
const DEVICE_KEY = 'anim.deviceId.v1';
const MAX_LOG = 500;

function storage() {
  try { return window.localStorage; } catch { return null; }
}

export function getDeviceId() {
  const ls = storage();
  let id = ls?.getItem(DEVICE_KEY);
  if (!id) {
    id = crypto.randomUUID();
    ls?.setItem(DEVICE_KEY, id);
  }
  return id;
}

function readLog() {
  try { return JSON.parse(storage()?.getItem(LOG_KEY) || '[]'); } catch { return []; }
}
function writeLog(log) {
  try { storage()?.setItem(LOG_KEY, JSON.stringify(log.slice(-MAX_LOG))); } catch { /* מלא או חסום */ }
}

export class AnimationQueue {
  constructor(renderer) {
    this.renderer = renderer;
    this.items = [];          // [{ anim, prepared: Promise|null }]
    this.fetching = null;
    this.deviceId = getDeviceId();
  }

  get pendingEvents() { return readLog().length; }

  // רושם הפעלה מקומית — יישלח עם המשיכה הבאה
  logPlay(anim) {
    const log = readLog();
    log.push({ id: crypto.randomUUID(), animation_id: anim.id, played_at: new Date().toISOString() });
    writeLog(log);
  }

  async fetchBatch() {
    if (this.fetching) return this.fetching;
    const exclude = this.items.map((i) => i.anim.id);
    this.fetching = (async () => {
      const sb = await getSupabase();
      let batch;
      if (!sb) {
        batch = demoBatch(QUEUE.batchSize, exclude);
        writeLog([]); // במצב הדגמה אין שרת לשלוח אליו
      } else {
        const events = readLog();
        const { data, error } = await sb.rpc('next_batch', {
          p_user_id: this.deviceId,
          p_events: events,
          p_size: QUEUE.batchSize,
          p_exclude: exclude,
        });
        if (error) throw error;
        // השרת קיבל — מוחקים רק את מה שנשלח (אירועים חדשים שנוספו בינתיים נשארים)
        const sent = new Set(events.map((e) => e.id));
        writeLog(readLog().filter((e) => !sent.has(e.id)));
        batch = data || [];
      }
      for (const anim of batch) this.items.push({ anim, prepared: null });
      this.preloadAhead();
      return batch.length;
    })().finally(() => { this.fetching = null; });
    return this.fetching;
  }

  // טוען מראש רק את מספר הקבצים הקטן שבראש התור
  preloadAhead() {
    this.items.slice(0, QUEUE.preload).forEach((item) => {
      if (!item.prepared) {
        item.prepared = this.renderer.prepare(item.anim);
        item.prepared.catch(() => {}); // השגיאה תטופל בזמן ההפעלה
      }
    });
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
