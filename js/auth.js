// הרשמה וכניסה: טלפון (קוד SMS), אימייל (קוד או קישור), או חשבון Google.
// אחרי הכניסה הראשונה: טופס פרופיל קצר עם נתוני הפילוח.
const $ = (id) => document.getElementById(id);

const GENDERS = [
  ['female', 'אישה'], ['male', 'גבר'], ['other', 'אחר'], ['undisclosed', 'מעדיף/ה לא לענות'],
];
const RELIGIONS = [
  ['jewish', 'יהדות'], ['muslim', 'אסלאם'], ['christian', 'נצרות'], ['druze', 'דרוזית'],
  ['other', 'אחרת'], ['none', 'ללא'], ['undisclosed', 'מעדיף/ה לא לענות'],
];

export function deviceLocale() {
  const lang = (navigator.languages?.[0] || navigator.language || 'he-IL');
  const [language, region] = lang.split('-');
  let tz = 'UTC';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { /* ברירת מחדל */ }
  const country = (region || (tz === 'Asia/Jerusalem' ? 'IL' : '')).toUpperCase().slice(0, 2);
  return { language: language.toLowerCase().slice(0, 10), country, timezone: tz };
}

// 050-1234567 -> +972501234567
export function normalizePhone(raw) {
  const digits = raw.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return digits;
  if (digits.startsWith('0') && digits.length === 10) return '+972' + digits.slice(1);
  return digits.startsWith('972') ? '+' + digits : digits;
}

function show(viewId) {
  for (const v of document.querySelectorAll('.view')) v.hidden = v.id !== viewId;
}

// ---------- כניסה ----------
export function signIn(sb) {
  return new Promise((resolve) => {
    show('auth-view');
    const err = $('auth-error');
    let pending = null; // { type: 'sms' | 'email', value }

    const step = (name) => {
      $('auth-choose').hidden = name !== 'choose';
      $('auth-code').hidden = name !== 'code';
      err.textContent = '';
    };
    step('choose');

    $('auth-google').onclick = async () => {
      const { error } = await sb.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: location.origin + location.pathname },
      });
      if (error) err.textContent = 'הכניסה עם Google נכשלה: ' + error.message;
    };

    $('auth-phone-form').onsubmit = async (e) => {
      e.preventDefault();
      const phone = normalizePhone($('auth-phone').value);
      if (!/^\+\d{9,15}$/.test(phone)) { err.textContent = 'מספר הטלפון לא תקין'; return; }
      const { error } = await sb.auth.signInWithOtp({ phone });
      if (error) { err.textContent = 'שליחת הקוד נכשלה: ' + error.message; return; }
      pending = { type: 'sms', value: phone };
      $('auth-code-msg').textContent = `שלחנו קוד ב-SMS למספר ${phone}`;
      step('code');
    };

    $('auth-email-form').onsubmit = async (e) => {
      e.preventDefault();
      const email = $('auth-email').value.trim();
      const { error } = await sb.auth.signInWithOtp({
        email, options: { emailRedirectTo: location.origin + location.pathname },
      });
      if (error) { err.textContent = 'שליחת המייל נכשלה: ' + error.message; return; }
      pending = { type: 'email', value: email };
      $('auth-code-msg').textContent = `שלחנו מייל אל ${email}. הזינו את הקוד, או לחצו על הקישור שבמייל.`;
      step('code');
    };

    $('auth-code').onsubmit = async (e) => {
      e.preventDefault();
      const token = $('auth-code-input').value.trim();
      const args = pending.type === 'sms'
        ? { phone: pending.value, token, type: 'sms' }
        : { email: pending.value, token, type: 'email' };
      const { data, error } = await sb.auth.verifyOtp(args);
      if (error) { err.textContent = 'הקוד לא נכון או שפג תוקפו'; return; }
      resolve(data.user);
    };

    $('auth-back').onclick = () => step('choose');

    // כניסה דרך קישור במייל או חזרה מ-Google מתבצעת בטאב אחר או אחרי מעבר דף
    const { data: sub } = sb.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session?.user) { sub.subscription.unsubscribe(); resolve(session.user); }
    });
  });
}

// ---------- פרופיל ----------
export async function loadProfile(sb, userId) {
  const { data } = await sb.from('profiles').select('*').eq('user_id', userId).maybeSingle();
  return data;
}

export function editProfile(sb, userId, existing, { canCancel = false } = {}) {
  return new Promise(async (resolve) => {
    show('profile-view');
    const loc = deviceLocale();
    const p = { ...loc, ...(existing || {}) };
    $('profile-title').textContent = existing?.age_group ? 'הפרופיל שלי' : 'עוד רגע מתחילים';
    $('profile-cancel').hidden = !canCancel;

    const { data: groups } = await sb.from('age_groups').select('code,label').order('sort');
    $('pf-age').innerHTML = '<option value="">בחרו קבוצת גיל</option>' +
      (groups || []).map((g) => `<option value="${g.code}">${g.label}</option>`).join('');
    $('pf-age').value = p.age_group || '';

    $('pf-gender').innerHTML = GENDERS.map(([v, l]) =>
      `<label class="chip"><input type="radio" name="gender" value="${v}"><span>${l}</span></label>`).join('');
    const g = document.querySelector(`input[name=gender][value="${p.gender || ''}"]`);
    if (g) g.checked = true;

    $('pf-religion').innerHTML = '<option value="">לא נבחר</option>' +
      RELIGIONS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('');
    $('pf-religion').value = p.religion || '';

    $('pf-country').value = p.country || '';
    $('pf-language').value = p.language || '';
    $('profile-error').textContent = '';

    $('profile-form').onsubmit = async (e) => {
      e.preventDefault();
      const age = $('pf-age').value;
      if (!age) { $('profile-error').textContent = 'צריך לבחור קבוצת גיל'; return; }
      const row = {
        user_id: userId,
        age_group: age,
        gender: document.querySelector('input[name=gender]:checked')?.value || 'undisclosed',
        religion: $('pf-religion').value || 'undisclosed',
        country: $('pf-country').value.trim().toUpperCase().slice(0, 2) || null,
        language: $('pf-language').value.trim().toLowerCase().slice(0, 10) || null,
        timezone: loc.timezone,
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await sb.from('profiles').upsert(row).select().single();
      if (error) { $('profile-error').textContent = 'השמירה נכשלה: ' + error.message; return; }
      resolve(data);
    };
    $('profile-cancel').onclick = () => resolve(existing);
  });
}
