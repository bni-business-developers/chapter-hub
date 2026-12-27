-- 009: the chapter can never lock itself out – at least one owner must always remain.
create or replace function private.keep_an_owner() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from coordinators where role = 'owner') = 0 then
    raise exception 'At least one owner must remain';
  end if;
  return null;
end $$;
drop trigger if exists keep_an_owner on coordinators;
create constraint trigger keep_an_owner after delete or update on coordinators
  deferrable initially deferred for each row execute function private.keep_an_owner();
