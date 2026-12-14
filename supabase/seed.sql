-- נתוני פתיחה: 6 אנימציות שעובדות בלי קבצים (confetti ו-emoji).
-- להרצה אחרי schema.sql. אפשר להריץ שוב — לא ייווצרו כפילויות לפי שם.

insert into public.animations (name, engine_type, rarity_tier, weight, tags, config)
select v.name, v.engine::public.engine_type, v.rarity::public.rarity_tier, v.weight, v.tags, v.config::jsonb
from (values
  ('פרץ קונפטי קלאסי', 'confetti', 'common', 80, array['חגיגה'],
   '{"bursts":[{"particleCount":120,"spread":70,"origin":{"y":0.65}}]}'),
  ('תותחי צד', 'confetti', 'common', 60, array['חגיגה'],
   '{"bursts":[{"particleCount":70,"angle":60,"spread":55,"origin":{"x":0,"y":0.7}},{"particleCount":70,"angle":120,"spread":55,"origin":{"x":1,"y":0.7}}]}'),
  ('גשם לבבות', 'emoji', 'rare', 30, array['אהבה'],
   '{"emojis":["❤️","💜","💙"],"count":36,"duration":2600}'),
  ('זיקוקים', 'confetti', 'rare', 25, array['חגיגה','לילה'],
   '{"bursts":[{"particleCount":90,"spread":360,"startVelocity":32,"ticks":70,"origin":{"x":0.25,"y":0.35}},{"delay":350,"particleCount":90,"spread":360,"startVelocity":32,"ticks":70,"origin":{"x":0.75,"y":0.3}},{"delay":700,"particleCount":120,"spread":360,"startVelocity":38,"ticks":80,"origin":{"x":0.5,"y":0.25}}]}'),
  ('גשם כוכבים', 'emoji', 'epic', 12, array['קסם'],
   '{"emojis":["⭐","✨","🌟"],"count":48,"duration":3000}'),
  ('מטר זהב', 'confetti', 'legendary', 4, array['זהב','נדיר'],
   '{"bursts":[{"particleCount":200,"spread":120,"startVelocity":45,"colors":["#FFD166","#FFB703","#FFF3B0"],"scalar":1.2,"origin":{"y":0.6}},{"delay":500,"particleCount":150,"spread":160,"colors":["#FFD166","#FFFFFF"],"shapes":["star"],"scalar":1.4,"origin":{"y":0.5}}]}')
) as v(name, engine, rarity, weight, tags, config)
where not exists (select 1 from public.animations a where a.name = v.name);

-- מעבירים את נתוני הפתיחה דרך מחזור החיים: draft -> qa -> published
update public.animations set status = 'qa'        where status = 'draft' and name in
  ('פרץ קונפטי קלאסי','תותחי צד','גשם לבבות','זיקוקים','גשם כוכבים','מטר זהב');
update public.animations set status = 'published' where status = 'qa'    and name in
  ('פרץ קונפטי קלאסי','תותחי צד','גשם לבבות','זיקוקים','גשם כוכבים','מטר זהב');
