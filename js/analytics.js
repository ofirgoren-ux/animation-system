// דאשבורד אנליטיקה בממשק הניהול. כל החישובים בשרת (admin_analytics).
const $ = (id) => document.getElementById(id);
const TIER_LABELS = { common: 'נפוצה', rare: 'נדירה', epic: 'אפית', legendary: 'אגדית' };
const GENDER_LABELS = { female: 'אישה', male: 'גבר', other: 'אחר', undisclosed: 'לא ענו' };
const fmt = (n) => Number(n || 0).toLocaleString('he-IL');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let sb;
let ageLabels = {};

export async function initAnalytics(client) {
  sb = client;
  const { data: groups } = await sb.from('age_groups').select('code,label').order('sort');
  ageLabels = Object.fromEntries((groups || []).map((g) => [g.code, g.label]));
  $('an-age').innerHTML = '<option value="">הכול</option>' +
    (groups || []).map((g) => `<option value="${esc(g.code)}">${esc(g.label)}</option>`).join('');

  $('analytics-btn').addEventListener('click', () => {
    $('main-view').hidden = true;
    $('analytics-view').hidden = false;
    load();
  });
  $('analytics-back').addEventListener('click', () => {
    $('analytics-view').hidden = true;
    $('main-view').hidden = false;
  });
  $('an-refresh').addEventListener('click', load);
  for (const id of ['an-days', 'an-age', 'an-gender']) $(id).addEventListener('change', load);
}

async function load() {
  const msg = $('an-msg');
  msg.textContent = 'טוען…';
  const { data, error } = await sb.rpc('admin_analytics', {
    p_days: Number($('an-days').value),
    p_age_group: $('an-age').value || null,
    p_gender: $('an-gender').value || null,
    p_country: $('an-country').value.trim().toUpperCase() || null,
  });
  if (error) { msg.textContent = 'טעינת הנתונים נכשלה: ' + error.message; $('an-body').innerHTML = ''; return; }
  if (data.suppressed) {
    msg.textContent = `בסינון הזה יש פחות מ-${data.min_users} משתמשים, ולכן הנתונים לא מוצגים (שמירה על פרטיות).`;
    $('an-body').innerHTML = '';
    return;
  }
  msg.textContent = `קבוצות עם פחות מ-${data.min_users} משתמשים מוסתרות בפילוח. השעות לפי השעון המקומי של כל משתמש.`;
  render(data);
}

// עמודות אנכיות לסדרה אחת. כל עמודה עם תיאור בריחוף ובקורא מסך.
function columns(points, { labelEvery = 1 } = {}) {
  const max = Math.max(1, ...points.map((p) => p.value));
  const bars = points.map((p, i) => {
    const h = Math.round((100 * p.value) / max);
    return `<div class="col" tabindex="0" data-tip="${esc(p.tip)}" aria-label="${esc(p.tip)}">
      <span class="col-bar" style="height:${p.value ? Math.max(h, 2) : 0}%"></span>
      <span class="col-x">${i % labelEvery === 0 ? esc(p.label) : ''}</span>
    </div>`;
  }).join('');
  return `<div class="cols" role="img" aria-label="תרשים עמודות">
    <div class="cols-y"><span>${fmt(max)}</span><span>0</span></div>
    <div class="cols-plot">${bars}</div></div>`;
}

function table(headers, rows) {
  return `<table class="an-table"><thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

function render(d) {
  const t = d.totals;

  // ימים: משלימים ימים בלי הפעלות, כדי שהציר יהיה רציף
  const days = Number($('an-days').value);
  const byDay = new Map(d.by_day.map((x) => [x.day, x.plays]));
  const dayPoints = [];
  for (let i = days - 1; i >= 0; i--) {
    const dt = new Date(Date.now() - i * 86400000);
    const key = dt.toISOString().slice(0, 10);
    const label = `${dt.getDate()}/${dt.getMonth() + 1}`;
    const v = byDay.get(key) || 0;
    dayPoints.push({ label, value: v, tip: `${label}: ${fmt(v)} לחיצות` });
  }
  const hourPoints = d.by_hour.map((h) => ({
    label: String(h.hour), value: h.plays, tip: `${String(h.hour).padStart(2, '0')}:00 עד ${String(h.hour).padStart(2, '0')}:59: ${fmt(h.plays)} לחיצות`,
  }));

  const maxAnim = Math.max(1, ...d.by_animation.map((a) => a.plays));
  const animRows = d.by_animation.map((a) => [
    `${esc(a.name)}${a.has_sound ? ' 🔊' : ''}`,
    `<span class="tier-${a.rarity_tier}">${TIER_LABELS[a.rarity_tier] || ''}</span>`,
    `<div class="hbar" title="${fmt(a.plays)} לחיצות"><span style="width:${Math.round((100 * a.plays) / maxAnim)}%"></span></div>`,
    fmt(a.plays), fmt(a.replays), fmt(a.users),
  ]);

  const seg = (list, labels) => list.length
    ? table(['קבוצה', 'משתמשים', 'לחיצות'], list.map((s) => [esc(labels?.[s.key] || s.key), fmt(s.users), fmt(s.plays)]))
    : '<p class="hint">אין עדיין קבוצה עם מספיק משתמשים.</p>';

  $('an-body').innerHTML = `
    <div class="an-kpis">
      <div class="an-kpi"><b>${fmt(t.plays)}</b><span>לחיצות</span></div>
      <div class="an-kpi"><b>${fmt(t.active_users)}</b><span>משתמשים פעילים</span></div>
      <div class="an-kpi"><b>${fmt(t.plays && t.active_users ? (t.plays / t.active_users).toFixed(1) : 0)}</b><span>לחיצות למשתמש</span></div>
      <div class="an-kpi"><b>${fmt(t.replays)}</b><span>הפעלות חוזרות מהאוסף</span></div>
      <div class="an-kpi"><b>${fmt(t.registered)}</b><span>רשומים (סה"כ)</span></div>
    </div>
    <div class="an-grid">
      <section class="card"><h2>לחיצות לפי יום</h2>${columns(dayPoints, { labelEvery: days > 30 ? 10 : days > 7 ? 5 : 1 })}
        <details><summary>הצגה כטבלה</summary>${table(['יום', 'לחיצות'], dayPoints.map((p) => [p.label, fmt(p.value)]))}</details></section>
      <section class="card"><h2>לחיצות לפי שעה ביום</h2>${columns(hourPoints, { labelEvery: 3 })}
        <details><summary>הצגה כטבלה</summary>${table(['שעה', 'לחיצות'], hourPoints.map((p) => [p.label + ':00', fmt(p.value)]))}</details></section>
    </div>
    <section class="card"><h2>ביצועי אנימציות</h2>
      ${d.by_animation.length ? table(['אנימציה', 'נדירות', '', 'לחיצות', 'מהאוסף', 'משתמשים'], animRows) : '<p class="hint">אין עדיין לחיצות בתקופה הזו.</p>'}
    </section>
    <div class="an-grid three">
      <section class="card"><h2>לפי קבוצת גיל</h2>${seg(d.segments.age_group, ageLabels)}</section>
      <section class="card"><h2>לפי מגדר</h2>${seg(d.segments.gender, GENDER_LABELS)}</section>
      <section class="card"><h2>לפי מדינה</h2>${seg(d.segments.country)}</section>
    </div>`;
}
