-- migration-009: הוספת ההפתעה "בועת מסטיק" (אנימציה בשני שלבים, בנויה ב-Lottie)
-- מריצים ב-Supabase: SQL Editor > New query > מדביקים את כל הקובץ > Run. אפשר להריץ שוב בלי נזק.
-- ביטול: delete from public.animations where name = 'בועת מסטיק';
begin;
insert into public.animations (name, engine_type, rarity_tier, weight, tags, has_sound, assets, config)
select v.name, 'stages'::public.engine_type, 'common', 50, array['OBA'], true, v.assets, v.config
from (values
  ('בועת מסטיק', '{"files": {"gum_blow": "assets/oba/gum_blow.mp3", "gum_pop": "assets/oba/gum_pop.mp3", "gum_lottie": "assets/lottie/gum.json"}}'::jsonb, '{"stages": [{"button": "hide", "sound": "gum_blow", "transition_ms": 0, "duration": "lottie", "advance": "tap_object", "tap_target": "gum", "tap_sound": "gum_pop", "tap_haptic": true, "layers": [{"id": "gum", "lottie": "gum_lottie", "w": 4.5, "z": "front", "enter": "none", "lottie_segment": [0, 36], "lottie_loop_segment": [36, 96], "hit": {"dx": 0.03, "dy": -0.17, "r": 1.16}}]}, {"button": "hide", "transition_ms": 0, "duration": "lottie", "layers": [{"id": "gum", "lottie": "gum_lottie", "w": 4.5, "z": "front", "enter": "none", "lottie_segment": [100, 161]}]}], "wait_timeout_ms": 20000, "seamless": true}'::jsonb)
) as v(name, assets, config)
where not exists (select 1 from public.animations a where a.name = v.name);

update public.animations set status = 'qa'        where status = 'draft' and 'OBA' = any(tags) and name = 'בועת מסטיק';
update public.animations set status = 'published' where status = 'qa'    and 'OBA' = any(tags) and name = 'בועת מסטיק';
commit;
