-- ===========================================================================
-- TMT OFFICIAL — Supabase project 3/5: PAYMENTS
-- Manual UPI verification only. No gateway, no auto-confirmation.
--
-- CROSS-PROJECT RULE: registration_id / user_id / reviewed_by are soft
-- references. tournament_title + player_email are snapshotted onto the row so
-- the payment queue renders without touching the other two projects.
--
-- The approve path is a two-database saga driven by the `payment-verify` edge
-- function: approve here -> confirm_registration() in the tournaments project
-- -> on failure, revert this row to 'under_review'. tran_id makes retries safe.
-- ===========================================================================

begin;

create table if not exists public.payments (
  id               uuid primary key default gen_random_uuid(),
  registration_id  uuid not null,                  -- soft ref -> tournaments.tournament_registrations
  user_id          uuid not null,                  -- soft ref -> identity.users
  player_email     text not null,                  -- snapshot
  tournament_title text not null,                  -- snapshot
  tournament_slug  text,                           -- snapshot
  amount           integer not null check (amount >= 0),
  method           text not null default 'upi',
  reference        text not null,                  -- UPI/UTR the player typed
  proof_path       text,                           -- storage path inside 'payment-proofs'
  screenshot_url   text,                           -- legacy absolute URL
  status           text not null default 'pending'
                   check (status in ('pending','under_review','approved','rejected','refunded')),
  admin_note       text,
  reviewed_by      uuid,                           -- soft ref -> identity.users
  reviewed_at      timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists idx_payments_status on public.payments (status, created_at desc);
create index if not exists idx_payments_reg on public.payments (registration_id);
create index if not exists idx_payments_user on public.payments (user_id);

-- One live payment per registration: a rejected payment must not block the
-- player from uploading a fresh proof, so the constraint is partial.
create unique index if not exists idx_payments_active_reg
  on public.payments (registration_id)
  where status in ('pending','under_review','approved');

-- The same UTR cannot be claimed by two players at once. Once rejected, the
-- reference is released so the player can correct a typo.
create unique index if not exists idx_payments_active_reference
  on public.payments (upper(reference))
  where status in ('pending','under_review','approved');

-- One row per decision attempt, so a double-click or a retried function cannot
-- approve twice or notify the player twice.
create table if not exists public.payment_events (
  id           uuid primary key default gen_random_uuid(),
  payment_id   uuid not null references public.payments(id) on delete cascade,
  event        text not null check (event in ('submitted','reviewed','approved','rejected','refunded','reverted')),
  actor_id     uuid,
  note         text,
  tran_id      text unique,
  created_at   timestamptz not null default now()
);

create index if not exists idx_payment_events_payment on public.payment_events (payment_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Decision RPCs — idempotent on (payment_id, tran_id)
-- ---------------------------------------------------------------------------
create or replace function public.review_payment(
  p_payment_id uuid,
  p_decision   text,
  p_actor_id   uuid,
  p_note       text default null,
  p_tran_id    text default null
)
returns table (
  id           uuid,
  status       text,
  registration_id uuid,
  already_processed boolean
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_pay public.payments%rowtype;
  v_new text;
begin
  if p_decision not in ('approved','rejected') then
    raise exception 'invalid_decision' using errcode = '22023';
  end if;

  if p_tran_id is not null and exists (
    select 1 from public.payment_events e
    where e.tran_id = p_tran_id and e.event in ('approved','rejected')
  ) then
    select * into v_pay from public.payments where payments.id = p_payment_id;
    return query select v_pay.id, v_pay.status, v_pay.registration_id, true;
    return;
  end if;

  select * into v_pay from public.payments where payments.id = p_payment_id for update;
  if not found then
    raise exception 'payment_not_found' using errcode = 'P0002';
  end if;

  -- Already decided: do not flap an approved payment back to rejected.
  if v_pay.status in ('approved','refunded') and p_decision = 'rejected' then
    raise exception 'payment_already_settled' using errcode = 'P0001';
  end if;

  v_new := p_decision;
  update public.payments
     set status = v_new,
         admin_note = coalesce(p_note, admin_note),
         reviewed_by = p_actor_id,
         reviewed_at = now(),
         updated_at = now()
   where payments.id = p_payment_id;

  insert into public.payment_events (payment_id, event, actor_id, note, tran_id)
  values (p_payment_id, v_new, p_actor_id, p_note, p_tran_id);

  return query select p.id, p.status, p.registration_id, false
  from public.payments p where p.id = p_payment_id;
end;
$$;

-- Compensating action when the tournaments project refuses the confirmation.
create or replace function public.revert_payment(
  p_payment_id uuid,
  p_note       text default null,
  p_tran_id    text default null
)
returns table (id uuid, status text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.payments
     set status = 'under_review',
         admin_note = coalesce(p_note, admin_note),
         reviewed_at = null,
         updated_at = now()
   where payments.id = p_payment_id
     and status = 'approved';

  insert into public.payment_events (payment_id, event, note, tran_id)
  values (p_payment_id, 'reverted', p_note, p_tran_id);

  return query select p.id, p.status from public.payments p where p.id = p_payment_id;
end;
$$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end;
$$;

drop trigger if exists trg_payments_touch on public.payments;
create trigger trg_payments_touch before update on public.payments
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Storage: private bucket for proof screenshots (signed URLs only)
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payment-proofs', 'payment-proofs', false, 5242880,
        array['image/png','image/jpeg','image/webp'])
on conflict (id) do nothing;

-- No anon/authenticated policies: uploads use a signed URL minted by the
-- `upload-url` edge function, downloads use a short-lived signed URL minted
-- after an ownership check. service_role bypasses RLS.

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.payments       enable row level security;
alter table public.payment_events enable row level security;

revoke all on public.payments, public.payment_events from anon, authenticated;
grant execute on function public.review_payment(uuid, text, uuid, text, text) to service_role;
grant execute on function public.revert_payment(uuid, text, text) to service_role;
revoke all on function public.review_payment(uuid, text, uuid, text, text) from anon, authenticated;
revoke all on function public.revert_payment(uuid, text, text) from anon, authenticated;

commit;
