-- ===========================================================================
-- TMT OFFICIAL — Supabase project 2/5: TOURNAMENTS
-- Tournaments, teams, registrations, match rooms, results, leaderboard.
--
-- CROSS-PROJECT RULE: accounts live in the identity database, so user_id /
-- leader_id / invited_user_id are SOFT references (uuid, no FK). Anything the
-- site must display is snapshotted onto the row at write time (see the
-- *_name / *_email columns). Never join across projects — merge in the app.
--
-- RLS: public read for the marketing surface only. Registrations, teams,
-- invitations and match rooms (which hold room codes) are service_role only.
-- ===========================================================================

begin;

-- ---------------------------------------------------------------------------
-- Tournaments
-- ---------------------------------------------------------------------------
create table if not exists public.tournaments (
  id                    uuid primary key default gen_random_uuid(),
  slug                  text not null unique,
  title                 text not null,
  description           text not null default '',
  banner_url            text,
  game_mode             text not null check (game_mode in ('solo','duo','squad')),
  map_selection         text,
  match_date            date not null,
  match_time            text not null,             -- HH:MM (IST)
  registration_deadline timestamptz not null,
  entry_fee             integer not null default 0 check (entry_fee >= 0),
  prize_pool            integer not null default 0 check (prize_pool >= 0),
  max_slots             integer not null check (max_slots > 0),
  status                text not null default 'draft'
                        check (status in ('draft','upcoming','registration_open','full','live','completed','cancelled')),
  rules                 text not null default '',
  is_featured           boolean not null default false,
  created_by            uuid,                      -- soft ref -> identity.users
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  archived_at           timestamptz
);
-- No deadline-vs-match-date constraint: match times are IST and a UTC
-- comparison would reject valid rows. The app validates the ordering.

create index if not exists idx_tournaments_status on public.tournaments (status);
create index if not exists idx_tournaments_date on public.tournaments (match_date);
create index if not exists idx_tournaments_mode on public.tournaments (game_mode);
create index if not exists idx_tournaments_live on public.tournaments (status, match_date)
  where archived_at is null;

-- ---------------------------------------------------------------------------
-- Teams
-- ---------------------------------------------------------------------------
create table if not exists public.teams (
  id            uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  name          text not null,
  tag           text,
  leader_id     uuid not null,                     -- soft ref -> identity.users
  leader_name   text,                              -- snapshot
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create unique index if not exists idx_teams_unique_name on public.teams (tournament_id, name);
create index if not exists idx_teams_tournament on public.teams (tournament_id);
create index if not exists idx_teams_leader on public.teams (leader_id);

create table if not exists public.team_members (
  id          uuid primary key default gen_random_uuid(),
  team_id     uuid not null references public.teams(id) on delete cascade,
  user_id     uuid not null,                       -- soft ref -> identity.users
  player_name text,                                -- snapshot
  member_role text not null default 'member' check (member_role in ('leader','member')),
  joined_at   timestamptz not null default now()
);

create unique index if not exists idx_team_members_unique on public.team_members (team_id, user_id);
create index if not exists idx_team_members_user on public.team_members (user_id);

create table if not exists public.team_invitations (
  id              uuid primary key default gen_random_uuid(),
  team_id         uuid not null references public.teams(id) on delete cascade,
  invited_user_id uuid not null,                   -- soft ref -> identity.users
  invited_email   text,                            -- snapshot
  invited_by      uuid not null,
  status          text not null default 'pending'
                  check (status in ('pending','accepted','rejected','cancelled')),
  created_at      timestamptz not null default now(),
  responded_at    timestamptz
);

create unique index if not exists idx_invites_unique
  on public.team_invitations (team_id, invited_user_id) where status = 'pending';
create index if not exists idx_invites_user on public.team_invitations (invited_user_id, status);

-- ---------------------------------------------------------------------------
-- Registrations
-- ---------------------------------------------------------------------------
create table if not exists public.tournament_registrations (
  id            uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  user_id       uuid not null,                     -- soft ref: solo player or captain
  team_id       uuid references public.teams(id) on delete cascade,
  player_name   text not null,                     -- snapshot (identity.users.full_name)
  player_email  text not null,                     -- snapshot (identity.users.email)
  status        text not null default 'pending_payment'
                check (status in ('pending_payment','under_review','confirmed','rejected','cancelled')),
  slot_no       integer,
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create unique index if not exists idx_reg_user_unique
  on public.tournament_registrations (tournament_id, user_id);
create index if not exists idx_reg_tournament on public.tournament_registrations (tournament_id, status);
create index if not exists idx_reg_user on public.tournament_registrations (user_id);
create unique index if not exists idx_reg_team_unique
  on public.tournament_registrations (team_id)
  where team_id is not null and status in ('pending_payment','under_review','confirmed');

-- ---------------------------------------------------------------------------
-- Match rooms (room codes are confidential: no public policy on this table)
-- ---------------------------------------------------------------------------
create table if not exists public.match_rooms (
  id            uuid primary key default gen_random_uuid(),
  tournament_id uuid not null unique references public.tournaments(id) on delete cascade,
  room_code     text,
  room_password text,
  instructions  text,
  published     boolean not null default false,
  published_at  timestamptz,
  updated_by    uuid,                              -- soft ref -> identity.users
  updated_at    timestamptz not null default now()
);

create table if not exists public.match_room_reveals (
  id             uuid primary key default gen_random_uuid(),
  tournament_id  uuid not null references public.tournaments(id) on delete cascade,
  user_id        uuid not null,
  revealed_at    timestamptz not null default now(),
  ip             text
);

create index if not exists idx_room_reveals on public.match_room_reveals (tournament_id, revealed_at desc);

-- ---------------------------------------------------------------------------
-- Results & leaderboard
-- ---------------------------------------------------------------------------
create table if not exists public.match_results (
  id               uuid primary key default gen_random_uuid(),
  tournament_id    uuid not null references public.tournaments(id) on delete cascade,
  registration_id  uuid not null references public.tournament_registrations(id) on delete cascade,
  team_id          uuid references public.teams(id) on delete set null,
  user_id          uuid,                           -- soft ref
  display_name     text not null,
  kills            integer not null default 0 check (kills >= 0),
  placement        integer not null default 0 check (placement >= 0),
  placement_points integer not null default 0 check (placement_points >= 0),
  total_points     integer not null default 0,
  screenshot_url   text,
  published        boolean not null default false,
  created_by       uuid,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create unique index if not exists idx_results_reg on public.match_results (registration_id);
create index if not exists idx_results_tournament on public.match_results (tournament_id, published);

create table if not exists public.leaderboard_entries (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null,                  -- soft ref
  tournament_id    uuid not null references public.tournaments(id) on delete cascade,
  result_id        uuid not null references public.match_results(id) on delete cascade,
  display_name     text not null,
  team_name        text,
  kills            integer not null default 0,
  placement_points integer not null default 0,
  total_points     integer not null default 0,
  period_day       date not null,
  recorded_at      timestamptz not null default now()
);

create unique index if not exists idx_lb_result_user on public.leaderboard_entries (result_id, user_id);
create index if not exists idx_lb_period on public.leaderboard_entries (period_day);
create index if not exists idx_lb_user on public.leaderboard_entries (user_id);
create index if not exists idx_lb_points on public.leaderboard_entries (total_points desc);

-- Public leaderboard without exposing user ids.
create or replace view public.public_leaderboard
with (security_invoker = true) as
  select e.display_name, e.team_name, e.kills, e.placement_points, e.total_points,
         e.period_day, t.title as tournament_title, t.slug as tournament_slug
  from public.leaderboard_entries e
  join public.tournaments t on t.id = e.tournament_id;

-- ---------------------------------------------------------------------------
-- State transitions (idempotent so edge functions can retry safely)
-- ---------------------------------------------------------------------------
create or replace function public.confirm_registration(
  p_registration_id uuid,
  p_payment_id      uuid default null
)
returns table (id uuid, status text, slot_no integer, already_processed boolean)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_reg  public.tournament_registrations%rowtype;
  v_slot integer;
begin
  select * into v_reg
  from public.tournament_registrations
  where tournament_registrations.id = p_registration_id
  for update;

  if not found then
    raise exception 'registration_not_found' using errcode = 'P0002';
  end if;

  if v_reg.status = 'confirmed' then
    return query select v_reg.id, v_reg.status, v_reg.slot_no, true;
    return;
  end if;

  if v_reg.status = 'cancelled' then
    raise exception 'registration_cancelled' using errcode = 'P0001';
  end if;

  select coalesce(max(r.slot_no), 0) + 1
    into v_slot
    from public.tournament_registrations r
   where r.tournament_id = v_reg.tournament_id
     and r.status = 'confirmed';

  update public.tournament_registrations
     set status = 'confirmed',
         slot_no = coalesce(slot_no, v_slot),
         updated_at = now()
   where tournament_registrations.id = v_reg.id;

  update public.tournaments t
     set status = 'full', updated_at = now()
   where t.id = v_reg.tournament_id
     and t.status = 'registration_open'
     and (select count(*) from public.tournament_registrations r
           where r.tournament_id = t.id and r.status = 'confirmed') >= t.max_slots;

  return query
    select r.id, r.status, r.slot_no, false
    from public.tournament_registrations r
    where r.id = p_registration_id;
end;
$$;

create or replace function public.reject_registration(
  p_registration_id uuid,
  p_note            text default null
)
returns table (id uuid, status text, already_processed boolean)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_reg public.tournament_registrations%rowtype;
begin
  select * into v_reg from public.tournament_registrations
  where tournament_registrations.id = p_registration_id for update;

  if not found then
    raise exception 'registration_not_found' using errcode = 'P0002';
  end if;

  if v_reg.status in ('rejected','cancelled') then
    return query select v_reg.id, v_reg.status, true;
    return;
  end if;

  update public.tournament_registrations
     set status = 'rejected',
         notes = coalesce(p_note, notes),
         updated_at = now()
   where tournament_registrations.id = v_reg.id;

  return query select r.id, r.status, false
  from public.tournament_registrations r where r.id = p_registration_id;
end;
$$;

-- True only for a confirmed participant of a published room. Used by the
-- room-credentials edge function before any secret leaves the database.
create or replace function public.can_see_room(p_user_id uuid, p_tournament_id uuid)
returns boolean
language sql
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.tournament_registrations r
    join public.match_rooms m on m.tournament_id = r.tournament_id
    where r.tournament_id = p_tournament_id
      and r.user_id = p_user_id
      and r.status = 'confirmed'
      and m.published
  );
$$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end;
$$;

drop trigger if exists trg_tournaments_touch on public.tournaments;
create trigger trg_tournaments_touch before update on public.tournaments
  for each row execute function public.touch_updated_at();

drop trigger if exists trg_teams_touch on public.teams;
create trigger trg_teams_touch before update on public.teams
  for each row execute function public.touch_updated_at();

drop trigger if exists trg_reg_touch on public.tournament_registrations;
create trigger trg_reg_touch before update on public.tournament_registrations
  for each row execute function public.touch_updated_at();

drop trigger if exists trg_results_touch on public.match_results;
create trigger trg_results_touch before update on public.match_results
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.tournaments              enable row level security;
alter table public.teams                    enable row level security;
alter table public.team_members             enable row level security;
alter table public.team_invitations         enable row level security;
alter table public.tournament_registrations enable row level security;
alter table public.match_rooms              enable row level security;
alter table public.match_room_reveals       enable row level security;
alter table public.match_results            enable row level security;
alter table public.leaderboard_entries      enable row level security;

-- Public catalogue: never drafts, never archived.
drop policy if exists tournaments_public_read on public.tournaments;
create policy tournaments_public_read on public.tournaments
  for select to anon, authenticated
  using (status <> 'draft' and archived_at is null);

drop policy if exists results_public_read on public.match_results;
create policy results_public_read on public.match_results
  for select to anon, authenticated
  using (published);

drop policy if exists leaderboard_public_read on public.leaderboard_entries;
create policy leaderboard_public_read on public.leaderboard_entries
  for select to anon, authenticated
  using (true);

-- Everything else: service_role only (no policies => no access for anon).
revoke all on public.teams, public.team_members, public.team_invitations,
  public.tournament_registrations, public.match_rooms, public.match_room_reveals
  from anon, authenticated;

grant execute on function public.confirm_registration(uuid, uuid) to service_role;
grant execute on function public.reject_registration(uuid, text) to service_role;
grant execute on function public.can_see_room(uuid, uuid) to service_role;
revoke all on function public.confirm_registration(uuid, uuid) from anon, authenticated;
revoke all on function public.reject_registration(uuid, text) from anon, authenticated;
revoke all on function public.can_see_room(uuid, uuid) from anon, authenticated;

commit;
