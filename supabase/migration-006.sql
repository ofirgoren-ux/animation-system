-- migration-006: הוספת ההפתעה "מים Lottie" (מים שמתמלאים בתוך הכפתור, בנויים ב-Lottie)
-- מריצים ב-Supabase: SQL Editor > New query > מדביקים את כל הקובץ > Run. אפשר להריץ שוב בלי נזק.
-- ביטול: delete from public.animations where name = 'מים Lottie';
begin;
insert into public.animations (name, engine_type, rarity_tier, weight, tags, has_sound, assets, config)
select v.name, 'stages'::public.engine_type, 'common', 50, array['OBA'], true, v.assets, v.config
from (values
  ('מים Lottie', '{"files": {"water": "assets/oba/water.mp3", "drop": "assets/oba/drop.mp3", "water_lottie": "assets/lottie/water.json"}}'::jsonb, '{"stages": [{"button": "hide", "sound": "water", "transition_ms": 0, "duration": "lottie", "advance": "tap_button", "tap_sound": "drop", "tap_haptic": true, "layers": [{"id": "water", "lottie": "water_lottie", "w": 3, "z": "front", "enter": "none", "lottie_segment": [0, 60], "lottie_loop_segment": [60, 120]}]}, {"button": "hide", "transition_ms": 0, "duration": "lottie", "layers": [{"id": "water", "lottie": "water_lottie", "w": 3, "z": "front", "enter": "none", "lottie_outro": {"loop": [60, 120], "every": 10, "first": 120, "stride": 16, "len": 15}}]}], "wait_timeout_ms": 20000, "seamless": true}'::jsonb)
) as v(name, assets, config)
where not exists (select 1 from public.animations a where a.name = v.name);

update public.animations set status = 'qa'        where status = 'draft' and 'OBA' = any(tags) and name = 'מים Lottie';
update public.animations set status = 'published' where status = 'qa'    and 'OBA' = any(tags) and name = 'מים Lottie';
commit;
