-- migration-008: ההתזה החדשה (Lottie) מחליפה את הישנה
-- 1. ההתזה הישנה מקבלת את השם "התזת סליים (ישן)" ועוברת לארכיון: היא לא תופיע יותר באפליקציה, אבל לא נמחקת.
-- 2. ההתזה החדשה "התזת סליים Lottie" מקבלת את השם "התזת סליים".
-- מריצים ב-Supabase: SQL Editor > New query > מדביקים את כל הקובץ > Run. אפשר להריץ שוב בלי נזק.
-- שימו לב: אחרי הקובץ הזה לא להריץ שוב את migration-004 (הוא מעדכן לפי השם "התזת סליים" ויחזיר את ההגדרות הישנות).
--
-- ביטול (מחזיר את המצב הקודם):
--   update public.animations set name = 'התזת סליים Lottie' where name = 'התזת סליים' and config ? 'seamless';
--   update public.animations set status = 'draft' where name = 'התזת סליים (ישן)' and status = 'archived';
--   update public.animations set status = 'qa' where name = 'התזת סליים (ישן)' and status = 'draft';
--   update public.animations set status = 'published', name = 'התזת סליים' where name = 'התזת סליים (ישן)' and status = 'qa';
begin;
update public.animations set name = 'התזת סליים (ישן)'
  where name = 'התזת סליים' and 'OBA' = any(tags) and not (config ? 'seamless');
update public.animations set status = 'archived'
  where name = 'התזת סליים (ישן)' and status = 'published';
update public.animations set name = 'התזת סליים'
  where name = 'התזת סליים Lottie' and 'OBA' = any(tags);
commit;
