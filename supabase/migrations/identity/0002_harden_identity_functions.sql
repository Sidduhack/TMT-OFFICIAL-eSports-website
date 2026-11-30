-- TMT OFFICIAL — identity security hardening.
-- Apply after 0001_init.sql on the identity project.
-- SECURITY DEFINER session RPCs must be callable only by the trusted server key.

begin;

revoke execute on function public.create_session(text, uuid, timestamptz, text, text)
  from public, anon, authenticated;
revoke execute on function public.session_user(text)
  from public, anon, authenticated;

grant execute on function public.create_session(text, uuid, timestamptz, text, text)
  to service_role;
grant execute on function public.session_user(text)
  to service_role;

-- This trigger function only uses NEW and pg_catalog.now(); pinning its path
-- removes the mutable-search_path warning without changing trigger behaviour.
alter function public.touch_updated_at()
  set search_path = pg_catalog;
revoke execute on function public.touch_updated_at()
  from public, anon, authenticated;

commit;
