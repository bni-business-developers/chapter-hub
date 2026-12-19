-- Security advisor fixes (19/12/2026)
create schema if not exists private;
grant usage on schema private to authenticated;
alter function public.is_coordinator() set schema private;   -- policies keep working (bound by id), no longer callable via the API
alter function public.is_owner() set schema private;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
create schema if not exists extensions;
alter extension citext set schema extensions;
-- citext moved to `extensions`: the access functions must see it
alter function private.is_coordinator() set search_path = public, extensions;
alter function private.is_owner() set search_path = public, extensions;
grant usage on schema extensions to authenticated;
