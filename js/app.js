import { isConfigured } from './config.js';
import { Renderer } from './renderer.js';
import { AnimationQueue } from './queue.js';

const TIER_LABELS = { common: 'נפוצה', rare: 'נדירה', epic: 'אפית', legendary: 'אגדית' };

const btn = document.getElementById('surprise');
const label = btn.querySelector('.surprise-label');
const reveal = document.getElementById('reveal');
const countEl = document.getElementById('count');
const syncEl = document.getElementById('sync');

const renderer = new Renderer(document.getElementById('stage'));
const queue = new AnimationQueue(renderer);

let plays = Number(localStorage.getItem('anim.plays') || 0);
let busy = false;

if (!isConfigured()) document.getElementById('mode').hidden = false;

function updateFooter() {
  countEl.textContent = `${plays} הפעלות`;
  const pending = isConfigured() ? queue.pendingEvents : 0;
  syncEl.textContent = pending ? `${pending} ממתינות לסנכרון` : '';
}

function setReady(ready, text = 'לחצו להפתעה') {
  btn.disabled = !ready;
  label.textContent = text;
}

async function start() {
  try {
    await queue.fetchBatch();
    setReady(queue.items.length > 0, queue.items.length ? 'לחצו להפתעה' : 'אין אנימציות זמינות');
  } catch (err) {
    console.error(err);
    setReady(false, 'אין חיבור');
    setTimeout(start, 4000);
  }
  updateFooter();
}

btn.addEventListener('click', async () => {
  if (busy) return;
  busy = true;
  btn.disabled = true;
  reveal.classList.remove('show');
  try {
    const item = await queue.next();
    if (!item) { setReady(false, 'אין אנימציות זמינות'); return; }
    const { anim } = item;
    queue.logPlay(anim);
    plays += 1;
    localStorage.setItem('anim.plays', String(plays));
    const tier = anim.rarity_tier || 'common';
    reveal.innerHTML = '';
    const name = document.createElement('strong');
    name.textContent = anim.name;
    const t = document.createElement('span');
    t.className = `tier tier-${tier}`;
    t.textContent = TIER_LABELS[tier] || tier;
    reveal.append(name, t);
    void reveal.offsetWidth;
    reveal.classList.add('show');
    updateFooter();
    await renderer.play(anim, item.prepared);
  } catch (err) {
    console.error('הפעלת האנימציה נכשלה', err);
  } finally {
    busy = false;
    setReady(true);
    updateFooter();
  }
});

start();
