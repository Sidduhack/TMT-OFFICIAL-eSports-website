-- ===========================================================================
-- TMT OFFICIAL — Supabase project 4/5: CONTENT
-- Notifications, homepage banners, YouTube videos, sponsors, contact inbox,
-- public site settings, plus the public media buckets.
--
-- This is the only project with a meaningful anon read surface: the marketing
-- content is world-readable. The contact inbox and notifications are not.
-- ===========================================================================

begin;

-- ---------------------------------------------------------------------------
-- Player notifications
-- ---------------------------------------------------------------------------
create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null,                        -- soft ref -> identity.users
  title      text not null,
  body       text not null default '',
  type       text not null default 'info'
             check (type in ('info','success','warning','error')),
  link       text,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user on public.notifications (user_id, created_at desc);
create index if not exists idx_notifications_unread on public.notifications (user_id)
  where read_at is null;

-- ---------------------------------------------------------------------------
-- Marketing content
-- ---------------------------------------------------------------------------
create table if not exists public.homepage_banners (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  subtitle   text,
  image_url  text,
  cta_label  text,
  cta_href   text,
  badge      text,
  active     boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_banners_active on public.homepage_banners (active, sort_order);

create table if not exists public.youtube_videos (
  id         uuid primary key default gen_random_uuid(),
  title      text not null,
  youtube_id text not null,
  sort_order integer not null default 0,
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  constraint youtube_videos_id_shape check (youtube_id ~ '^[A-Za-z0-9_-]{6,20}$')
);

create index if not exists idx_videos_active on public.youtube_videos (active, sort_order);

create table if not exists public.sponsors (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  logo_url    text,
  website_url text,
  tier        text not null default 'partner',
  active      boolean not null default true,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now()
);

create index if not exists idx_sponsors_active on public.sponsors (active, sort_order);

create table if not exists public.contact_messages (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  email      text not null,
  subject    text not null,
  message    text not null,
  handled    boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_contact_handled on public.contact_messages (handled, created_at desc);

-- ---------------------------------------------------------------------------
-- Site settings. `is_public` decides whether the anon key may read a key, so
-- adding a setting never silently leaks it.
-- ---------------------------------------------------------------------------
create table if not exists public.app_settings (
  key        text primary key,
  value      text not null default '',
  is_public  boolean not null default false,
  updated_at timestamptz not null default now()
);

create or replace function public.public_settings()
returns table (key text, value text)
language sql
security definer
set search_path = public, pg_temp
as $$
  select s.key, s.value from public.app_settings s where s.is_public;
$$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end;
$$;

drop trigger if exists trg_banners_touch on public.homepage_banners;
create trigger trg_banners_touch before update on public.homepage_banners
  for each row execute function public.touch_updated_at();

drop trigger if exists trg_settings_touch on public.app_settings;
create trigger trg_settings_touch before update on public.app_settings
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Storage: public marketing media + avatars
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('public-media', 'public-media', true, 8388608,
   array['image/png','image/jpeg','image/webp','image/avif']),
  ('avatars', 'avatars', true, 2097152,
   array['image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;

drop policy if exists public_media_read on storage.objects;
create policy public_media_read on storage.objects
  for select to anon, authenticated
  using (bucket_id in ('public-media','avatars'));

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.notifications     enable row level security;
alter table public.homepage_banners  enable row level security;
alter table public.youtube_videos    enable row level security;
alter table public.sponsors          enable row level security;
alter table public.contact_messages  enable row level security;
alter table public.app_settings      enable row level security;

drop policy if exists banners_public_read on public.homepage_banners;
create policy banners_public_read on public.homepage_banners
  for select to anon, authenticated using (active);

drop policy if exists videos_public_read on public.youtube_videos;
create policy videos_public_read on public.youtube_videos
  for select to anon, authenticated using (active);

drop policy if exists sponsors_public_read on public.sponsors;
create policy sponsors_public_read on public.sponsors
  for select to anon, authenticated using (active);

drop policy if exists settings_public_read on public.app_settings;
create policy settings_public_read on public.app_settings
  for select to anon, authenticated using (is_public);

revoke all on public.notifications, public.contact_messages from anon, authenticated;
revoke all on public.homepage_banners, public.youtube_videos, public.sponsors, public.app_settings
  from anon, authenticated;
grant select on public.homepage_banners, public.youtube_videos, public.sponsors, public.app_settings
  to anon, authenticated;
grant execute on function public.public_settings() to anon, authenticated, service_role;

commit;
