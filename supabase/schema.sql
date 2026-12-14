-- =====================================================================
-- מערכת אנימציות דינמית — סכמת Supabase (PostgreSQL)
-- להרצה פעם אחת ב-Supabase: SQL Editor -> New query -> Run
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- טיפוסים ----------
do $$ begin
  create type public.animation_status as enum ('draft', 'qa', 'published', 'archived');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.rarity_tier as enum ('common', 'rare', 'epic', 'legendary');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.engine_type as enum ('confetti', 'lottie', 'emoji');
exception when duplicate_object then null; end $$;

-- ---------- סכמת אנימציה (Animation Schema) ----------
create table if not exists public.animations (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (char_length(name) between 1 and 120),
  status       public.animation_status not null default 'draft',
  weight       integer not null default 50 check (weight between 1 and 100),
  rarity_tier  public.rarity_tier not null default 'common',
  engine_type  public.engine_type not null,
  tags         text[] not null default '{}',
  assets       jsonb not null default '{}'::jsonb,   -- למשל {"file": "https://.../burst.json"}
  config       jsonb not null default '{}'::jsonb,   -- פרמטרים למנוע הרינדור
  play_count   bigint not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists idx_animations_status on public.animations (status);

-- ---------- סכמת משתמש (User Schema) ----------
-- user_id הוא מזהה מכשיר אנונימי שהאפליקציה יוצרת (אין חובת הרשמה למשתמש קצה)
create table if not exists public.app_users (
  user_id       text primary key check (char_length(user_id) between 8 and 64),
  demographics  jsonb not null default '{}'::jsonb,
  interests     text[] not null default '{}',
  stats         jsonb not null default '{}'::jsonb,
  achievements  jsonb not null default '[]'::jsonb,
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now()
);

-- ---------- לוג הפעלות (מגיע ב-Piggyback Sync) ----------
create table if not exists public.play_events (
  event_id      uuid primary key,                      -- נוצר בלקוח, מונע כפילויות בשליחה חוזרת
  user_id       text not null references public.app_users (user_id) on delete cascade,
  animation_id  uuid references public.animations (id) on delete set null,
  played_at     timestamptz not null,
  received_at   timestamptz not null default now()
);

create index if not exists idx_play_events_animation on public.play_events (animation_id, played_at);

-- ---------- מנהלי מערכת ----------
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create or replace function public.is_admin()
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- ---------- updated_at אוטומטי + אכיפת מחזור חיים ----------
-- מעברים מותרים: draft->qa, qa->draft, qa->published, published->archived, archived->draft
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

  -- אנימציית Lottie לא יכולה לעלות לאוויר בלי קובץ
  if new.status = 'published' and new.engine_type = 'lottie'
     and coalesce(new.assets ->> 'file', '') = '' then
    raise exception 'אנימציית Lottie חייבת קובץ לפני פרסום';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_animations_before_write on public.animations;
create trigger trg_animations_before_write
  before insert or update on public.animations
  for each row execute function public.animations_before_write();

-- =====================================================================
-- RPC: next_batch — משיכת קבוצת האנימציות הבאה + סנכרון לוג הלחיצות
-- בחירה משוקללת בלי חזרות (Efraimidis–Spirakis): מפתח = -ln(1-U)/weight
-- =====================================================================
create or replace function public.next_batch(
  p_user_id  text,
  p_events   jsonb default '[]'::jsonb,
  p_size     integer default 6,
  p_exclude  uuid[] default '{}'
)
returns table (
  id          uuid,
  name        text,
  rarity_tier public.rarity_tier,
  engine_type public.engine_type,
  assets      jsonb,
  config      jsonb
)
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_events jsonb;
begin
  if p_user_id is null or char_length(p_user_id) not between 8 and 64 then
    raise exception 'user id לא תקין';
  end if;

  insert into app_users (user_id) values (p_user_id)
  on conflict (user_id) do update set last_seen_at = now();

  -- עד 200 אירועים בבקשה, רק לאנימציות קיימות, בחלון של 30 יום אחורה
  if jsonb_typeof(p_events) = 'array' then
    v_events := (select coalesce(jsonb_agg(e), '[]'::jsonb)
                 from (select e from jsonb_array_elements(p_events) e limit 200) s);

    with incoming as (
      select r.id as event_id, r.animation_id, r.played_at
      from jsonb_to_recordset(v_events) as r(id uuid, animation_id uuid, played_at timestamptz)
      where r.id is not null
        and r.played_at between now() - interval '30 days' and now() + interval '5 minutes'
        and exists (select 1 from animations a where a.id = r.animation_id)
    ), inserted as (
      insert into play_events (event_id, user_id, animation_id, played_at)
      select event_id, p_user_id, animation_id, played_at from incoming
      on conflict (event_id) do nothing
      returning play_events.animation_id
    )
    update animations a
       set play_count = a.play_count + c.n
      from (select animation_id, count(*) n from inserted group by animation_id) c
     where a.id = c.animation_id;
  end if;

  return query
    select a.id, a.name, a.rarity_tier, a.engine_type, a.assets, a.config
      from animations a
     where a.status = 'published'
       and not (a.id = any (coalesce(p_exclude, '{}')))
     order by -ln(1 - random()) / a.weight
     limit least(greatest(coalesce(p_size, 6), 1), 20);
end;
$$;

revoke all on function public.next_batch(text, jsonb, integer, uuid[]) from public;
grant execute on function public.next_batch(text, jsonb, integer, uuid[]) to anon, authenticated;

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table public.animations  enable row level security;
alter table public.app_users   enable row level security;
alter table public.play_events enable row level security;
alter table public.admins      enable row level security;

drop policy if exists "published readable by all" on public.animations;
create policy "published readable by all" on public.animations
  for select using (status = 'published' or public.is_admin());

drop policy if exists "admins manage animations" on public.animations;
create policy "admins manage animations" on public.animations
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins read users" on public.app_users;
create policy "admins read users" on public.app_users
  for select to authenticated using (public.is_admin());

drop policy if exists "admins read events" on public.play_events;
create policy "admins read events" on public.play_events
  for select to authenticated using (public.is_admin());

drop policy if exists "user sees own admin row" on public.admins;
create policy "user sees own admin row" on public.admins
  for select to authenticated using (user_id = auth.uid());

-- =====================================================================
-- הרשאות גישה ל-API (נחוץ כשהפרויקט נוצר בלי "Grant API access to new tables")
-- ה-RLS שלמעלה עדיין קובע מה כל אחד רואה ועושה בפועל
-- =====================================================================
grant usage on schema public to anon, authenticated;
grant select on public.animations to anon, authenticated;
grant insert, update, delete on public.animations to authenticated;
grant select on public.app_users, public.play_events, public.admins to authenticated;
grant execute on function public.is_admin() to anon, authenticated;

-- =====================================================================
-- Storage: דלי ציבורי לקבצי האנימציות (מוגש דרך ה-CDN של Supabase)
-- =====================================================================
insert into storage.buckets (id, name, public)
values ('animation-assets', 'animation-assets', true)
on conflict (id) do nothing;

drop policy if exists "admins upload assets" on storage.objects;
create policy "admins upload assets" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'animation-assets' and public.is_admin());

drop policy if exists "admins update assets" on storage.objects;
create policy "admins update assets" on storage.objects
  for update to authenticated
  using (bucket_id = 'animation-assets' and public.is_admin());

drop policy if exists "admins delete assets" on storage.objects;
create policy "admins delete assets" on storage.objects
  for delete to authenticated
  using (bucket_id = 'animation-assets' and public.is_admin());
