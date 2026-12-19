-- migration-007: הוספת ההפתעה "התזת סליים Lottie" (התעטשות עם התזת סליים, בנויה ב-Lottie)
-- מריצים ב-Supabase: SQL Editor > New query > מדביקים את כל הקובץ > Run. אפשר להריץ שוב בלי נזק.
-- ביטול: delete from public.animations where name = 'התזת סליים Lottie';
begin;
insert into public.animations (name, engine_type, rarity_tier, weight, tags, has_sound, assets, config)
select v.name, 'stages'::public.engine_type, 'common', 50, array['OBA'], true, v.assets, v.config
from (values
  ('התזת סליים Lottie', '{"files": {"splat": "assets/oba/splat.mp3", "slime_lottie": "assets/lottie/slime.json"}}'::jsonb, '{"stages": [{"button": "hide", "sound": "splat", "transition_ms": 0, "duration": "lottie", "layers": [{"id": "slime", "lottie": "slime_lottie", "w": 4.5, "z": "front", "enter": "none"}]}], "seamless": true}'::jsonb)
) as v(name, assets, config)
where not exists (select 1 from public.animations a where a.name = v.name);

update public.animations set status = 'qa'        where status = 'draft' and 'OBA' = any(tags) and name = 'התזת סליים Lottie';
update public.animations set status = 'published' where status = 'qa'    and 'OBA' = any(tags) and name = 'התזת סליים Lottie';
commit;
