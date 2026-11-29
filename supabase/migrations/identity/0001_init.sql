-- ===========================================================================
-- TMT OFFICIAL — Supabase project 1/5: IDENTITY
-- Accounts, profiles, role grants, cookie sessions, password resets.
--
-- Run in the Supabase SQL editor of the "identity" project (or
-- `supabase db push --project-ref <identity-ref>`).
--
-- Access model: only the Next.js server holds these credentials, and it uses
-- the service_role key. RLS is enabled on every table and NO anon /
-- authenticated policies exist, so a leaked anon key reads nothing.
-- service_role bypasses RLS by design; never ship it to a browser.
-- ===========================================================================

begin;

-- gen_random_uuid() is built into Postgres 13+, so no extension is required.

-- ---------------------------------------------------------------------------
-- Accounts
-- ---------------------------------------------------------------------------
create table if not exists public.users (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique,
  password_hash text not null,                    -- PBKDF2-SHA256, never plaintext
  full_name     text not null,
  phone         text,
  role          text not null default 'player'
                check (role in ('player','tournament_manager','payment_manager','admin','super_admin')),
  status        text not null default 'active'
                check (status in ('active','suspended')),
  last_login_at timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint users_email_lowercase check (email = lower(email)),
  constraint users_email_shape check (position('@' in email) > 1)
);

create index if not exists idx_users_role on public.users (role);
create index if not exists idx_users_status on public.users (status);

create table if not exists public.player_profiles (
  user_id        uuid primary key references public.users(id) on delete cascade,
  free_fire_name text,
  free_fire_uid  text,
  discord_tag    text,
  state          text,
  bio            text,
  avatar_url     text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create unique index if not exists idx_profiles_ff_uid
  on public.player_profiles (free_fire_uid)
  where free_fire_uid is not null;

-- Grant history for elevated roles (users.role stays authoritative).
create table if not exists public.admin_roles (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.users(id) on delete cascade,
  role       text not null
             check (role in ('tournament_manager','payment_manager','admin','super_admin')),
  granted_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create index if not exists idx_admin_roles_user on public.admin_roles (user_id);

-- ---------------------------------------------------------------------------
-- Sessions & password resets
-- ---------------------------------------------------------------------------
create table if not exists public.sessions (
  token_hash text primary key,                    -- SHA-256 of the cookie token
  user_id    uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  ip         text,                                -- text, not inet: proxy headers are untrusted
  user_agent text,
  revoked_at timestamptz
);

create index if not exists idx_sessions_user on public.sessions (user_id);
create index if not exists idx_sessions_expiry on public.sessions (expires_at);

create table if not exists public.password_reset_tokens (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_reset_user on public.password_reset_tokens (user_id);

-- ---------------------------------------------------------------------------
-- updated_at maintenance
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_users_touch on public.users;
create trigger trg_users_touch before update on public.users
  for each row execute function public.touch_updated_at();

drop trigger if exists trg_profiles_touch on public.player_profiles;
create trigger trg_profiles_touch before update on public.player_profiles
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Session lookup used by the Next.js server and by edge functions.
-- Returns nothing for expired, revoked or suspended accounts.
-- ---------------------------------------------------------------------------
create or replace function public.session_user(p_token_hash text)
returns table (
  user_id      uuid,
  email        text,
  full_name    text,
  role         text,
  status       text,
  expires_at   timestamptz
)
language sql
security definer
set search_path = public, pg_temp
as $$
  select u.id, u.email, u.full_name, u.role, u.status, s.expires_at
  from public.sessions s
  join public.users u on u.id = s.user_id
  where s.token_hash = p_token_hash
    and s.revoked_at is null
    and s.expires_at > now()
    and u.status = 'active';
$$;

-- Creates a session and prunes this user's expired ones in one round trip.
create or replace function public.create_session(
  p_token_hash text,
  p_user_id    uuid,
  p_expires_at timestamptz,
  p_ip         text default null,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from public.sessions where user_id = p_user_id and expires_at < now();
  insert into public.sessions (token_hash, user_id, expires_at, ip, user_agent)
  values (p_token_hash, p_user_id, p_expires_at, nullif(p_ip, ''), p_user_agent);
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS: deny by default. No anon/authenticated policies on purpose.
-- ---------------------------------------------------------------------------
alter table public.users                enable row level security;
alter table public.player_profiles      enable row level security;
alter table public.admin_roles          enable row level security;
alter table public.sessions             enable row level security;
alter table public.password_reset_tokens enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated;
grant execute on function public.session_user(text) to service_role;
grant execute on function public.create_session(text, uuid, timestamptz, text, text) to service_role;

commit;
