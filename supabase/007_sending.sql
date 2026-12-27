-- 007: sending from hello@ (Microsoft Graph via the send-outbox Edge Function), with a safety switch.
-- send_mode: 'off'  = nothing leaves; released emails wait.
--            'test' = every released email goes ONLY to test_recipient (no CC), subject marked [TEST]; status becomes 'tested'.
--            'live' = emails go to the real people. Only an owner can change this, and only in the database.
create table if not exists hub_settings (
  id int primary key default 1 check (id = 1),
  send_mode text not null default 'test' check (send_mode in ('off','test','live')),
  test_recipient citext,
  updated_by text, updated_at timestamptz default now());
alter table hub_settings enable row level security;
revoke all on hub_settings from anon;
grant select on hub_settings to authenticated;
drop policy if exists coord_read on hub_settings;
create policy coord_read on hub_settings for select to authenticated using (private.is_coordinator());
-- no insert/update/delete policy for browsers: the mode is changed by an owner in SQL only.

-- test_recipient = the owner who is building it (Jose), taken from the coordinators table.
insert into hub_settings (id, send_mode, test_recipient, updated_by)
select 1, 'test', email, 'Claude (build)' from coordinators where name = 'Jose Chavez'
on conflict (id) do nothing;

-- new statuses: 'released' = approved and handed to the sender; 'tested' = sent to the test inbox only.
alter table outbox drop constraint if exists outbox_status_check;
alter table outbox add constraint outbox_status_check
  check (status in ('waiting','approved','released','sending','sent','tested','failed','held'));
alter table outbox add column if not exists released_by text;
alter table outbox add column if not exists released_at timestamptz;
alter table outbox add column if not exists test_sent_at timestamptz;
