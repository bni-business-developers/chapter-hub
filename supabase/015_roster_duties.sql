-- 015 (Jose 27/12/2026): duty reminders for rostered members, "can't do it" swaps from the spare fill-in list,
-- and the new 4-person front-desk visitor host team (replaces Meet & Greet from 2027).

-- 1. Front desk replaces Meet & Greet
alter table roles_info add column if not exists slots int;
insert into roles_info (role, sort, time, icon, what, slots)
select 'Front desk visitor host', sort, '6:30am', icon,
  'Meet and greet every visitor, help them sign in, walk them to the room getting to know them, and introduce them to the member who''s the best fit for them to network with', 4
from roles_info where role = 'Meet & Greet' on conflict (role) do nothing;
delete from roles_info where role = 'Meet & Greet' and not exists (select 1 from roster where role = 'Meet & Greet');
update roles_info set sort = 99 where role = 'Meet & Greet';             -- kept only for the old Dec rosters
update roles_info set slots = coalesce(slots, case role when 'Set-up' then 3 when 'Coffee' then 2 when 'Mic duty' then 2
  when 'Visitor orientation' then 3 when 'Pack-up' then 3 end);

-- 2. Roster: who can't make it, who's covering
alter table roster add column if not exists status text not null default 'on',
  add column if not exists covering_for text, add column if not exists changed_by text, add column if not exists changed_at timestamptz;
do $$ begin alter table roster add constraint roster_status_chk check (status in ('on','cant')); exception when duplicate_object then null; end $$;

create table if not exists roster_spares (meeting_date date not null references meetings(meeting_date) on delete cascade,
  position int not null, member_name text not null, primary key (meeting_date, member_name));
alter table roster_spares enable row level security;
drop policy if exists coord_all on roster_spares;
create policy coord_all on roster_spares for all to authenticated using (private.is_coordinator()) with check (private.is_coordinator());
grant select, insert, update, delete on roster_spares to authenticated, service_role;

-- emails to members have no guest; remember who they're for
alter table outbox add column if not exists to_name text;

-- 3. Templates
insert into templates (key, name, subject, body_html, updated_by) values
('duty_reminder', 'Duty reminder – rostered member', 'Your role this Wednesday {{meeting_short}}: {{role}}', $h$
<p>Hi {{first}},</p>
<p>Thanks for helping out at BNI Business Developers this week. You're on <b>{{role}}</b> on Wednesday {{meeting_long}}. Please arrive by <b>{{time}}</b>.</p>
<p><b>What to do:</b> {{what}}.</p>
{{role_extra}}
<p>{{team_line}}</p>
<p><b>Can't make it?</b> Just reply to this email to let us know, and we'll ask the next person on the fill-in list to cover you.</p>
<p>Kind Regards,</p>
<p>Andrew Ottewill &amp; Jose Chavez<br>Visitor Host Team<br>BNI Business Developers</p>$h$, 'Claude (Jose 27/12)'),
('duty_cant_thanks', 'Duty – thanks for letting us know', 'Re: your role this Wednesday {{meeting_short}} – all sorted', $h$
<p>Hi {{first}},</p>
<p>Thanks for letting us know you can't make it on Wednesday {{meeting_long}}. We've emailed <b>{{replacement}}</b> to take over your {{role}} duty, so it's all covered.</p>
<p>Hope to see you next week.</p>
<p>Kind Regards,</p>
<p>Andrew Ottewill &amp; Jose Chavez<br>Visitor Host Team<br>BNI Business Developers</p>$h$, 'Claude (Jose 27/12)'),
('duty_cover', 'Duty – cover request to the next in line', 'Can you cover {{role}} this Wednesday {{meeting_short}}?', $h$
<p>Hi {{first}},</p>
<p>{{absent}} can't make it on Wednesday {{meeting_long}}, and you're next on the fill-in list, so we've put you on <b>{{role}}</b> in their place. Please arrive by <b>{{time}}</b>.</p>
<p><b>What to do:</b> {{what}}.</p>
{{role_extra}}
<p>{{team_line}}</p>
<p>Thank you – it makes a real difference to the morning. If you can't do it either, just reply and we'll ask the next person.</p>
<p>Kind Regards,</p>
<p>Andrew Ottewill &amp; Jose Chavez<br>Visitor Host Team<br>BNI Business Developers</p>$h$, 'Claude (Jose 27/12)')
on conflict (key) do update set subject = excluded.subject, body_html = excluded.body_html, name = excluded.name, updated_by = excluded.updated_by, updated_at = now();

-- front-desk explanation, added to that role's duty emails
alter table roles_info add column if not exists email_extra text;
update roles_info set email_extra = $h$<p><b>New for 2027 – the front desk team.</b> Four of us are at the front desk to give every visitor the best visitor host experience:</p>
<ul><li><b>Meet and greet</b> each visitor as they arrive and help them sign in.</li>
<li><b>Walk them to the room</b>, getting to know them as you go – their business, who they work with, who they would like to meet.</li>
<li><b>Connect them</b> with the member who is the best fit for them to network with, and introduce them before the meeting starts.</li></ul>$h$ where role = 'Front desk visitor host';

-- 4. Helpers (search_path decides public vs practice tables)
create or replace function private.fill(t text, j jsonb) returns text language plpgsql immutable as $$
declare k text; v text; begin for k, v in select * from jsonb_each_text(j) loop t := replace(t, '{{'||k||'}}', coalesce(v,'')); end loop; return t; end $$;

-- 5. Practice copies of the new tables
create table if not exists practice.roster (like public.roster including all);
create table if not exists practice.roster_spares (like public.roster_spares including all);
alter table practice.outbox add column if not exists to_name text;
do $$ begin
  alter table practice.roster add constraint roster_meeting_fk foreign key (meeting_date) references practice.meetings(meeting_date) on delete cascade;
  alter table practice.roster_spares add constraint spares_meeting_fk foreign key (meeting_date) references practice.meetings(meeting_date) on delete cascade;
exception when duplicate_object then null; end $$;
alter table practice.roster enable row level security; alter table practice.roster_spares enable row level security;
drop policy if exists coord_all on practice.roster; drop policy if exists coord_all on practice.roster_spares;
create policy coord_all on practice.roster for all to authenticated using (private.is_coordinator()) with check (private.is_coordinator());
create policy coord_all on practice.roster_spares for all to authenticated using (private.is_coordinator()) with check (private.is_coordinator());
grant select, insert, update, delete on practice.roster, practice.roster_spares to authenticated, service_role;

-- 6. Duty functions, created twice: public tables and practice tables (members, roles_info, templates always public)
do $outer$
declare sch text; body text := $f$
create or replace function SCH.duty_fill(p_meeting date, p_role text, p_member text) returns jsonb
language sql stable set search_path = SCH, public, extensions as $q$
  select jsonb_build_object('first', split_part(p_member, ' ', 1), 'role', ri.role, 'time', ri.time, 'what', ri.what,
    'role_extra', coalesce(ri.email_extra, ''),
    'meeting_long', to_char(p_meeting, 'FMDD FMMonth YYYY'), 'meeting_short', to_char(p_meeting, 'DD/MM'),
    'team_line', coalesce((select 'Also on ' || ri.role || ' with you: ' || string_agg(r.member_name, ', ' order by r.member_name) || '.'
       from roster r where r.meeting_date = p_meeting and r.role = p_role and r.status = 'on' and r.member_name <> p_member), ''))
  from roles_info ri where ri.role = p_role $q$;

create or replace function SCH.queue_duty_reminders(p_meeting date) returns int
language plpgsql set search_path = SCH, public, extensions as $q$
declare r record; x jsonb; t record; n int := 0;
begin
  if not (private.is_coordinator() or coalesce(auth.jwt()->>'role','') = 'service_role') then raise exception 'not allowed'; end if;
  select * into t from templates where key = 'duty_reminder';
  for r in select ro.role, ro.member_name, mb.email from roster ro join members mb on mb.name = ro.member_name
     where ro.meeting_date = p_meeting and ro.status = 'on' and mb.email is not null
       and not exists (select 1 from outbox o where o.meeting_date = p_meeting and o.to_email = mb.email and o.template_key in ('duty_reminder','duty_cover'))
  loop
    x := duty_fill(p_meeting, r.role, r.member_name);
    insert into outbox (template_key, meeting_date, to_email, to_name, subject, body_html, status)
    values ('duty_reminder', p_meeting, r.email, r.member_name, private.fill(t.subject, x), private.fill(t.body_html, x), 'waiting')
    on conflict do nothing;
    if found then n := n + 1; end if;
  end loop;
  return n;
end $q$;

create or replace function SCH.roster_cant(p_meeting date, p_role text, p_member text, p_replacement text default null, p_by text default null)
returns jsonb language plpgsql set search_path = SCH, public, extensions as $q$
declare rep text; x jsonb; t1 record; t2 record; e1 text; e2 text;
begin
  if not (private.is_coordinator() or coalesce(auth.jwt()->>'role','') = 'service_role') then raise exception 'not allowed'; end if;
  if not exists (select 1 from roster where meeting_date = p_meeting and role = p_role and member_name = p_member and status = 'on') then
    return jsonb_build_object('ok', false, 'reason', p_member || ' isn''t on ' || p_role || ' that week'); end if;
  rep := coalesce(nullif(p_replacement, ''), (select s.member_name from roster_spares s where s.meeting_date = p_meeting
           and not exists (select 1 from roster r where r.meeting_date = p_meeting and r.member_name = s.member_name)
         order by s.position limit 1));
  if rep is null then return jsonb_build_object('ok', false, 'reason', 'Nobody left on the fill-in list for that week. Pick someone with Swap.'); end if;
  if exists (select 1 from roster where meeting_date = p_meeting and member_name = rep and status = 'on') then
    return jsonb_build_object('ok', false, 'reason', rep || ' is already on a duty that week'); end if;

  update roster set status = 'cant', changed_by = p_by, changed_at = now() where meeting_date = p_meeting and role = p_role and member_name = p_member;
  insert into roster (meeting_date, role, member_name, status, covering_for, changed_by, changed_at)
  values (p_meeting, p_role, rep, 'on', p_member, p_by, now())
  on conflict (meeting_date, role, member_name) do update set status = 'on', covering_for = p_member, changed_by = p_by, changed_at = now();
  delete from roster_spares where meeting_date = p_meeting and member_name = rep;

  select email into e1 from members where name = p_member; select email into e2 from members where name = rep;
  -- the absent member's reminder is no longer needed if it hasn't gone yet
  delete from outbox where meeting_date = p_meeting and to_email = e1 and template_key = 'duty_reminder' and status in ('waiting','approved');
  select * into t1 from templates where key = 'duty_cant_thanks'; select * into t2 from templates where key = 'duty_cover';
  x := duty_fill(p_meeting, p_role, p_member) || jsonb_build_object('replacement', rep);
  if e1 is not null then insert into outbox (template_key, meeting_date, to_email, to_name, subject, body_html, status)
    values ('duty_cant_thanks', p_meeting, e1, p_member, private.fill(t1.subject, x), private.fill(t1.body_html, x), 'waiting') on conflict do nothing; end if;
  x := duty_fill(p_meeting, p_role, rep) || jsonb_build_object('absent', p_member);
  if e2 is not null then insert into outbox (template_key, meeting_date, to_email, to_name, subject, body_html, status)
    values ('duty_cover', p_meeting, e2, rep, private.fill(t2.subject, x), private.fill(t2.body_html, x), 'waiting') on conflict do nothing; end if;
  return jsonb_build_object('ok', true, 'replacement', rep);
end $q$;
grant execute on function SCH.duty_fill(date, text, text), SCH.queue_duty_reminders(date), SCH.roster_cant(date, text, text, text, text) to authenticated, service_role;
$f$;
begin
  foreach sch in array array['public', 'practice'] loop execute replace(body, 'SCH', sch); end loop;
end $outer$;

-- 7. Approvals list shows the member's name for member emails
do $$ declare sch text; def text; begin
  foreach sch in array array['public','practice'] loop
    def := pg_get_functiondef((sch || '.portal_state(date)')::regprocedure);
    if position('o.to_name' in def) = 0 then
      def := replace(def, $r$'person', coalesce(g.name, o.to_email::text)$r$, $r$'person', coalesce(g.name, o.to_name, o.to_email::text)$r$);
      execute def;
    end if;
  end loop; end $$;
notify pgrst, 'reload schema';

-- 8. The cloud job and practice function run as service_role: let it use the private helpers
grant usage on schema private to service_role;
grant execute on function private.is_coordinator(), private.fill(text, jsonb) to service_role;
grant execute on function private.fill(text, jsonb) to authenticated;
