-- =====================================================================
-- עדכון 002: קול, הרשמה ופרופיל, חדר הגביעים ואנליטיקה
-- להרצה פעם אחת ב-Supabase: SQL Editor -> New query -> Run
-- (אחרי schema.sql ו-seed.sql. לא מוחק נתונים קיימים, ואפשר להריץ שוב)
-- =====================================================================

-- ---------- 1. קול ואנימציית וידאו ----------
alter type public.engine_type add value if not exists 'video';

-- has_sound: האם האנימציה מגיעה עם קול (קובץ קול נפרד, או קול שנמצא בתוך קובץ הווידאו)
alter table public.animations add column if not exists has_sound boolean not null default false;

create or replace function public.animations_before_write()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();

  if tg_op = 'INSERT' and new.status <> 'draft' then
    raise exception 'אנימציה חדשה חייבת להתחיל בסטטוס draft';
  end if;

  if tg_op = 'UPDATE' and new.status <> old.status then
    if not (
         (old.status = 'draft'     and new.status = 'qa')
      or (old.status = 'qa'        and new.status in ('draft', 'published'))
      or (old.status = 'published' and new.status = 'archived')
      or (old.status = 'archived'  and new.status = 'draft')
    ) then
      raise exception 'מעבר סטטוס לא חוקי: % -> %', old.status, new.status;
    end if;
  end if;

  if new.status = 'published' and new.engine_type::text in ('lottie', 'video')
     and coalesce(new.assets ->> 'file', '') = '' then
    raise exception 'אנימציית % חייבת קובץ לפני פרסום', new.engine_type;
  end if;

  -- קובץ קול נפרד מסמן אוטומטית שהאנימציה מגיעה עם קול
  if coalesce(new.assets ->> 'sound', '') <> '' then
    new.has_sound := true;
  end if;

  return new;
end;
$$;

-- ---------- 2. קבוצות גיל ופרופיל משתמש ----------
-- קבוצות גיל בחלוקה של דירוגי סדרות וסרטים. אפשר לערוך את הטבלה ב-Table Editor.
create table if not exists public.age_groups (
  code  text primary key,
  label text not null,
  sort  integer not null
);

insert into public.age_groups (code, label, sort) values
  ('0-6',   'עד 6',      1),
  ('7-12',  '7 עד 12',   2),
  ('13-15', '13 עד 15',  3),
  ('16-17', '16 עד 17',  4),
  ('18+',   '18 ומעלה',  5)
on conflict (code) do nothing;

create table if not exists public.profiles (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  age_group   text references public.age_groups (code),
  gender      text check (gender in ('female', 'male', 'other', 'undisclosed')),
  religion    text check (religion in ('jewish', 'muslim', 'christian', 'druze', 'other', 'none', 'undisclosed')),
  country     text check (char_length(country) <= 2),
  language    text check (char_length(language) <= 10),
  timezone    text check (char_length(timezone) <= 64),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------- 3. לוג הפעלות: אזור זמן, שעה מקומית והפעלה חוזרת מהאוסף ----------
alter table public.play_events add column if not exists tz         text;
alter table public.play_events add column if not exists local_hour smallint check (local_hour between 0 and 23);
alter table public.play_events add column if not exists local_dow  smallint check (local_dow between 0 and 6);
alter table public.play_events add column if not exists is_replay  boolean not null default false;

create index if not exists idx_play_events_user on public.play_events (user_id, played_at);

-- ---------- 4. אוסף והישגים ----------
create table if not exists public.user_collection (
  user_id        uuid not null references auth.users (id) on delete cascade,
  animation_id   uuid not null references public.animations (id) on delete cascade,
  first_seen_at  timestamptz not null,
  plays          integer not null default 0,
  primary key (user_id, animation_id)
);

-- kind: plays (מספר לחיצות), unique (אנימציות שונות באוסף), rarity (באוסף ברמת נדירות param),
--       tag (באוסף עם תגית param), streak (ימים ברצף)
create table if not exists public.achievements (
  id            text primary key,
  kind          text not null check (kind in ('plays', 'unique', 'rarity', 'tag', 'streak')),
  param         text,
  threshold     integer not null check (threshold > 0),
  title         text not null,
  description   text not null default '',
  icon          text not null default '🏅',
  animation_id  uuid references public.animations (id) on delete set null,  -- אנימציית חגיגה (אופציונלי)
  sort          integer not null default 0,
  active        boolean not null default true
);

create table if not exists public.user_achievements (
  user_id         uuid not null references auth.users (id) on delete cascade,
  achievement_id  text not null references public.achievements (id) on delete cascade,
  unlocked_at     timestamptz not null default now(),
  primary key (user_id, achievement_id)
);

-- הישגים לבדיקה. השמות והספים זמניים: אפשר לערוך אותם ב-Table Editor.
insert into public.achievements (id, kind, param, threshold, title, description, icon, sort) values
  ('plays-10',     'plays',  null,        10,  '10 לחיצות',               'לחצת על הכפתור 10 פעמים',            '👆', 10),
  ('plays-50',     'plays',  null,        50,  '50 לחיצות',               'לחצת על הכפתור 50 פעמים',            '👆', 11),
  ('plays-100',    'plays',  null,        100, '100 לחיצות',              'לחצת על הכפתור 100 פעמים',           '👆', 12),
  ('plays-500',    'plays',  null,        500, '500 לחיצות',              'לחצת על הכפתור 500 פעמים',           '👆', 13),
  ('unique-3',     'unique', null,        3,   '3 אנימציות באוסף',        'אספת 3 אנימציות שונות',              '🗂️', 20),
  ('unique-6',     'unique', null,        6,   '6 אנימציות באוסף',        'אספת 6 אנימציות שונות',              '🗂️', 21),
  ('unique-15',    'unique', null,        15,  '15 אנימציות באוסף',       'אספת 15 אנימציות שונות',             '🗂️', 22),
  ('rare-1',       'rarity', 'rare',      1,   'נדירה ראשונה',            'קיבלת אנימציה נדירה',                '💎', 30),
  ('epic-1',       'rarity', 'epic',      1,   'אפית ראשונה',             'קיבלת אנימציה אפית',                 '🔮', 31),
  ('legendary-1',  'rarity', 'legendary', 1,   'אגדית ראשונה',            'קיבלת אנימציה אגדית',                '👑', 32),
  ('tag-celebrate-3', 'tag', 'חגיגה',     3,   '3 אנימציות חגיגה',        'אספת 3 אנימציות עם התגית חגיגה',     '🎉', 40),
  ('streak-3',     'streak', null,        3,   '3 ימים ברצף',             'לחצת לפחות פעם אחת ב-3 ימים רצופים', '🔥', 50),
  ('streak-7',     'streak', null,        7,   '7 ימים ברצף',             'לחצת לפחות פעם אחת ב-7 ימים רצופים', '🔥', 51),
  ('streak-30',    'streak', null,        30,  '30 ימים ברצף',            'לחצת לפחות פעם אחת ב-30 ימים רצופים','🔥', 52)
on conflict (id) do nothing;

-- ---------- 5. חישובי משתמש ----------
-- סטטיסטיקה של משתמש אחד, בשימוש פנימי
create or replace function public._user_stats(p_uid uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v jsonb;
begin
  with ev as (
    select pe.played_at, coalesce(pe.tz, 'UTC') tz
      from play_events pe
     where pe.user_id = p_uid::text and not pe.is_replay
  ), days as (
    select distinct (played_at at time zone tz)::date d from ev
  ), grp as (
    select d, d - (row_number() over (order by d))::int g from days
  ), runs as (
    select max(d) e, count(*)::int n from grp group by g
  ), col as (
    select a.rarity_tier::text tier, a.tags
      from user_collection c join animations a on a.id = c.animation_id
     where c.user_id = p_uid
  )
  select jsonb_build_object(
    'plays',          (select count(*) from ev),
    'unique',         (select count(*) from col),
    'by_rarity',      coalesce((select jsonb_object_agg(tier, n) from (select tier, count(*) n from col group by tier) x), '{}'::jsonb),
    'by_tag',         coalesce((select jsonb_object_agg(t, n) from (select unnest(tags) t, count(*) n from col group by 1) x), '{}'::jsonb),
    'best_streak',    coalesce((select max(n) from runs), 0),
    'current_streak', coalesce((select n from runs where e >= current_date - 1 order by e desc limit 1), 0),
    'days',           coalesce((select jsonb_agg(d order by d) from (select d from days order by d desc limit 400) x), '[]'::jsonb),
    'first_play',     (select min(played_at) from ev)
  ) into v;
  return v;
end;
$$;

-- פותח הישגים שהמשתמש עומד בהם, ומחזיר את המזהים שנפתחו עכשיו
create or replace function public._award(p_uid uuid)
returns text[]
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  s jsonb := public._user_stats(p_uid);
  v_new text[];
begin
  with ok as (
    select a.id from achievements a
     where a.active and case a.kind
       when 'plays'  then (s ->> 'plays')::int       >= a.threshold
       when 'unique' then (s ->> 'unique')::int      >= a.threshold
       when 'rarity' then coalesce((s -> 'by_rarity' ->> a.param)::int, 0) >= a.threshold
       when 'tag'    then coalesce((s -> 'by_tag' ->> a.param)::int, 0)    >= a.threshold
       when 'streak' then (s ->> 'best_streak')::int >= a.threshold
       else false end
  ), ins as (
    insert into user_achievements (user_id, achievement_id)
    select p_uid, id from ok
    on conflict do nothing
    returning achievement_id
  )
  select coalesce(array_agg(achievement_id), '{}') into v_new from ins;
  return v_new;
end;
$$;

revoke all on function public._user_stats(uuid) from public, anon, authenticated;
revoke all on function public._award(uuid) from public, anon, authenticated;

-- =====================================================================
-- RPC: next_batch_v2 — למשתמש רשום. סנכרון הלוג, עדכון אוסף והישגים, וקבוצת האנימציות הבאה
-- =====================================================================
create or replace function public.next_batch_v2(
  p_events   jsonb default '[]'::jsonb,
  p_size     integer default 6,
  p_exclude  uuid[] default '{}'
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_events jsonb;
  v_unlocked text[];
  v_batch jsonb;
begin
  if v_uid is null then
    raise exception 'נדרשת התחברות';
  end if;

  insert into app_users (user_id) values (v_uid::text)
  on conflict (user_id) do update set last_seen_at = now();

  if jsonb_typeof(p_events) = 'array' and jsonb_array_length(p_events) > 0 then
    v_events := (select coalesce(jsonb_agg(e), '[]'::jsonb)
                 from (select e from jsonb_array_elements(p_events) e limit 200) s);

    with incoming as (
      select r.id as event_id, r.animation_id, r.played_at,
             case when exists (select 1 from pg_timezone_names z where z.name = r.tz) then r.tz else 'UTC' end as tz,
             case when r.local_hour between 0 and 23 then r.local_hour end as local_hour,
             case when r.local_dow between 0 and 6 then r.local_dow end as local_dow,
             coalesce(r.replay, false) as is_replay
        from jsonb_to_recordset(v_events) as r(id uuid, animation_id uuid, played_at timestamptz,
                                              tz text, local_hour int, local_dow int, replay boolean)
       where r.id is not null
         and r.played_at between now() - interval '30 days' and now() + interval '5 minutes'
         and exists (select 1 from animations a where a.id = r.animation_id)
    ), inserted as (
      insert into play_events (event_id, user_id, animation_id, played_at, tz, local_hour, local_dow, is_replay)
      select event_id, v_uid::text, animation_id, played_at, tz, local_hour, local_dow, is_replay from incoming
      on conflict (event_id) do nothing
      returning play_events.animation_id, play_events.played_at, play_events.is_replay
    ), fresh as (
      select animation_id, count(*) n, min(played_at) first_at from inserted where not is_replay group by animation_id
    ), upd as (
      update animations a set play_count = a.play_count + f.n from fresh f where a.id = f.animation_id
      returning a.id
    )
    insert into user_collection (user_id, animation_id, first_seen_at, plays)
    select v_uid, animation_id, first_at, n from fresh
    on conflict (user_id, animation_id) do update
      set plays = user_collection.plays + excluded.plays,
          first_seen_at = least(user_collection.first_seen_at, excluded.first_seen_at);
  end if;

  v_unlocked := public._award(v_uid);

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', b.id, 'name', b.name, 'rarity_tier', b.rarity_tier, 'engine_type', b.engine_type,
           'assets', b.assets, 'config', b.config, 'tags', b.tags, 'has_sound', b.has_sound)), '[]'::jsonb)
    into v_batch
    from (select a.* from animations a
           where a.status = 'published'
             and not (a.id = any (coalesce(p_exclude, '{}')))
           order by -ln(1 - random()) / a.weight
           limit least(greatest(coalesce(p_size, 6), 0), 20)) b;

  return jsonb_build_object('batch', v_batch, 'unlocked', to_jsonb(v_unlocked));
end;
$$;

-- =====================================================================
-- RPC: my_progress — כל מה שחדר הגביעים צריך, בקריאה אחת
-- =====================================================================
create or replace function public.my_progress()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'נדרשת התחברות';
  end if;

  return jsonb_build_object(
    'stats', public._user_stats(v_uid),
    'collection', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', a.id, 'name', a.name, 'rarity_tier', a.rarity_tier, 'engine_type', a.engine_type,
               'assets', a.assets, 'config', a.config, 'tags', a.tags, 'has_sound', a.has_sound,
               'first_seen_at', c.first_seen_at, 'plays', c.plays) order by c.first_seen_at desc)
        from user_collection c join animations a on a.id = c.animation_id
       where c.user_id = v_uid), '[]'::jsonb),
    'achievements', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', ach.id, 'kind', ach.kind, 'param', ach.param, 'threshold', ach.threshold,
               'title', ach.title, 'description', ach.description, 'icon', ach.icon,
               'unlocked_at', ua.unlocked_at,
               'celebration', case when ca.id is null then null else jsonb_build_object(
                  'id', ca.id, 'name', ca.name, 'engine_type', ca.engine_type, 'assets', ca.assets,
                  'config', ca.config, 'has_sound', ca.has_sound, 'rarity_tier', ca.rarity_tier) end
             ) order by ach.sort, ach.id)
        from achievements ach
        left join user_achievements ua on ua.achievement_id = ach.id and ua.user_id = v_uid
        left join animations ca on ca.id = ach.animation_id
       where ach.active), '[]'::jsonb),
    'totals', jsonb_build_object(
      'published', (select count(*) from animations where status = 'published'),
      'by_rarity', coalesce((select jsonb_object_agg(t, n) from (
          select rarity_tier::text t, count(*) n from animations where status = 'published' group by 1) x), '{}'::jsonb),
      'by_tag', coalesce((select jsonb_object_agg(t, n) from (
          select unnest(tags) t, count(*) n from animations where status = 'published' group by 1) x), '{}'::jsonb)
    )
  );
end;
$$;

-- =====================================================================
-- RPC: admin_analytics — לדאשבורד. רק למנהלים.
-- קבוצה עם פחות מ-5 משתמשים לא מוצגת, כדי שאי אפשר יהיה לזהות משתמש בודד.
-- =====================================================================
create or replace function public.admin_analytics(
  p_days       integer default 30,
  p_age_group  text default null,
  p_gender     text default null,
  p_country    text default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  k constant int := 5;
  v_from timestamptz := now() - make_interval(days => least(greatest(coalesce(p_days, 30), 1), 365));
  v_filtered boolean := coalesce(p_age_group, p_gender, p_country) is not null;
  v_users int;
  v jsonb;
begin
  if not public.is_admin() then
    raise exception 'גישה למנהלים בלבד';
  end if;

  drop table if exists _ev;
  create temp table _ev on commit drop as
    select pe.*, p.age_group, p.gender, p.country
      from play_events pe
      left join profiles p on p.user_id::text = pe.user_id
     where pe.played_at >= v_from
       and (p_age_group is null or p.age_group = p_age_group)
       and (p_gender    is null or p.gender    = p_gender)
       and (p_country   is null or p.country   = p_country);

  select count(distinct user_id) into v_users from _ev;

  if v_filtered and v_users < k then
    return jsonb_build_object('suppressed', true, 'min_users', k);
  end if;

  select jsonb_build_object(
    'suppressed', false,
    'min_users', k,
    'totals', jsonb_build_object(
      'plays',        (select count(*) from _ev where not is_replay),
      'replays',      (select count(*) from _ev where is_replay),
      'active_users', v_users,
      'registered',   (select count(*) from profiles)
    ),
    'by_animation', coalesce((
      select jsonb_agg(x order by x.plays desc) from (
        select a.id, a.name, a.rarity_tier, a.has_sound,
               count(*) filter (where not e.is_replay) plays,
               count(*) filter (where e.is_replay) replays,
               count(distinct e.user_id) users
          from _ev e join animations a on a.id = e.animation_id
         group by a.id, a.name, a.rarity_tier, a.has_sound) x), '[]'::jsonb),
    'by_day', coalesce((
      select jsonb_agg(jsonb_build_object('day', d, 'plays', n) order by d) from (
        select (played_at at time zone coalesce(tz, 'UTC'))::date d, count(*) n
          from _ev where not is_replay group by 1) x), '[]'::jsonb),
    'by_hour', coalesce((
      select jsonb_agg(jsonb_build_object('hour', h, 'plays', coalesce(n, 0)) order by h) from (
        select h, (select count(*) from _ev where not is_replay and local_hour = h) n
          from generate_series(0, 23) h) x), '[]'::jsonb),
    'segments', jsonb_build_object(
      'age_group', coalesce((select jsonb_agg(jsonb_build_object('key', age_group, 'users', u, 'plays', n) order by age_group)
                     from (select age_group, count(distinct user_id) u, count(*) n from _ev
                            where age_group is not null group by 1 having count(distinct user_id) >= k) x), '[]'::jsonb),
      'gender', coalesce((select jsonb_agg(jsonb_build_object('key', gender, 'users', u, 'plays', n) order by gender)
                     from (select gender, count(distinct user_id) u, count(*) n from _ev
                            where gender is not null group by 1 having count(distinct user_id) >= k) x), '[]'::jsonb),
      'country', coalesce((select jsonb_agg(jsonb_build_object('key', country, 'users', u, 'plays', n) order by n desc)
                     from (select country, count(distinct user_id) u, count(*) n from _ev
                            where country is not null group by 1 having count(distinct user_id) >= k) x), '[]'::jsonb)
    )
  ) into v;
  return v;
end;
$$;

revoke all on function public.next_batch_v2(jsonb, integer, uuid[]) from public;
revoke all on function public.my_progress() from public;
revoke all on function public.admin_analytics(integer, text, text, text) from public;
grant execute on function public.next_batch_v2(jsonb, integer, uuid[]) to authenticated;
grant execute on function public.my_progress() to authenticated;
grant execute on function public.admin_analytics(integer, text, text, text) to authenticated;

-- =====================================================================
-- הרשאות ו-RLS לטבלאות החדשות
-- =====================================================================
alter table public.age_groups        enable row level security;
alter table public.profiles          enable row level security;
alter table public.user_collection   enable row level security;
alter table public.achievements      enable row level security;
alter table public.user_achievements enable row level security;

drop policy if exists "age groups readable" on public.age_groups;
create policy "age groups readable" on public.age_groups for select using (true);
drop policy if exists "admins manage age groups" on public.age_groups;
create policy "admins manage age groups" on public.age_groups
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "own profile read" on public.profiles;
create policy "own profile read" on public.profiles
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
drop policy if exists "own profile insert" on public.profiles;
create policy "own profile insert" on public.profiles
  for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "own profile update" on public.profiles;
create policy "own profile update" on public.profiles
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "own collection read" on public.user_collection;
create policy "own collection read" on public.user_collection
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

drop policy if exists "achievements readable" on public.achievements;
create policy "achievements readable" on public.achievements for select using (true);
drop policy if exists "admins manage achievements" on public.achievements;
create policy "admins manage achievements" on public.achievements
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "own achievements read" on public.user_achievements;
create policy "own achievements read" on public.user_achievements
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

grant select on public.age_groups, public.achievements to anon, authenticated;
grant insert, update, delete on public.age_groups, public.achievements to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select on public.user_collection, public.user_achievements to authenticated;

-- דלי הקבצים: מאפשר גם קבצי קול ווידאו (ללא שינוי במדיניות הקיימת)
