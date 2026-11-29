-- 0002_rpc.sql — read-path RPCs for the tournaments project.
--
-- Every function here replaces a raw SQLite statement that used to run against
-- D1. The SQL is unchanged in intent: joins that stay inside this project are
-- still joins. Anything owned by another project (user names, payments) is
-- deliberately NOT joined here — the app merges it with src/lib/supabase/merge.ts.
--
-- All functions are SECURITY DEFINER with a pinned search_path because the app
-- calls them with the service-role key and nothing else may reach them.

-- ---------------------------------------------------------------- tournaments

create or replace function public.tmt_list_tournaments(
  p_statuses text[] default null,
  p_mode text default null,
  p_featured boolean default false,
  p_include_archived boolean default false,
  p_search text default null,
  p_order text default 'default',
  p_limit integer default 60
) returns setof jsonb
language sql
stable
security definer
set search_path = public
as $$
  with base as (
    select t.*,
      (select count(*) from public.tournament_registrations r
        where r.tournament_id = t.id and r.status = 'confirmed') as confirmed_count,
      (select count(*) from public.tournament_registrations r
        where r.tournament_id = t.id and r.status in ('pending_payment', 'under_review')) as pending_count
    from public.tournaments t
    where (p_include_archived or t.archived_at is null)
      and (p_statuses is null or t.status = any(p_statuses))
      and (p_mode is null or t.game_mode = p_mode)
      and (not p_featured or t.is_featured)
      and (
        p_search is null
        or t.title ilike '%' || p_search || '%'
        or t.description ilike '%' || p_search || '%'
        or coalesce(t.map_selection, '') ilike '%' || p_search || '%'
      )
  )
  select to_jsonb(b)
  from base b
  order by
    case when p_order = 'default' then
      case b.status
        when 'live' then 0 when 'registration_open' then 1 when 'upcoming' then 2
        when 'full' then 3 when 'completed' then 4 else 5
      end
    end asc,
    case when p_order = 'prize' then b.prize_pool end desc,
    case when p_order = 'newest' then b.created_at end desc,
    b.match_date asc, b.match_time asc
  limit greatest(coalesce(p_limit, 60), 1);
$$;

create or replace function public.tmt_tournament(p_key text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(b)
  from (
    select t.*,
      (select count(*) from public.tournament_registrations r
        where r.tournament_id = t.id and r.status = 'confirmed') as confirmed_count,
      (select count(*) from public.tournament_registrations r
        where r.tournament_id = t.id and r.status in ('pending_payment', 'under_review')) as pending_count
    from public.tournaments t
    where t.slug = p_key or t.id::text = p_key
    limit 1
  ) b;
$$;

create or replace function public.tmt_tournament_by_id(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(b)
  from (
    select t.*,
      (select count(*) from public.tournament_registrations r
        where r.tournament_id = t.id and r.status = 'confirmed') as confirmed_count,
      (select count(*) from public.tournament_registrations r
        where r.tournament_id = t.id and r.status in ('pending_payment', 'under_review')) as pending_count
    from public.tournaments t
    where t.id = p_id
    limit 1
  ) b;
$$;

/** Confirmed/pending counts plus capacity, for slot meters that do not need the row. */
create or replace function public.tmt_tournament_counts(p_tournament uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'confirmed_count', (select count(*) from public.tournament_registrations r
      where r.tournament_id = p_tournament and r.status = 'confirmed'),
    'pending_count', (select count(*) from public.tournament_registrations r
      where r.tournament_id = p_tournament and r.status in ('pending_payment', 'under_review')),
    'max_slots', (select coalesce(t.max_slots, 0) from public.tournaments t where t.id = p_tournament),
    'room_ready', (select count(*) from public.match_rooms mr
      where mr.tournament_id = p_tournament and mr.published)
  );
$$;

/** Storefront counters. Player count lives in the identity project. */
create or replace function public.tmt_platform_stats()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'teams', (select count(*) from public.teams),
    'tournaments', (select count(*) from public.tournaments where archived_at is null),
    'active_tournaments', (select count(*) from public.tournaments
      where status in ('live', 'registration_open', 'upcoming', 'full') and archived_at is null),
    'completed_matches', (select count(*) from public.tournaments where status = 'completed'),
    'prize_pool', (select coalesce(sum(prize_pool), 0) from public.tournaments where status <> 'cancelled')
  );
$$;

-- --------------------------------------------------------------- registrations

/** Roster for the admin tournament page; user details are merged in from identity. */
create or replace function public.tmt_participants(p_tournament uuid)
returns setof jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(x)
  from (
    select r.id as registration_id,
           r.status, r.slot_no, r.created_at, r.team_id, r.user_id,
           r.player_name, r.player_email, r.notes,
           tm.name as team_name, tm.tag as team_tag,
           (select count(*) from public.team_members m where m.team_id = r.team_id) as member_count
    from public.tournament_registrations r
    left join public.teams tm on tm.id = r.team_id
    where r.tournament_id = p_tournament
    order by
      case r.status
        when 'confirmed' then 0 when 'under_review' then 1 when 'pending_payment' then 2 else 3
      end,
      r.slot_no is null, r.slot_no asc, r.created_at asc
  ) x;
$$;

/** The caller's registration, whether held directly or through their team. */
create or replace function public.tmt_my_registration(p_tournament uuid, p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(x)
  from (
    select r.*
    from public.tournament_registrations r
    where r.tournament_id = p_tournament
      and (
        r.user_id = p_user
        or r.team_id in (select m.team_id from public.team_members m where m.user_id = p_user)
      )
    order by case r.status
      when 'confirmed' then 0 when 'under_review' then 1 when 'pending_payment' then 2 else 3
    end
    limit 1
  ) x;
$$;

/** Confirmed registration only — the gate in front of room credentials. */
create or replace function public.tmt_confirmed_registration(p_tournament uuid, p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(x)
  from (
    select r.*,
           (r.user_id <> p_user and r.team_id is not null) as via_team
    from public.tournament_registrations r
    where r.tournament_id = p_tournament
      and r.status = 'confirmed'
      and (
        r.user_id = p_user
        or r.team_id in (select m.team_id from public.team_members m where m.user_id = p_user)
      )
    limit 1
  ) x;
$$;

/** Player dashboard rows. Latest payment status is merged in from the payments project. */
create or replace function public.tmt_my_registrations(p_user uuid)
returns setof jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(x)
  from (
    select r.*,
           t.title, t.slug, t.match_date, t.match_time, t.game_mode, t.entry_fee,
           t.status as tournament_status, t.max_slots,
           (select count(*) from public.tournament_registrations c
             where c.tournament_id = t.id and c.status = 'confirmed') as confirmed_count,
           tm.name as team_name,
           (select count(*) from public.match_rooms mr
             where mr.tournament_id = t.id and mr.published) as room_ready
    from public.tournament_registrations r
    join public.tournaments t on t.id = r.tournament_id
    left join public.teams tm on tm.id = r.team_id
    where r.user_id = p_user
      or r.team_id in (select m.team_id from public.team_members m where m.user_id = p_user)
    order by t.match_date desc, t.match_time desc
  ) x;
$$;

create or replace function public.tmt_room(p_tournament uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(x) from (
    select * from public.match_rooms where tournament_id = p_tournament limit 1
  ) x;
$$;

-- ---------------------------------------------------------------------- teams

create or replace function public.tmt_team_members(p_team uuid)
returns setof jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(x)
  from (
    select m.id, m.user_id, m.member_role, m.joined_at, m.player_name
    from public.team_members m
    where m.team_id = p_team
    order by (m.member_role = 'leader') desc, m.joined_at asc
  ) x;
$$;

create or replace function public.tmt_team_context(p_tournament uuid, p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with mine as (
    select tm.*
    from public.teams tm
    where tm.tournament_id = p_tournament
      and (
        tm.leader_id = p_user
        or exists (select 1 from public.team_members m
                    where m.team_id = tm.id and m.user_id = p_user)
      )
    limit 1
  )
  select case when not exists (select 1 from mine) then null else jsonb_build_object(
    'team', (select to_jsonb(mine) from mine),
    'members', coalesce((
      select jsonb_agg(to_jsonb(m) order by (m.member_role = 'leader') desc, m.joined_at asc)
      from public.team_members m where m.team_id = (select id from mine)
    ), '[]'::jsonb),
    'registration', (
      select to_jsonb(r) from public.tournament_registrations r
      where r.team_id = (select id from mine) limit 1
    ),
    'is_leader', (select leader_id = p_user from mine)
  ) end;
$$;

create or replace function public.tmt_my_teams(p_user uuid)
returns setof jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'team', to_jsonb(tm),
    'tournament_id', t.id,
    'tournament_title', t.title,
    'tournament_slug', t.slug,
    'match_date', t.match_date,
    'game_mode', t.game_mode,
    'tournament_status', t.status,
    'member_count', (select count(*) from public.team_members m2 where m2.team_id = tm.id),
    'registration_status', (select r.status from public.tournament_registrations r where r.team_id = tm.id limit 1),
    'is_leader', (tm.leader_id = p_user)
  )
  from public.teams tm
  join public.tournaments t on t.id = tm.tournament_id
  where tm.leader_id = p_user
     or exists (select 1 from public.team_members m where m.team_id = tm.id and m.user_id = p_user)
  order by t.match_date desc
  limit 30;
$$;

create or replace function public.tmt_invitations(p_user uuid)
returns setof jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', i.id,
    'team_id', i.team_id,
    'status', i.status,
    'created_at', i.created_at,
    'responded_at', i.responded_at,
    'invited_user_id', i.invited_user_id,
    'invited_email', i.invited_email,
    'team_name', tm.name,
    'tournament_id', t.id,
    'tournament_title', t.title,
    'tournament_slug', t.slug,
    'game_mode', t.game_mode,
    'direction', case when i.invited_user_id = p_user then 'incoming' else 'outgoing' end
  )
  from public.team_invitations i
  join public.teams tm on tm.id = i.team_id
  join public.tournaments t on t.id = tm.tournament_id
  where i.invited_user_id = p_user
     or exists (select 1 from public.teams own where own.id = i.team_id and own.leader_id = p_user)
  order by case when i.status = 'pending' then 0 else 1 end, i.created_at desc
  limit 40;
$$;

create or replace function public.tmt_team_pending_invites(p_team uuid)
returns setof jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', i.id,
    'invited_user_id', i.invited_user_id,
    'invited_email', i.invited_email,
    'created_at', i.created_at
  )
  from public.team_invitations i
  where i.team_id = p_team and i.status = 'pending'
  order by i.created_at desc;
$$;

-- ------------------------------------------------------------------- results

create or replace function public.tmt_leaderboard(
  p_since date default null,
  p_until date default null,
  p_limit integer default 25
) returns setof jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'user_id', le.user_id,
    'name', (array_agg(le.display_name order by le.recorded_at desc))[1],
    'team_name', (array_agg(le.team_name order by le.recorded_at desc))[1],
    'points', sum(le.total_points),
    'kills', sum(le.kills),
    'events', count(distinct le.tournament_id),
    'best_placement', min(case when mr.placement > 0 then mr.placement end)
  )
  from public.leaderboard_entries le
  left join public.match_results mr on mr.id = le.result_id
  where (p_since is null or le.period_day >= p_since)
    and (p_until is null or le.period_day <= p_until)
  group by le.user_id
  order by sum(le.total_points) desc, sum(le.kills) desc, count(distinct le.tournament_id) desc
  limit greatest(coalesce(p_limit, 25), 1);
$$;

create or replace function public.tmt_recent_results(p_limit integer default 8)
returns setof jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', mr.id, 'tournament_id', mr.tournament_id, 'registration_id', mr.registration_id,
    'team_id', mr.team_id, 'user_id', mr.user_id, 'display_name', mr.display_name,
    'kills', mr.kills, 'placement', mr.placement, 'placement_points', mr.placement_points,
    'total_points', mr.total_points, 'screenshot_url', mr.screenshot_url,
    'published', mr.published, 'created_at', mr.created_at, 'updated_at', mr.updated_at,
    'tournament_title', t.title, 'tournament_slug', t.slug,
    'match_date', t.match_date, 'game_mode', t.game_mode
  )
  from public.match_results mr
  join public.tournaments t on t.id = mr.tournament_id
  where mr.published
  order by t.match_date desc, mr.total_points desc
  limit greatest(coalesce(p_limit, 8), 1);
$$;

create or replace function public.tmt_results(p_tournament uuid, p_published_only boolean default false)
returns setof jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(mr)
  from public.match_results mr
  where mr.tournament_id = p_tournament
    and (not p_published_only or mr.published)
  order by mr.total_points desc, mr.kills desc;
$$;

/** A player's own results, including rows logged against their team. */
create or replace function public.tmt_player_results(p_user uuid)
returns setof jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', mr.id, 'tournament_id', mr.tournament_id, 'registration_id', mr.registration_id,
    'team_id', mr.team_id, 'user_id', mr.user_id, 'display_name', mr.display_name,
    'kills', mr.kills, 'placement', mr.placement, 'placement_points', mr.placement_points,
    'total_points', mr.total_points, 'screenshot_url', mr.screenshot_url,
    'published', mr.published, 'created_at', mr.created_at, 'updated_at', mr.updated_at,
    'tournament_title', t.title, 'match_date', t.match_date, 'game_mode', t.game_mode
  )
  from public.match_results mr
  join public.tournaments t on t.id = mr.tournament_id
  where mr.published
    and (
      mr.user_id = p_user
      or exists (select 1 from public.team_members m
                  where m.team_id = mr.team_id and m.user_id = p_user)
    )
  order by t.match_date desc;
$$;

grant execute on all functions in schema public to service_role;
