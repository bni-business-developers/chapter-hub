-- private bucket for member photos; only coordinators can read (via signed URLs)
insert into storage.buckets (id, name, public) values ('member-photos','member-photos', false) on conflict (id) do nothing;
drop policy if exists coord_read_photos on storage.objects;
create policy coord_read_photos on storage.objects for select to authenticated
  using (bucket_id = 'member-photos' and private.is_coordinator());
