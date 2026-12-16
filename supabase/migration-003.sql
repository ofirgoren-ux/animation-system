-- migration-003: אנימציות בשלבים (engine_type = 'stages') ו-9 ההפתעות מקובץ ה-XD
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
  ('פעמון בדלת', '{"files": {"doorbell": "assets/oba/doorbell.mp3"}}'::jsonb, '{"stages": [{"sound": "doorbell", "duration": "sound"}]}'::jsonb),
  ('צליל מסתורי', '{"files": {"mystery": "assets/oba/mystery.mp3"}}'::jsonb, '{"stages": [{"sound": "mystery", "duration": "sound"}]}'::jsonb),
  ('אזעקה', '{"files": {"button_red": "assets/oba/button_red.svg", "alarm": "assets/oba/alarm.mp3"}}'::jsonb, '{"stages": [{"button": "hide", "sound": "alarm", "transition_ms": 2000, "duration": 3000, "layers": [{"id": "red", "asset": "button_red", "enter": "fade", "dx": -0.02, "dy": -0.003, "w": 1.164, "z": "front"}]}]}'::jsonb),
  ('התזת סליים', '{"files": {"slime": "assets/oba/slime.svg", "splat": "assets/oba/splat.mp3"}}'::jsonb, '{"stages": [{"sound": "splat", "transition_ms": 600, "duration": 1600, "layers": [{"id": "slime", "asset": "slime", "dx": -0.127, "dy": 0.059, "w": 3.582, "z": "back", "enter": "grow"}]}]}'::jsonb),
  ('אתה הכי טוב', '{"files": {"smiley": "assets/oba/smiley.svg", "stars": "assets/oba/stars.svg", "best": "assets/oba/best.mp3"}}'::jsonb, '{"stages": [{"button": "hide", "sound": "best", "transition_ms": 1000, "duration": 4000, "layers": [{"id": "face", "asset": "smiley", "enter": "fade", "dx": -0.02, "dy": -0.003, "w": 1.164, "z": "front"}, {"id": "txt", "text": "YOU ARE THE BEST", "dy": 0.78, "w": 1.6, "size": 0.13, "color": "#9AA0B4", "z": "front"}]}, {"button": "hide", "transition_ms": 300, "duration": 1300, "layers": [{"id": "face", "asset": "smiley", "dx": -0.02, "dy": -0.003, "w": 1.164, "z": "front"}, {"id": "stars", "asset": "stars", "dx": -0.003, "dy": -0.092, "w": 2.689, "z": "back", "enter": "pop"}, {"id": "txt", "text": "YOU ARE THE BEST", "dy": 1.24, "w": 1.6, "size": 0.13, "color": "#9AA0B4", "z": "front"}]}]}'::jsonb),
  ('זבוב', '{"files": {"fly": "assets/oba/fly.gif", "buzz": "assets/oba/buzz.mp3"}}'::jsonb, '{"stages": [{"sound": "buzz", "transition_ms": 0, "duration": 0, "layers": [{"id": "fly", "asset": "fly", "dx": 0.099, "dy": 0, "w": 0.671, "rot": 178, "z": "back", "enter": "none"}]}, {"transition_ms": 300, "duration": 600, "layers": [{"id": "fly", "asset": "fly", "dx": -0.454, "dy": 1.461, "w": 0.671, "rot": 0, "z": "front"}]}, {"transition_ms": 400, "duration": 800, "layers": [{"id": "fly", "asset": "fly", "dx": 0.947, "dy": 0.447, "w": 0.671, "rot": -169, "z": "front"}]}, {"transition_ms": 200, "duration": 200, "sound": "buzz", "sound_loop": true, "advance": "tap_object", "tap_target": "fly", "tap_sound": "buzz", "tap_haptic": true, "layers": [{"id": "fly", "asset": "fly", "dx": -0.868, "dy": -2.198, "w": 0.671, "rot": -41, "z": "front", "loop": "wander"}]}], "wait_timeout_ms": 20000}'::jsonb),
  ('ירח וזאב', '{"files": {"moon": "assets/oba/moon.svg", "wolf": "assets/oba/wolf.svg", "howl": "assets/oba/howl.mp3"}}'::jsonb, '{"stages": [{"button": "hide", "transition_ms": 400, "duration": 400, "layers": [{"id": "moon", "asset": "moon", "dx": 0.006, "dy": 0.009, "w": 1.562, "z": "front", "enter": "fade"}]}, {"button": "hide", "background": "#000000", "transition_ms": 800, "duration": 800, "layers": [{"id": "moon", "asset": "moon", "dx": 0, "dy": 0, "w": 3.262, "z": "front"}]}, {"button": "hide", "background": "#000000", "sound": "howl", "transition_ms": 600, "duration": 1000, "advance": "tap_object", "tap_target": "moon", "tap_haptic": true, "layers": [{"id": "moon", "asset": "moon", "dx": 0, "dy": 0, "w": 3.262, "z": "front"}, {"id": "wolf", "asset": "wolf", "dx": -0.003, "dy": 0.614, "w": 4.768, "z": "front", "enter": "fade"}]}], "wait_timeout_ms": 20000}'::jsonb),
  ('פרה', '{"files": {"cow": "assets/oba/cow.svg", "moo": "assets/oba/moo.mp3"}}'::jsonb, '{"stages": [{"button": "hide", "sound": "moo", "transition_ms": 600, "duration": 3000, "layers": [{"id": "cow", "asset": "cow", "dx": -0.025, "dy": 0.009, "w": 2.427, "z": "front", "enter": "bounce"}]}]}'::jsonb),
  ('מים', '{"files": {"water1": "assets/oba/water1.svg", "water2": "assets/oba/water2.svg", "water": "assets/oba/water.mp3", "drop": "assets/oba/drop.mp3"}}'::jsonb, '{"stages": [{"button": "show", "sound": "water", "transition_ms": 2000, "duration": 2000, "advance": "tap_button", "tap_sound": "drop", "layers": [{"id": "water", "frames": ["water1", "water2"], "frame_ms": 1000, "dx": 0.002, "dy": 0.179, "w": 3.37, "z": "front", "enter": "fade"}]}], "wait_timeout_ms": 20000}'::jsonb)
) as v(name, assets, config)
where not exists (select 1 from public.animations a where a.name = v.name);

update public.animations set status = 'qa'        where status = 'draft' and 'OBA' = any(tags) and name in ('פעמון בדלת', 'צליל מסתורי', 'אזעקה', 'התזת סליים', 'אתה הכי טוב', 'זבוב', 'ירח וזאב', 'פרה', 'מים');
update public.animations set status = 'published' where status = 'qa'    and 'OBA' = any(tags) and name in ('פעמון בדלת', 'צליל מסתורי', 'אזעקה', 'התזת סליים', 'אתה הכי טוב', 'זבוב', 'ירח וזאב', 'פרה', 'מים');
commit;
