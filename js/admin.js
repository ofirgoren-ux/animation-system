import { STORAGE_BUCKET } from './config.js';
import { getSupabase } from './supabase.js';
import { Renderer, unlockAudio, resolveAsset } from './renderer.js';
import { initAnalytics } from './analytics.js';

const $ = (id) => document.getElementById(id);

const STATUS_LABELS = { draft: 'טיוטה', qa: 'QA', published: 'באוויר', archived: 'ארכיון' };
const TIER_LABELS = { common: 'נפוצה', rare: 'נדירה', epic: 'אפית', legendary: 'אגדית' };
const ENGINE_LABELS = { confetti: 'קונפטי', lottie: 'Lottie', emoji: 'אימוג\'י', video: 'וידאו', stages: 'שלבים' };
const FILE_ENGINES = ['lottie', 'video'];

// מחזור חיים: Draft -> QA -> Published -> Archived (תואם לטריגר במסד הנתונים)
const TRANSITIONS = {
  draft: [{ to: 'qa', label: 'שליחה ל-QA' }],
  qa: [{ to: 'published', label: 'פרסום', primary: true }, { to: 'draft', label: 'החזרה לטיוטה' }],
  published: [{ to: 'archived', label: 'העברה לארכיון' }],
  archived: [{ to: 'draft', label: 'שחזור לטיוטה' }],
};

const DEFAULT_CONFIG = {
  confetti: { bursts: [{ particleCount: 120, spread: 70, origin: { y: 0.65 } }] },
  lottie: { speed: 1 },
  emoji: { emojis: ['🎉', '✨'], count: 30, duration: 2500 },
  video: { fit: 'contain' },
  stages: {
    wait_timeout_ms: 20000,
    stages: [
      { button: 'show', sound: 'my_sound', duration: 'sound' },
    ],
  },
};

const MAX_FILE_MB = { lottie: 5, video: 15, stages: 2 };
const MAX_SOUND_MB = 1;

let sb;
let animations = [];
let filter = 'all';
let current = null;     // האובייקט שנערך כרגע
let isNew = false;
let dirty = false;

const previewRenderer = new Renderer($('preview'));

// ---------- אתחול וכניסה ----------
async function init() {
  sb = await getSupabase();
  if (!sb) { $('setup-view').hidden = false; return; }
  const { data: { session } } = await sb.auth.getSession();
  if (session) await enter(session.user);
  else $('login-view').hidden = false;
}

$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('login-error').textContent = '';
  const { data, error } = await sb.auth.signInWithPassword({
    email: $('login-email').value.trim(),
    password: $('login-password').value,
  });
  if (error) { $('login-error').textContent = 'הכניסה נכשלה: ' + error.message; return; }
  await enter(data.user);
});

$('logout-btn').addEventListener('click', async () => {
  await sb.auth.signOut();
  location.reload();
});

async function enter(user) {
  const { data: adminRow } = await sb.from('admins').select('user_id').eq('user_id', user.id).maybeSingle();
  if (!adminRow) {
    $('login-view').hidden = false;
    $('login-error').textContent = 'המשתמש מחובר, אבל אינו מוגדר כמנהל (טבלת admins).';
    await sb.auth.signOut();
    return;
  }
  $('login-view').hidden = true;
  $('main-view').hidden = false;
  $('user-email').textContent = user.email;
  await loadList();
  initAnalytics(sb);
}

// ---------- רשימה ----------
async function loadList(selectId) {
  const { data, error } = await sb
    .from('animations')
    .select('id,name,status,weight,rarity_tier,engine_type,tags,assets,config,has_sound,play_count,updated_at')
    .order('updated_at', { ascending: false });
  if (error) { alert('טעינת הרשימה נכשלה: ' + error.message); return; }
  animations = data;
  renderList();
  if (selectId) openEditor(animations.find((a) => a.id === selectId));
}

function renderList() {
  const ul = $('list');
  ul.innerHTML = '';
  const shown = animations.filter((a) => filter === 'all' || a.status === filter);
  if (!shown.length) {
    const li = document.createElement('li');
    li.className = 'list-empty';
    li.textContent = 'אין פריטים';
    ul.appendChild(li);
  }
  for (const a of shown) {
    const li = document.createElement('li');
    li.className = 'list-item' + (current && a.id === current.id ? ' active' : '');
    li.tabIndex = 0;
    li.innerHTML = `
      <div class="li-top"><span class="li-name"></span><span class="status-pill s-${a.status}">${STATUS_LABELS[a.status]}</span></div>
      <div class="li-meta"><span class="tier-${a.rarity_tier}">${TIER_LABELS[a.rarity_tier]}</span> · ${ENGINE_LABELS[a.engine_type] || a.engine_type}${a.has_sound ? ' · 🔊' : ''} · משקל ${a.weight} · ${Number(a.play_count).toLocaleString('he-IL')} הפעלות</div>`;
    li.querySelector('.li-name').textContent = a.name;
    const open = () => confirmLeave() && openEditor(a);
    li.addEventListener('click', open);
    li.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
    ul.appendChild(li);
  }
}

$('status-tabs').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-status]');
  if (!b) return;
  filter = b.dataset.status;
  document.querySelectorAll('#status-tabs button').forEach((x) => x.classList.toggle('active', x === b));
  renderList();
});

$('new-btn').addEventListener('click', () => {
  if (!confirmLeave()) return;
  isNew = true;
  openEditor({
    id: crypto.randomUUID(), name: '', status: 'draft', weight: 50, rarity_tier: 'common',
    engine_type: 'confetti', tags: [], assets: {}, config: DEFAULT_CONFIG.confetti, has_sound: false,
  }, true);
  $('f-name').focus();
});

function confirmLeave() {
  return !dirty || confirm('יש שינויים שלא נשמרו. להמשיך בלי לשמור?');
}

// ---------- עורך (Asset Builder) ----------
function openEditor(a, fresh = false) {
  if (!a) return;
  isNew = fresh;
  current = structuredClone(a);
  dirty = false;
  $('empty-editor').hidden = true;
  $('editor').hidden = false;
  $('f-name').value = a.name;
  $('f-engine').value = a.engine_type;
  $('f-rarity').value = a.rarity_tier;
  $('f-weight').value = a.weight;
  $('f-tags').value = (a.tags || []).join(', ');
  $('f-config').value = JSON.stringify(a.config ?? {}, null, 2);
  $('config-error').textContent = '';
  $('save-msg').textContent = '';
  updateWeight();
  $('f-has-sound').checked = Boolean(a.has_sound);
  updateFileInfo();
  updateSoundInfo();
  updateStatusUi();
  clearPreview();
  // קישור שמפעיל רק את האנימציה הזו באפליקציה, בכל לחיצה, בלי לספור (אפשר לשלוח לטלפון)
  $('test-link').hidden = fresh;
  $('test-link').href = '../?test=' + encodeURIComponent(a.id);
  renderList();
}

function updateStatusUi() {
  const pill = $('f-status');
  pill.textContent = isNew ? 'חדשה (לא נשמרה)' : STATUS_LABELS[current.status];
  pill.className = 'status-pill s-' + current.status;
  const box = $('lifecycle');
  box.innerHTML = '';
  if (!isNew) {
    for (const t of TRANSITIONS[current.status]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn' + (t.primary ? ' go' : '');
      b.textContent = t.label;
      b.addEventListener('click', () => transition(t.to));
      box.appendChild(b);
    }
  }
  $('delete-btn').hidden = isNew || !['draft', 'archived'].includes(current.status);
  const stagesEngine = current.engine_type === 'stages';
  const fileEngine = FILE_ENGINES.includes(current.engine_type) || stagesEngine;
  $('dropzone').classList.toggle('disabled', !fileEngine);
  $('dropzone-text').textContent = stagesEngine
    ? 'גררו לכאן את קבצי השלבים: תמונות (SVG, PNG, GIF) וקולות (MP3, WAV). שם הקובץ בלי הסיומת הוא המפתח שכותבים בתצורה'
    : current.engine_type === 'video'
      ? 'גררו לכאן קובץ וידאו (MP4 או WebM, עד 15MB) או לחצו לבחירה'
      : 'גררו לכאן קובץ Lottie (‎.json) או לחצו לבחירה';
  $('file-input').multiple = stagesEngine;
  $('file-input').accept = stagesEngine ? 'image/*,audio/*,.svg,.mp3,.m4a,.wav,.ogg'
    : current.engine_type === 'video' ? 'video/mp4,video/webm' : '.json,application/json';
}

function updateWeight() {
  const w = Number($('f-weight').value);
  $('f-weight-val').textContent = w;
  const others = animations
    .filter((a) => a.status === 'published' && a.id !== current.id)
    .reduce((s, a) => s + a.weight, 0);
  const pct = (100 * w) / (others + w);
  $('f-prob').textContent = current.status === 'published'
    ? `סיכוי לכל לחיצה: ${pct.toFixed(1)}% מתוך האנימציות שבאוויר`
    : `אם תפורסם: סיכוי של ${pct.toFixed(1)}% לכל לחיצה`;
}

function updateFileInfo() {
  const el = $('f-file');
  el.innerHTML = '';
  const url = current.assets?.file;
  if (current.engine_type === 'stages') {
    const files = current.assets?.files || {};
    const keys = Object.keys(files);
    if (!keys.length) { el.textContent = 'עדיין לא הועלו קבצים לשלבים.'; return; }
    el.append('קבצים (מפתח: קובץ): ');
    keys.forEach((k, i) => {
      const a = document.createElement('a');
      a.href = resolveAsset(files[k]); a.target = '_blank'; a.rel = 'noopener';
      a.textContent = k;
      el.append(i ? ', ' : '', a);
    });
    return;
  }
  if (!FILE_ENGINES.includes(current.engine_type)) { el.textContent = 'למנוע הזה לא צריך קובץ.'; return; }
  if (!url) { el.textContent = 'עדיין לא הועלה קובץ.'; return; }
  const a = document.createElement('a');
  a.href = url; a.target = '_blank'; a.rel = 'noopener';
  a.textContent = decodeURIComponent(url.split('/').pop());
  el.append('קובץ: ', a);
}

function updateSoundInfo() {
  const el = $('f-sound');
  el.innerHTML = '';
  const url = current.assets?.sound;
  $('f-has-sound').disabled = Boolean(url);
  if (url) $('f-has-sound').checked = true;
  if (!url) { el.textContent = 'אין קובץ קול נפרד.'; return; }
  const a = document.createElement('a');
  a.href = url; a.target = '_blank'; a.rel = 'noopener';
  a.textContent = decodeURIComponent(url.split('/').pop());
  const rm = document.createElement('button');
  rm.type = 'button'; rm.className = 'link'; rm.textContent = 'הסרה';
  rm.onclick = () => {
    const { sound, ...rest } = current.assets || {};
    current.assets = rest;
    updateSoundInfo();
    markDirty();
  };
  el.append('קובץ קול: ', a, ' ', rm);
}

function markDirty() { dirty = true; $('save-msg').textContent = 'יש שינויים שלא נשמרו'; }

['f-name', 'f-rarity', 'f-tags', 'f-config', 'f-has-sound'].forEach((id) => $(id).addEventListener('input', markDirty));
$('f-weight').addEventListener('input', () => { updateWeight(); markDirty(); });
$('f-engine').addEventListener('change', () => {
  const prevEngine = current.engine_type;
  current.engine_type = $('f-engine').value;
  // מחליפים לתצורת ברירת מחדל רק אם לא שינו את הקודמת
  if ($('f-config').value.trim() === JSON.stringify(DEFAULT_CONFIG[prevEngine], null, 2) || !$('f-config').value.trim()) {
    $('f-config').value = JSON.stringify(DEFAULT_CONFIG[current.engine_type], null, 2);
  }
  if (current.engine_type === 'video' && !current.assets?.sound) $('f-has-sound').checked = true;
  updateFileInfo();
  updateStatusUi();
  markDirty();
});

function readForm() {
  let config;
  try {
    config = JSON.parse($('f-config').value || '{}');
    if (typeof config !== 'object' || Array.isArray(config) || config === null) throw new Error('התצורה חייבת להיות אובייקט {…}');
  } catch (err) {
    $('config-error').textContent = 'JSON לא תקין: ' + err.message;
    return null;
  }
  $('config-error').textContent = '';
  const name = $('f-name').value.trim();
  if (!name) { $('save-msg').textContent = 'חסר שם'; $('f-name').focus(); return null; }
  return {
    id: current.id,
    name,
    engine_type: $('f-engine').value,
    rarity_tier: $('f-rarity').value,
    weight: Number($('f-weight').value),
    tags: $('f-tags').value.split(',').map((t) => t.trim()).filter(Boolean),
    assets: current.assets || {},
    has_sound: $('f-has-sound').checked || Boolean(current.assets?.sound),
    config,
  };
}

async function save() {
  const row = readForm();
  if (!row) return false;
  $('save-btn').disabled = true;
  $('save-msg').textContent = 'שומר…';
  const q = isNew
    ? sb.from('animations').insert(row).select().single()
    : sb.from('animations').update(row).eq('id', row.id).select().single();
  const { data, error } = await q;
  $('save-btn').disabled = false;
  if (error) { $('save-msg').textContent = 'השמירה נכשלה: ' + error.message; return false; }
  isNew = false;
  dirty = false;
  await loadList(data.id);
  $('save-msg').textContent = 'נשמר ✓';
  return true;
}

$('editor').addEventListener('submit', (e) => { e.preventDefault(); save(); });

async function transition(to) {
  if (dirty && !(await save())) return;
  const { error } = await sb.from('animations').update({ status: to }).eq('id', current.id);
  if (error) { $('save-msg').textContent = 'שינוי הסטטוס נכשל: ' + error.message; return; }
  await loadList(current.id);
  $('save-msg').textContent = `הסטטוס עודכן: ${STATUS_LABELS[to]}`;
}

$('delete-btn').addEventListener('click', async () => {
  if (!confirm(`למחוק לצמיתות את "${current.name}"?`)) return;
  const id = current.id;
  const { error } = await sb.from('animations').delete().eq('id', id);
  if (error) { $('save-msg').textContent = 'המחיקה נכשלה: ' + error.message; return; }
  // מנקים גם את הקבצים של האנימציה
  const { data: files } = await sb.storage.from(STORAGE_BUCKET).list(id);
  if (files?.length) await sb.storage.from(STORAGE_BUCKET).remove(files.map((f) => `${id}/${f.name}`));
  current = null;
  dirty = false;
  $('editor').hidden = true;
  $('empty-editor').hidden = false;
  await loadList();
});

// ---------- העלאת קבצים (Drag & Drop) ----------
const dz = $('dropzone');
dz.addEventListener('click', () => (FILE_ENGINES.includes(current?.engine_type) || current?.engine_type === 'stages') && $('file-input').click());
dz.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); dz.click(); } });
['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('over'); }));
dz.addEventListener('drop', (e) => { const fs = [...(e.dataTransfer.files || [])]; if (fs.length) uploadMany(fs); });
$('file-input').addEventListener('change', (e) => { const fs = [...(e.target.files || [])]; if (fs.length) uploadMany(fs); e.target.value = ''; });

async function uploadMany(fs) {
  if (current?.engine_type !== 'stages') return upload(fs[0]);
  const info = $('f-file');
  info.textContent = 'מעלה…';
  const files = { ...(current.assets?.files || {}) };
  try {
    for (const f of fs) {
      if (f.size > MAX_FILE_MB.stages * 1024 * 1024) throw new Error(`${f.name} גדול מ-${MAX_FILE_MB.stages}MB`);
      const key = f.name.replace(/\.[^.]+$/, '').replace(/[^\w\-]+/g, '_');
      files[key] = await putFile(f, f.type || 'application/octet-stream');
    }
  } catch (err) { info.textContent = 'ההעלאה נכשלה: ' + (err.message || err); return; }
  current.assets = { ...(current.assets || {}), files };
  $('f-has-sound').checked = true;
  updateFileInfo();
  markDirty();
}

async function putFile(file, contentType) {
  const safe = file.name.replace(/[^\w.\-]+/g, '_').slice(-60);
  const path = `${current.id}/${Date.now()}-${safe}`;
  const { error } = await sb.storage.from(STORAGE_BUCKET).upload(path, file, {
    contentType,
    cacheControl: '31536000', // שם הקובץ ייחודי, אז ה-CDN יכול לשמור אותו לשנה
    upsert: false,
  });
  if (error) throw error;
  return sb.storage.from(STORAGE_BUCKET).getPublicUrl(path).data.publicUrl;
}

async function upload(file) {
  const info = $('f-file');
  const engine = current.engine_type;
  if (!FILE_ENGINES.includes(engine)) { info.textContent = 'קודם בוחרים מנוע Lottie או וידאו.'; return; }
  if (file.size > MAX_FILE_MB[engine] * 1024 * 1024) { info.textContent = `הקובץ גדול מ-${MAX_FILE_MB[engine]}MB.`; return; }
  let contentType = file.type;
  if (engine === 'lottie') {
    try {
      const json = JSON.parse(await file.text());
      if (!Array.isArray(json.layers)) throw new Error('לא נראה כמו קובץ Lottie (אין layers)');
    } catch (err) {
      info.textContent = 'הקובץ לא תקין: ' + err.message;
      return;
    }
    contentType = 'application/json';
  } else if (!['video/mp4', 'video/webm'].includes(file.type)) {
    info.textContent = 'צריך קובץ MP4 או WebM.';
    return;
  }
  info.textContent = 'מעלה…';
  try {
    current.assets = { ...(current.assets || {}), file: await putFile(file, contentType) };
  } catch (err) { info.textContent = 'ההעלאה נכשלה: ' + err.message; return; }
  if (engine === 'video') $('f-has-sound').checked = true;
  updateFileInfo();
  markDirty();
}

// ---------- העלאת קול ----------
const sz = $('sound-zone');
sz.addEventListener('click', () => current && $('sound-input').click());
sz.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sz.click(); } });
['dragenter', 'dragover'].forEach((ev) => sz.addEventListener(ev, (e) => { e.preventDefault(); sz.classList.add('over'); }));
['dragleave', 'drop'].forEach((ev) => sz.addEventListener(ev, (e) => { e.preventDefault(); sz.classList.remove('over'); }));
sz.addEventListener('drop', (e) => { const f = e.dataTransfer.files?.[0]; if (f) uploadSound(f); });
$('sound-input').addEventListener('change', (e) => { const f = e.target.files?.[0]; if (f) uploadSound(f); e.target.value = ''; });

async function uploadSound(file) {
  const info = $('f-sound');
  const okType = file.type.startsWith('audio/') || /\.(mp3|m4a|wav|ogg)$/i.test(file.name);
  if (!okType) { info.textContent = 'צריך קובץ קול: MP3, M4A, WAV או OGG.'; return; }
  if (file.size > MAX_SOUND_MB * 1024 * 1024) { info.textContent = `קובץ הקול גדול מ-${MAX_SOUND_MB}MB.`; return; }
  info.textContent = 'בודק ומעלה…';
  try {
    // בודקים שהדפדפן מצליח לפענח את הקובץ, ומציגים את האורך שלו
    const AC = window.AudioContext || window.webkitAudioContext;
    const buf = await new AC().decodeAudioData(await file.arrayBuffer());
    const url = await putFile(file, file.type || 'audio/mpeg');
    current.assets = { ...(current.assets || {}), sound: url };
    updateSoundInfo();
    info.append(` (${buf.duration.toFixed(1)} שניות)`);
    markDirty();
  } catch (err) {
    info.textContent = 'קובץ הקול לא תקין או שההעלאה נכשלה: ' + (err.message || err);
  }
}

// ---------- תצוגה מקדימה ----------
function clearPreview() {
  $('preview').innerHTML = '<span class="preview-hint">לחצו "הפעל" לצפייה</span>';
}

$('preview-btn').addEventListener('click', async () => {
  let config;
  try { config = JSON.parse($('f-config').value || '{}'); $('config-error').textContent = ''; } catch (err) {
    $('config-error').textContent = 'JSON לא תקין: ' + err.message;
    return;
  }
  unlockAudio();
  const row = { id: current.id, name: $('f-name').value, engine_type: $('f-engine').value, config };
  const btn = $('preview-btn');
  btn.disabled = true;
  $('preview').innerHTML = '';
  try {
    await previewRenderer.play({ ...row, assets: current.assets }); // מנוע השלבים יוצר בתצוגה כפתור דמה
  } catch (err) {
    $('preview').innerHTML = '';
    const p = document.createElement('span');
    p.className = 'preview-hint error';
    p.textContent = err.message;
    $('preview').appendChild(p);
  } finally {
    btn.disabled = false;
    if (!$('preview').children.length) clearPreview();
  }
});

window.addEventListener('beforeunload', (e) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

init();
