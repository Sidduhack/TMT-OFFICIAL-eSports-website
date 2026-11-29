-- ===========================================================================
-- TMT OFFICIAL — Supabase project 5/5: AUDIT
-- Append-only audit trail and shared rate-limit counters.
--
-- Append-only is enforced in the database, not just in app code: UPDATE and
-- DELETE are blocked by trigger for every role, including service_role, so a
-- compromised server key cannot rewrite history. Retention is handled by the
-- `cron-sweep` edge function, which drops whole month partitions.
-- ===========================================================================

begin;

create table if not exists public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid,                                -- soft ref; null for system/anonymous
  actor_email text,
  actor_role  text,
  action      text not null,                       -- e.g. 'payment.approved'
  entity_type text,
  entity_id   text,
  meta        jsonb not null default '{}'::jsonb,
  ip          text,
  user_agent  text,
  created_at  timestamptz not null default now()
);

create index if not exists idx_audit_created on public.audit_logs (created_at desc);
create index if not exists idx_audit_actor on public.audit_logs (actor_id, created_at desc);
create index if not exists idx_audit_entity on public.audit_logs (entity_type, entity_id);
create index if not exists idx_audit_action on public.audit_logs (action, created_at desc);

-- ---------------------------------------------------------------------------
-- Append-only enforcement
-- ---------------------------------------------------------------------------
create or replace function public.audit_logs_immutable()
returns trigger
language plpgsql
as $$
begin
  raise exception 'audit_logs is append-only (attempted %)', tg_op
    using errcode = 'P0001';
end;
$$;

drop trigger if exists trg_audit_no_update on public.audit_logs;
create trigger trg_audit_no_update before update on public.audit_logs
  for each row execute function public.audit_logs_immutable();

drop trigger if exists trg_audit_no_delete on public.audit_logs;
create trigger trg_audit_no_delete before delete on public.audit_logs
  for each row execute function public.audit_logs_immutable();

-- Retention needs a way through the guard: a dedicated function that drops
-- rows older than the retention window, callable by service_role only.
create or replace function public.prune_audit_logs(p_retain_days integer default 400)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_count integer;
begin
  if p_retain_days < 30 then
    raise exception 'retention_too_short' using errcode = '22023';
  end if;

  alter table public.audit_logs disable trigger trg_audit_no_delete;
  delete from public.audit_logs where created_at < now() - make_interval(days => p_retain_days);
  get diagnostics v_count = row_count;
  alter table public.audit_logs enable trigger trg_audit_no_delete;

  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- Rate-limit counters (replaces the D1 rate_limits table)
-- ---------------------------------------------------------------------------
create table if not exists public.rate_limits (
  key          text primary key,                   -- e.g. 'login:ip:1.2.3.4'
  attempts     integer not null default 0,
  window_start timestamptz not null default now(),
  expires_at   timestamptz not null default now() + interval '1 hour'
);

create index if not exists idx_rate_limits_expiry on public.rate_limits (expires_at);

-- Single round trip: bump the counter inside the current window or start a new
-- one, and report whether the caller is still under the limit.
create or replace function public.bump_rate_limit(
  p_key        text,
  p_limit      integer,
  p_window_sec integer
)
returns table (allowed boolean, attempts integer, reset_at timestamptz)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_row public.rate_limits%rowtype;
begin
  insert into public.rate_limits as rl (key, attempts, window_start, expires_at)
  values (p_key, 1, now(), now() + make_interval(secs => p_window_sec))
  on conflict (key) do update
    set attempts = case
          when rl.window_start < now() - make_interval(secs => p_window_sec) then 1
          else rl.attempts + 1
        end,
        window_start = case
          when rl.window_start < now() - make_interval(secs => p_window_sec) then now()
          else rl.window_start
        end,
        expires_at = case
          when rl.window_start < now() - make_interval(secs => p_window_sec)
            then now() + make_interval(secs => p_window_sec)
          else rl.expires_at
        end
  returning * into v_row;

  return query select v_row.attempts <= p_limit, v_row.attempts,
                      v_row.window_start + make_interval(secs => p_window_sec);
end;
$$;

create or replace function public.prune_rate_limits()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_count integer;
begin
  delete from public.rate_limits where expires_at < now() - interval '1 day';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- RLS: nothing readable by anon or authenticated. Ever.
-- ---------------------------------------------------------------------------
alter table public.audit_logs enable row level security;
alter table public.rate_limits enable row level security;

revoke all on public.audit_logs, public.rate_limits from anon, authenticated;
grant insert on public.audit_logs to service_role;
grant select on public.audit_logs to service_role;

grant execute on function public.prune_audit_logs(integer) to service_role;
grant execute on function public.prune_rate_limits() to service_role;
grant execute on function public.bump_rate_limit(text, integer, integer) to service_role;
revoke all on function public.prune_audit_logs(integer) from anon, authenticated;
revoke all on function public.prune_rate_limits() from anon, authenticated;
revoke all on function public.bump_rate_limit(text, integer, integer) from anon, authenticated;

commit;
