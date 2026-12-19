# מגדיר את 9 ההפתעות מקובץ ה-XD (OBA - One Button App) כאנימציות בשלבים,
# ומייצר מהן את js/oba-data.js (למצב הדגמה) ואת supabase/migration-003.sql.
# הרצה: python3 tools/oba_animations.py
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = 'assets/oba/'
def files(*keys, lottie=()):
    ext = {'fly': 'gif'}
    out = {}
    for k in keys:
        if k in ('doorbell','mystery','alarm','splat','best','buzz','howl','moo','water','drop'): out[k] = A + k + '.mp3'
        else: out[k] = A + k + '.' + ext.get(k, 'svg')
    for k in lottie: out[k] = 'assets/lottie/' + k + '.json'
    return out

SKIN = dict(dx=-0.02, dy=-0.003, w=1.164 * 1.4, z='front')  # תמונה שמחליפה את הכפתור

OBA = [
  dict(name='פעמון בדלת', files=files('doorbell'), stages=[
    dict(sound='doorbell', duration='sound')]),
  dict(name='צליל מסתורי', files=files('mystery'), stages=[
    dict(sound='mystery', duration='sound')]),
  dict(name='אזעקה', files=files('button_red', 'alarm'), stages=[
    dict(button='hide', sound='alarm', transition_ms=2000, duration=3000,
         layers=[dict(id='red', asset='button_red', enter='fade', **SKIN)])]),
  dict(name='התזת סליים', files=files('slime', 'splat'), stages=[
    dict(sound='splat', transition_ms=600, duration=1600,
         layers=[dict(id='slime', asset='slime', dx=-0.127, dy=0.059, w=3.582, z='back', enter='grow')])]),
  dict(name='אתה הכי טוב', files=files('smiley', 'stars', 'best'), stages=[
    dict(button='hide', sound='best', transition_ms=1000, duration=4000,
         layers=[dict(id='face', asset='smiley', enter='fade', **SKIN),
                 dict(id='txt', text='YOU ARE THE BEST', dy=0.78, w=1.6, size=0.13, color='#9AA0B4', z='front')]),
    dict(button='hide', transition_ms=300, duration=1300,
         layers=[dict(id='face', asset='smiley', **SKIN),
                 dict(id='stars', asset='stars', dx=-0.003, dy=-0.092, w=2.689, z='back', enter='pop'),
                 dict(id='txt', text='YOU ARE THE BEST', dy=1.24, w=1.6, size=0.13, color='#9AA0B4', z='front')])]),
  dict(name='זבוב', files=files('fly', 'buzz'), wait_timeout_ms=20000, stages=[
    dict(sound='buzz', transition_ms=0, duration=0,
         layers=[dict(id='fly', asset='fly', dx=0.099, dy=0, w=0.671, rot=178, z='back', enter='none')]),
    dict(transition_ms=300, duration=600, layers=[dict(id='fly', asset='fly', dx=-0.454, dy=1.461, w=0.671, rot=0, z='front')]),
    dict(transition_ms=400, duration=800, layers=[dict(id='fly', asset='fly', dx=0.947, dy=0.447, w=0.671, rot=-169, z='front')]),
    # הזבוב נוחת בפינה ומחכה שילחצו עליו
    dict(transition_ms=200, duration=200, advance='tap_object', tap_target='fly', tap_sound='buzz', tap_haptic=True,
         layers=[dict(id='fly', asset='fly', dx=-0.868, dy=-2.198, w=0.671, rot=-41, z='front')]),
    # אחרי הלחיצה הזבוב עף מהמסך
    dict(transition_ms=700, duration=700, easing='ease-in',
         layers=[dict(id='fly', asset='fly', dx=1.6, dy=2.9, w=0.671, rot=150, z='front')])]),
  dict(name='ירח וזאב', files=files('moon', 'wolf', 'howl'), wait_timeout_ms=20000, stages=[
    dict(button='hide', transition_ms=400, duration=400,
         layers=[dict(id='moon', asset='moon', dx=0.006, dy=0.009, w=1.562, z='front', enter='fade')]),
    dict(button='hide', background='#000000', transition_ms=800, duration=800,
         layers=[dict(id='moon', asset='moon', dx=0, dy=0, w=3.262, z='front')]),
    dict(button='hide', background='#000000', sound='howl', transition_ms=600, duration=1000,
         advance='tap_object', tap_target='moon', tap_haptic=True,
         layers=[dict(id='moon', asset='moon', dx=0, dy=0, w=3.262, z='front'),
                 dict(id='wolf', asset='wolf', dx=-0.003, dy=0.614, w=4.768, z='front', enter='fade')]),
    # אחרי הלחיצה: קודם הזאב נעלם, ואז הרקע חוזר והירח מתכווץ חזרה לגודל הכפתור
    dict(button='hide', background='#000000', transition_ms=300, duration=300,
         layers=[dict(id='moon', asset='moon', dx=0, dy=0, w=3.262, z='front')]),
    dict(button='hide', transition_ms=600, duration=600,
         layers=[dict(id='moon', asset='moon', dx=0.006, dy=0.009, w=1.562, z='front')])]),
  dict(name='פרה', files=files('cow', 'moo'), stages=[
    dict(button='hide', sound='moo', transition_ms=600, duration=3000,
         layers=[dict(id='cow', asset='cow', dx=-0.025, dy=0.009, w=2.427, z='front', enter='bounce')])]),
  dict(name='מים', files=files('water1', 'water2', 'water', 'drop'), wait_timeout_ms=20000, stages=[
    dict(button='show', sound='water', transition_ms=2000, duration=2000, advance='tap_button', tap_sound='drop',
         layers=[dict(id='water', frames=['water1', 'water2'], frame_ms=1000, dx=0.002, dy=0.179, w=3.37, z='front', clip='button', enter='rise')])]),
  # אותה אזעקה, הפעם כקובץ Lottie שבנוי על תבנית הכפתור: מתחילה ונגמרת בדיוק בכפתור, בלי עמעום
  dict(name='אזעקה Lottie', files=files('alarm') | {'alarm_lottie': 'assets/lottie/alarm.json'}, seamless=True, stages=[
    dict(button='hide', sound='alarm', transition_ms=0, duration='lottie',
         layers=[dict(id='alarm', lottie='alarm_lottie', w=3, z='front', enter='none')])]),
  # המים כקובץ Lottie על תבנית הכפתור (tools/lottie_water.py): לחיצה על הכפתור מפעילה, המים עולים,
  # הגלים נעים עד שלוחצים על המים, ואז המים מתנקזים והכפתור חוזר בדיוק כמו שהיה
  dict(name='מים Lottie', files=files('water', 'drop') | {'water_lottie': 'assets/lottie/water.json'}, seamless=True,
       wait_timeout_ms=20000, stages=[
    dict(button='hide', sound='water', transition_ms=0, duration='lottie', advance='tap_button', tap_sound='drop', tap_haptic=True,
         layers=[dict(id='water', lottie='water_lottie', w=3, z='front', enter='none',
                      lottie_segment=[0, 60], lottie_loop_segment=[60, 120])]),
    dict(button='hide', transition_ms=0, duration='lottie',
         layers=[dict(id='water', lottie='water_lottie', w=3, z='front', enter='none',
                      lottie_outro=dict(loop=[60, 120], every=10, first=120, stride=16, len=15))])]),
  # התזת הסליים כקובץ Lottie (tools/lottie_slime.py): התעטשות שמתחילה ונגמרת בכפתור, בצורה המקורית מה-XD
  dict(name='התזת סליים Lottie', files=files('splat') | {'slime_lottie': 'assets/lottie/slime.json'}, seamless=True, stages=[
    dict(button='hide', sound='splat', transition_ms=0, duration='lottie',
         layers=[dict(id='slime', lottie='slime_lottie', w=4.5, z='front', enter='none')])]),
  # בועת מסטיק (tools/lottie_gum.py): לחיצה מנפחת בועה מהכפתור, לחיצה על הבועה מפוצצת אותה,
  # החתיכות נוחתות על המסך ונמשכות חזרה לכפתור
  dict(name='בועת מסטיק', files={'gum_blow': 'assets/oba/gum_blow.mp3', 'gum_pop': 'assets/oba/gum_pop.mp3', 'gum_lottie': 'assets/lottie/gum.json'},
       seamless=True, wait_timeout_ms=20000, stages=[
    dict(button='hide', sound='gum_blow', transition_ms=0, duration='lottie', advance='tap_object', tap_target='gum', tap_sound='gum_pop', tap_haptic=True,
         layers=[dict(id='gum', lottie='gum_lottie', w=4.5, z='front', enter='none', lottie_segment=[0, 36], lottie_loop_segment=[36, 96],
                      hit=dict(dx=0.03, dy=-0.17, r=1.16))]),   # רק הבועה מפוצצת
    dict(button='hide', transition_ms=0, duration='lottie',
         layers=[dict(id='gum', lottie='gum_lottie', w=4.5, z='front', enter='none', lottie_segment=[100, 161])])]),
]

def row(i, a):
    cfg = {'stages': a['stages']}
    if 'wait_timeout_ms' in a: cfg['wait_timeout_ms'] = a['wait_timeout_ms']
    if a.get('seamless'): cfg['seamless'] = True
    return {'id': f'oba{i+1}', 'name': a['name'], 'rarity_tier': 'common', 'weight': 50, 'engine_type': 'stages',
            'tags': ['OBA'], 'has_sound': True, 'assets': {'files': a['files']}, 'config': cfg}

# הפתעות ישנות שהוחלפו בגרסה חדשה (migration-008 מעביר אותן לארכיון). לא מופיעות במצב הדגמה
REPLACED = {'התזת סליים'}
RENAMED = {'התזת סליים Lottie': 'התזת סליים'}
rows = [row(i, a) for i, a in enumerate(OBA)]

def write_once(rel, text):
    # קבצי migration שכבר הורצו לא נכתבים מחדש, כדי ששינוי כאן לא ישנה אותם בדיעבד
    path = os.path.join(ROOT, rel)
    if not os.path.exists(path): open(path, 'w').write(text)

# הגרסה החדשה מקבלת את השם של הישנה (כמו ב-migration-008)
demo_rows = [dict(r, name=RENAMED.get(r['name'], r['name'])) for r in rows if r['name'] not in REPLACED]
open(os.path.join(ROOT, 'js/oba-data.js'), 'w').write(
    '// נוצר אוטומטית מ-tools/oba_animations.py. לא לערוך ידנית.\n'
    '// 9 ההפתעות מקובץ ה-XD, כאנימציות בשלבים.\n'
    'export const OBA_LIST = ' + json.dumps(demo_rows, ensure_ascii=False, indent=1) + ';\n')

# ההפתעות שנוספו אחרי migration-005 נכנסות רק לקבצי ה-SQL החדשים, כדי שהקבצים הקודמים לא ישתנו
NEWER = {'מים Lottie', 'התזת סליים Lottie', 'בועת מסטיק'}
rows_all = rows
rows = [r for r in rows_all if r['name'] not in NEWER]

def q(s): return "'" + s.replace("'", "''") + "'"
vals = ',\n'.join(f"  ({q(r['name'])}, {q(json.dumps(r['assets'], ensure_ascii=False))}::jsonb, {q(json.dumps(r['config'], ensure_ascii=False))}::jsonb)" for r in rows)
names = ', '.join(q(r['name']) for r in rows)
sql = f"""-- migration-003: אנימציות בשלבים (engine_type = 'stages') ו-9 ההפתעות מקובץ ה-XD
-- מריצים ב-Supabase: SQL Editor > New query > מדביקים את כל הקובץ > Run.
-- אפשר להריץ שוב בלי נזק.
--
-- ביטול (אם רוצים לחזור אחורה): מריצים את השורה הבאה. סוג המנוע 'stages' עצמו נשאר
-- במסד הנתונים, אבל בלי אנימציות הוא לא משפיע על כלום.
--   delete from public.animations where engine_type::text = 'stages' and 'OBA' = any(tags);

alter type public.engine_type add value if not exists 'stages';
commit;  -- ערך חדש ב-enum חייב להישמר לפני שמשתמשים בו

begin;
insert into public.animations (name, engine_type, rarity_tier, weight, tags, has_sound, assets, config)
select v.name, 'stages'::public.engine_type, 'common', 50, array['OBA'], true, v.assets, v.config
from (values
{vals}
) as v(name, assets, config)
where not exists (select 1 from public.animations a where a.name = v.name);

update public.animations set status = 'qa'        where status = 'draft' and 'OBA' = any(tags) and name in ({names});
update public.animations set status = 'published' where status = 'qa'    and 'OBA' = any(tags) and name in ({names});
commit;
"""
write_once('supabase/migration-003.sql', sql)
print('ok', len(rows))

# migration-004: מעדכן במסד הנתונים את ההגדרות של 9 ההפתעות לגרסה הנוכחית שבקובץ הזה.
# (migration-003 רק מוסיף אותן, ולא משנה הפתעות שכבר קיימות)
upd = '\n'.join(
    f"update public.animations set config = {q(json.dumps(r['config'], ensure_ascii=False))}::jsonb,\n"
    f"  assets = {q(json.dumps(r['assets'], ensure_ascii=False))}::jsonb\n"
    f"  where name = {q(r['name'])} and 'OBA' = any(tags);"
    for r in rows)
write_once('supabase/migration-004.sql', f"""-- migration-004: עדכון ההגדרות של 9 ההפתעות מ-OBA לגרסה האחרונה
-- (זבוב שנוחת ומחכה ועף אחרי הלחיצה, מים שמתמלאים בתוך הכפתור, ירח שחוזר לכפתור, וגודל הכפתור האדום והסמיילי)
-- מריצים ב-Supabase: SQL Editor > New query > מדביקים את כל הקובץ > Run. אפשר להריץ שוב בלי נזק.
-- הקובץ משנה רק את 9 ההפתעות עם התגית OBA, ולא נוגע בשום דבר אחר.
begin;
{upd}
commit;
""")

# migration-005: מוסיף הפתעות חדשות שעוד אין במסד הנתונים (כרגע: האזעקה ב-Lottie), ומפרסם אותן.
write_once('supabase/migration-005.sql', f"""-- migration-005: הוספת הפתעות חדשות מ-OBA שעוד לא נמצאות במסד הנתונים (כרגע: "אזעקה Lottie")
-- מריצים ב-Supabase: SQL Editor > New query > מדביקים את כל הקובץ > Run. אפשר להריץ שוב בלי נזק:
-- הפתעה שכבר קיימת לא נוספת שוב, ולא משתנה.
-- ביטול: delete from public.animations where name = 'אזעקה Lottie';
begin;
insert into public.animations (name, engine_type, rarity_tier, weight, tags, has_sound, assets, config)
select v.name, 'stages'::public.engine_type, 'common', 50, array['OBA'], true, v.assets, v.config
from (values
{vals}
) as v(name, assets, config)
where not exists (select 1 from public.animations a where a.name = v.name);

update public.animations set status = 'qa'        where status = 'draft' and 'OBA' = any(tags) and name in ({names});
update public.animations set status = 'published' where status = 'qa'    and 'OBA' = any(tags) and name in ({names});
commit;
""")

# migration-006: מוסיף את "מים Lottie" (אותו מבנה כמו migration-005: מוסיף רק מה שעוד לא קיים)
new6 = [r for r in rows_all if r['name'] == 'מים Lottie']
vals6 = ',\n'.join(f"  ({q(r['name'])}, {q(json.dumps(r['assets'], ensure_ascii=False))}::jsonb, {q(json.dumps(r['config'], ensure_ascii=False))}::jsonb)" for r in new6)
write_once('supabase/migration-006.sql', f"""-- migration-006: הוספת ההפתעה "מים Lottie" (מים שמתמלאים בתוך הכפתור, בנויים ב-Lottie)
-- מריצים ב-Supabase: SQL Editor > New query > מדביקים את כל הקובץ > Run. אפשר להריץ שוב בלי נזק.
-- ביטול: delete from public.animations where name = 'מים Lottie';
begin;
insert into public.animations (name, engine_type, rarity_tier, weight, tags, has_sound, assets, config)
select v.name, 'stages'::public.engine_type, 'common', 50, array['OBA'], true, v.assets, v.config
from (values
{vals6}
) as v(name, assets, config)
where not exists (select 1 from public.animations a where a.name = v.name);

update public.animations set status = 'qa'        where status = 'draft' and 'OBA' = any(tags) and name = 'מים Lottie';
update public.animations set status = 'published' where status = 'qa'    and 'OBA' = any(tags) and name = 'מים Lottie';
commit;
""")

# migration-007: מוסיף את "התזת סליים Lottie"
new7 = [r for r in rows_all if r['name'] == 'התזת סליים Lottie']
vals7 = ',\n'.join(f"  ({q(r['name'])}, {q(json.dumps(r['assets'], ensure_ascii=False))}::jsonb, {q(json.dumps(r['config'], ensure_ascii=False))}::jsonb)" for r in new7)
write_once('supabase/migration-007.sql', f"""-- migration-007: הוספת ההפתעה "התזת סליים Lottie" (התעטשות עם התזת סליים, בנויה ב-Lottie)
-- מריצים ב-Supabase: SQL Editor > New query > מדביקים את כל הקובץ > Run. אפשר להריץ שוב בלי נזק.
-- ביטול: delete from public.animations where name = 'התזת סליים Lottie';
begin;
insert into public.animations (name, engine_type, rarity_tier, weight, tags, has_sound, assets, config)
select v.name, 'stages'::public.engine_type, 'common', 50, array['OBA'], true, v.assets, v.config
from (values
{vals7}
) as v(name, assets, config)
where not exists (select 1 from public.animations a where a.name = v.name);

update public.animations set status = 'qa'        where status = 'draft' and 'OBA' = any(tags) and name = 'התזת סליים Lottie';
update public.animations set status = 'published' where status = 'qa'    and 'OBA' = any(tags) and name = 'התזת סליים Lottie';
commit;
""")

# migration-009: מוסיף את "בועת מסטיק"
new9 = [r for r in rows_all if r['name'] == 'בועת מסטיק']
vals9 = ',\n'.join(f"  ({q(r['name'])}, {q(json.dumps(r['assets'], ensure_ascii=False))}::jsonb, {q(json.dumps(r['config'], ensure_ascii=False))}::jsonb)" for r in new9)
write_once('supabase/migration-009.sql', f"""-- migration-009: הוספת ההפתעה "בועת מסטיק" (אנימציה בשני שלבים, בנויה ב-Lottie)
-- מריצים ב-Supabase: SQL Editor > New query > מדביקים את כל הקובץ > Run. אפשר להריץ שוב בלי נזק.
-- ביטול: delete from public.animations where name = 'בועת מסטיק';
begin;
insert into public.animations (name, engine_type, rarity_tier, weight, tags, has_sound, assets, config)
select v.name, 'stages'::public.engine_type, 'common', 50, array['OBA'], true, v.assets, v.config
from (values
{vals9}
) as v(name, assets, config)
where not exists (select 1 from public.animations a where a.name = v.name);

update public.animations set status = 'qa'        where status = 'draft' and 'OBA' = any(tags) and name = 'בועת מסטיק';
update public.animations set status = 'published' where status = 'qa'    and 'OBA' = any(tags) and name = 'בועת מסטיק';
commit;
""")
