import { isConfigured } from './config.js';
import { getSupabase } from './supabase.js';
import { Renderer, unlockAudio, isMuted, setMuted, lottieLib, resolveAsset } from './renderer.js';
import { pressFeedback } from './stages.js';
import { createButtonPress } from './button-press.js';
import { AnimationQueue } from './queue.js';
import { Progress } from './progress.js';
import { signIn, loadProfile, editProfile } from './auth.js';

const $ = (id) => document.getElementById(id);
const TIER_LABELS = { common: 'נפוצה', rare: 'נדירה', epic: 'אפית', legendary: 'אגדית' };
const TIERS = ['common', 'rare', 'epic', 'legendary'];
const DEFAULT_CELEBRATION = {
  id: 'celebration', engine_type: 'confetti',
  config: { bursts: [{ particleCount: 90, spread: 100, startVelocity: 38, origin: { y: 0.55 }, colors: ['#FFD166', '#24F0D5', '#8A6BFF'] }] },
};

const renderer = new Renderer($('stage'));
let sb = null;
let user = null;
let profile = null;
let progress = null;
let queue = null;
let press = null; // הלחיצה המציאותית של הכפתור (כשהכפתור מצויר מ-Lottie)
let busy = false;
let testAnim = null; // מצב בדיקה: ?test=<שם או מזהה> מפעיל רק את האנימציה הזו, בלי לספור

function show(viewId) {
  for (const v of document.querySelectorAll('.view')) v.hidden = v.id !== viewId;
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------- הפעלה ----------
async function boot() {
  sb = await getSupabase();
  if (sb) {
    const { data: { session } } = await sb.auth.getSession();
    user = session?.user || await signIn(sb);
    profile = await loadProfile(sb, user.id);
    if (!profile?.age_group) profile = await editProfile(sb, user.id, profile);
    const { data, error } = await sb.rpc('my_progress');
    if (error) throw error;
    progress = new Progress(data);
  } else {
    $('mode').hidden = false;
    progress = Progress.demoState();
  }

  queue = new AnimationQueue(renderer, {
    onServerUnlocks: (ids) => celebrate(progress.applyServerUnlocks(ids)),
  });
  updateMute();
  updateFooter();
  show('home-view');
  mountButtonFace();
  const testKey = new URLSearchParams(location.search).get('test');
  if (testKey) {
    testAnim = await loadTestAnim(testKey);
    $('mode').hidden = false;
    $('mode').textContent = testAnim ? 'בדיקה: ' + testAnim.name : 'לא נמצאה אנימציה לבדיקה';
  }
  await fillQueue();

  // סנכרון כשהאפליקציה עוברת לרקע
  document.addEventListener('visibilitychange', () => { if (document.hidden) queue.sync(); });
}

// הכפתור מצויר מקובץ Lottie (assets/lottie/button.json). אנימציות שנבנות על אותה תבנית
// מתחילות ונגמרות בדיוק בציור הזה, כך שהמעבר מהכפתור לאנימציה ובחזרה רציף לעין.
async function mountButtonFace() {
  try {
    const lottie = await lottieLib();
    const btn = $('surprise');
    const face = document.createElement('div');
    face.className = 'btn-face';
    face.setAttribute('aria-hidden', 'true');
    btn.prepend(face);
    const player = lottie.loadAnimation({
      container: face, renderer: 'svg', loop: false, autoplay: false,
      path: resolveAsset('assets/lottie/button.json'),
    });
    player.addEventListener('DOMLoaded', () => {
      player.goToAndStop(0, true);
      btn.classList.add('lottie-face');
      press = createButtonPress(btn, player);
      btn._press = press;
      btn._facePlayer = player;
    });
  } catch (err) {
    console.warn('ציור הכפתור מ-Lottie נכשל, נשאר הכפתור הרגיל', err);
  }
}

// מצב בדיקה: טוען אנימציה אחת לפי שם או מזהה
async function loadTestAnim(raw) {
  // מקבל שם מלא, חלק מהשם או מזהה. קו תחתון נחשב רווח (נוח בקישורים: ?test=ירח_וזאב)
  const key = raw.replace(/_/g, ' ').trim();
  if (sb) {
    if (/^[0-9a-f-]{36}$/i.test(key)) {
      const { data } = await sb.from('animations').select('*').eq('id', key).limit(1);
      return data?.[0] || null;
    }
    const exact = await sb.from('animations').select('*').eq('name', key).limit(1);
    if (exact.data?.[0]) return exact.data[0];
    const part = await sb.from('animations').select('*').ilike('name', `%${key}%`).limit(1);
    return part.data?.[0] || null;
  }
  const { DEMO_LIST } = await import('./demo-data.js');
  const { OBA_LIST } = await import('./oba-data.js');
  const all = [...DEMO_LIST, ...OBA_LIST];
  return all.find((a) => a.id === key || a.name === key) || all.find((a) => a.name.includes(key)) || null;
}

async function fillQueue() {
  try {
    await queue.fetchBatch();
    setReady(queue.items.length > 0, queue.items.length ? 'לחצו להפתעה' : 'אין אנימציות זמינות');
  } catch (err) {
    console.error(err);
    setReady(false, 'אין חיבור');
    setTimeout(fillQueue, 4000);
  }
}

function setReady(ready, text = 'לחצו להפתעה') {
  $('surprise').disabled = !ready;
  $('surprise').querySelector('.surprise-label').textContent = text;
  $('surprise').setAttribute('aria-label', text || 'הפתעה');
}

function updateFooter() {
  const st = progress.stats;
  $('count').textContent = `${st.plays} לחיצות`;
  $('streak').textContent = st.current_streak > 1 ? `🔥 ${st.current_streak} ימים ברצף` : '';
}

function updateMute() {
  $('mute-btn').textContent = isMuted() ? '🔇' : '🔊';
  $('mute-btn').setAttribute('aria-label', isMuted() ? 'הפעלת קול' : 'השתקה');
}

function hideReveal() {
  const reveal = $('reveal');
  reveal.classList.remove('show');
  reveal.classList.add('hide');
}

function revealAnim(anim) {
  const reveal = $('reveal');
  reveal.classList.remove('show', 'hide');
  const tier = anim.rarity_tier || 'common';
  reveal.innerHTML = `<strong>${esc(anim.name)}</strong>
    <span class="tier tier-${tier}">${TIER_LABELS[tier] || tier}</span>${anim.has_sound ? ' <span class="sound-mark" title="כוללת קול">🔊</span>' : ''}`;
  void reveal.offsetWidth;
  reveal.classList.add('show');
}

$('surprise').addEventListener('click', async () => {
  if (busy) return; // בזמן שאנימציה רצה אין לחיצה נוספת (מנוע השלבים מטפל בלחיצות שלו)
  unlockAudio(); // חייב לקרות בתוך הלחיצה עצמה
  pressFeedback($('surprise')); // חיווי ויזואלי ורטט (אם הלחיצה לא הגיעה ממגע, שכבר הציג אותם)
  busy = true;
  setReady(false, '');
  $('reveal').classList.remove('show');
  $('reveal').innerHTML = '';
  try {
    const itemP = testAnim ? { anim: testAnim, prepared: renderer.prepare(testAnim) } : queue.next();
    // האנימציה מתחילה כשהכפתור חזר מהלחיצה (פחות מרבע שנייה), כדי שתתחיל בדיוק מציור הכפתור
    await press?.settled();
    const item = await itemP;
    if (!item) { setReady(false, 'אין אנימציות זמינות'); return; }
    const { anim } = item;
    // השם והנדירות מופיעים 2 שניות אחרי שהאנימציה מתחילה, ונעלמים כשהיא נגמרת
    const revealTimer = setTimeout(() => revealAnim(anim), 2000);
    let result;
    try {
      result = await renderer.play(anim, item.prepared, { root: $('scene'), button: $('surprise') });
    } finally {
      clearTimeout(revealTimer);
      hideReveal();
    }
    if (testAnim) return; // בבדיקה לא סופרים ולא רושמים
    if (!result.completed) {
      // לא הושלמה (המשתמש לא לחץ להמשך): לא נחשבת, וחוזרת לתור למקום אקראי
      queue.requeue(item);
      return;
    }
    queue.logPlay(anim);
    const unlocked = progress.recordPlay(anim);
    updateFooter();
    await celebrate(unlocked);
  } catch (err) {
    console.error('הפעלת האנימציה נכשלה', err);
  } finally {
    busy = false;
    setReady(true);
  }
});

$('mute-btn').addEventListener('click', () => {
  setMuted(!isMuted());
  if (isMuted()) renderer.stopSound();
  updateMute();
});

// ---------- הישג שנפתח: אנימציה והודעה ----------
let celebrating = Promise.resolve();
function celebrate(list) {
  if (!list?.length) return celebrating;
  celebrating = celebrating.then(async () => {
    for (const a of list) {
      const anim = a.celebration || DEFAULT_CELEBRATION;
      const card = new Promise((resolve) => {
        $('unlock-icon').textContent = a.icon || '🏅';
        $('unlock-title').textContent = a.title;
        $('unlock-desc').textContent = a.description || '';
        $('unlock').hidden = false;
        const close = () => { clearTimeout(t); $('unlock').hidden = true; resolve(); };
        const t = setTimeout(close, 5000);
        $('unlock-ok').onclick = close;
        $('unlock-ok').focus();
      });
      await Promise.all([renderer.play(anim).catch(() => {}), card]);
    }
    if (!$('trophy-view').hidden) renderTrophy();
  });
  return celebrating;
}

// ---------- תפריט ----------
function openMenu(open) {
  $('menu').hidden = !open;
  $('menu-btn').setAttribute('aria-expanded', String(open));
  $('menu-user').textContent = user ? (user.email || user.phone || '') : 'מצב הדגמה: ההתקדמות נשמרת רק במכשיר הזה';
  document.querySelector('[data-action=profile]').hidden = !sb;
  document.querySelector('[data-action=logout]').hidden = !sb;
}
$('menu-btn').addEventListener('click', () => openMenu(true));
$('menu').addEventListener('click', async (e) => {
  if (e.target.closest('[data-close]')) return openMenu(false);
  const action = e.target.closest('[data-action]')?.dataset.action;
  if (!action) return;
  openMenu(false);
  if (action === 'trophy') { renderTrophy(); show('trophy-view'); }
  if (action === 'profile') { profile = await editProfile(sb, user.id, profile, { canCancel: true }); show('home-view'); }
  if (action === 'logout') { await queue.sync(); await sb.auth.signOut(); location.reload(); }
});

// ---------- חדר הגביעים ----------
let tab = 'achievements';
$('trophy-close').addEventListener('click', () => show('home-view'));
document.querySelector('#trophy-view .tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-tab]');
  if (!b) return;
  tab = b.dataset.tab;
  renderTrophy();
});

function renderTrophy() {
  document.querySelectorAll('#trophy-view .tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  for (const name of ['achievements', 'collection', 'stats']) $('tab-' + name).hidden = name !== tab;
  if (tab === 'achievements') renderAchievements();
  if (tab === 'collection') renderCollection();
  if (tab === 'stats') renderStats();
}

function renderAchievements() {
  const st = progress.stats;
  const items = [...progress.achievements].sort((a, b) => Boolean(b.unlocked_at) - Boolean(a.unlocked_at));
  $('tab-achievements').innerHTML = items.map((a) => {
    const cur = Math.min(progress.current(a, st), a.threshold);
    const pct = Math.round((100 * cur) / a.threshold);
    return `<div class="ach ${a.unlocked_at ? 'done' : ''}">
      <div class="ach-icon">${esc(a.icon || '🏅')}</div>
      <div class="ach-title">${esc(a.title)}</div>
      <div class="ach-desc">${esc(a.description)}</div>
      ${a.unlocked_at
        ? `<div class="ach-date">נפתח ב-${new Date(a.unlocked_at).toLocaleDateString('he-IL')}</div>`
        : `<div class="bar" aria-label="${cur} מתוך ${a.threshold}"><span style="width:${pct}%"></span></div><div class="ach-date">${cur} / ${a.threshold}</div>`}
    </div>`;
  }).join('') || '<p class="muted">אין הישגים מוגדרים</p>';
}

function renderCollection() {
  const list = [...progress.collection.values()].sort((a, b) => String(b.first_seen_at).localeCompare(String(a.first_seen_at)));
  const total = progress.totals.published || 0;
  $('tab-collection').innerHTML = `<p class="muted">${list.length} מתוך ${total} אנימציות. לחיצה על אנימציה מפעילה אותה שוב.</p>` +
    list.map((c) => `<button class="col-item" data-id="${esc(c.id)}" type="button">
        <span class="col-name">${esc(c.name)}${c.has_sound ? ' <span class="sound-mark">🔊</span>' : ''}</span>
        <span class="tier tier-${c.rarity_tier}">${TIER_LABELS[c.rarity_tier] || ''}</span>
        <span class="muted small">${c.plays || 1} פעמים</span>
      </button>`).join('');
}

$('tab-collection').addEventListener('click', async (e) => {
  const id = e.target.closest('.col-item')?.dataset.id;
  const anim = id && progress.collection.get(id);
  if (!anim || busy) return;
  unlockAudio();
  busy = true;
  try {
    queue.logPlay(anim, { replay: true }); // הפעלה חוזרת מהאוסף: נרשמת, אבל לא נספרת כלחיצה
    await renderer.play(anim);
  } catch (err) { console.error(err); } finally { busy = false; }
});

function renderStats() {
  const st = progress.stats;
  const t = progress.totals;
  const rarityRows = TIERS.map((tier) => {
    const have = st.by_rarity[tier] || 0, all = t.by_rarity?.[tier] || 0;
    const pct = all ? Math.round((100 * have) / all) : 0;
    return `<div class="stat-row"><span class="tier tier-${tier}">${TIER_LABELS[tier]}</span>
      <div class="bar"><span class="fill-${tier}" style="width:${pct}%"></span></div><span class="num">${have} / ${all}</span></div>`;
  }).join('');
  const tags = Object.entries(t.by_tag || {}).sort((a, b) => b[1] - a[1]);
  const tagRows = tags.map(([tag, all]) => {
    const have = st.by_tag[tag] || 0;
    const pct = Math.round((100 * have) / all);
    return `<div class="stat-row"><span>${esc(tag)}</span><div class="bar"><span style="width:${pct}%"></span></div><span class="num">${have} / ${all}</span></div>`;
  }).join('');
  $('tab-stats').innerHTML = `
    <div class="kpis">
      <div class="kpi"><b>${st.plays}</b><span>לחיצות</span></div>
      <div class="kpi"><b>${st.unique} / ${t.published || 0}</b><span>באוסף</span></div>
      <div class="kpi"><b>${st.current_streak}</b><span>ימים ברצף</span></div>
      <div class="kpi"><b>${st.best_streak}</b><span>רצף שיא</span></div>
    </div>
    <div class="card stack"><h2>לפי נדירות</h2>${rarityRows}</div>
    <div class="card stack"><h2>לפי סוג</h2>${tagRows || '<p class="muted">אין עדיין סוגים</p>'}</div>
    ${st.first_play ? `<p class="muted small">לחיצה ראשונה: ${new Date(st.first_play).toLocaleDateString('he-IL')}</p>` : ''}`;
}

boot().catch((err) => {
  console.error(err);
  show('loading-view');
  document.querySelector('#loading-view p').textContent = 'משהו השתבש בטעינה. נסו לרענן את הדף.';
});
