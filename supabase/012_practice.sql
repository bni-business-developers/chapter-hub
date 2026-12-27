-- 012: PRACTICE area. A copy of the visitor tables in schema "practice", filled only with dummy guests, so a coordinator can
-- role-play a whole week (registrations -> welcomes -> reminders -> meeting -> thank-yous -> follow-up calls) without touching
-- real guests. Emails from practice ALWAYS go only to the test inbox (send-outbox forces this), even after the chapter goes live.
-- Shared read-only from public: members, templates, roster, roles_info, coordinators, hub_settings.
create schema if not exists practice;
grant usage on schema practice to authenticated, service_role;
create table if not exists practice.meetings (like public.meetings including all);
alter table practice.meetings enable row level security;
grant select, insert, update, delete on practice.meetings to authenticated, service_role;
drop policy if exists coord_all on practice.meetings;
create policy coord_all on practice.meetings for all to authenticated using (private.is_coordinator()) with check (private.is_coordinator());
create table if not exists practice.guests (like public.guests including all);
alter table practice.guests enable row level security;
grant select, insert, update, delete on practice.guests to authenticated, service_role;
drop policy if exists coord_all on practice.guests;
create policy coord_all on practice.guests for all to authenticated using (private.is_coordinator()) with check (private.is_coordinator());
create table if not exists practice.registrations (like public.registrations including all);
alter table practice.registrations enable row level security;
grant select, insert, update, delete on practice.registrations to authenticated, service_role;
drop policy if exists coord_all on practice.registrations;
create policy coord_all on practice.registrations for all to authenticated using (private.is_coordinator()) with check (private.is_coordinator());
create table if not exists practice.followups (like public.followups including all);
alter table practice.followups enable row level security;
grant select, insert, update, delete on practice.followups to authenticated, service_role;
drop policy if exists coord_all on practice.followups;
create policy coord_all on practice.followups for all to authenticated using (private.is_coordinator()) with check (private.is_coordinator());
create table if not exists practice.events (like public.events including all);
alter table practice.events enable row level security;
grant select, insert, update, delete on practice.events to authenticated, service_role;
drop policy if exists coord_all on practice.events;
create policy coord_all on practice.events for all to authenticated using (private.is_coordinator()) with check (private.is_coordinator());
create table if not exists practice.outbox (like public.outbox including all);
alter table practice.outbox enable row level security;
grant select, insert, update, delete on practice.outbox to authenticated, service_role;
drop policy if exists coord_all on practice.outbox;
create policy coord_all on practice.outbox for all to authenticated using (private.is_coordinator()) with check (private.is_coordinator());
alter table practice.outbox drop constraint if exists outbox_status_check;
alter table practice.outbox add constraint outbox_status_check check (status in ('waiting','approved','released','sending','sent','tested','failed','held'));
grant usage, select on all sequences in schema public to authenticated, service_role;

-- extra emails for the after-meeting part of the week (wording from templates 03, 04 and 07)
insert into templates (key, name, subject, body_html, sends_when, updated_by) values
('booking_last_call', 'Booking reminder – last call', 'Re: BNI Business Developers - We can''t wait to meet you', $h$
<p>Hi {{first}},</p>
<p>We look forward to seeing you on Wednesday, {{meeting_long}}.</p>
<p>To confirm your visit on Wednesday, we need you to complete the try booking link in the previous email sent. I've brought it forward below.</p>
<p><b>Firstly</b>, please access the link below to reserve your seat and for your breakfast order:<br>
<a href="{{trybooking}}"><b>Confirm &amp; Place order here</b></a></p>
<p>We will need this completed by COB today.</p>
<p>Regards,</p>
<p>Andrew Ottewill &amp; Jose Chavez<br>Visitor Host Team</p><p>BNI Business Developers</p>$h$, 'Cloud job: Monday, for anyone still not booked', 'Claude (build)'),
('thank_you_visitor', 'Thank-you – visitor', 'Thanks for joining us this morning, {{first}}', $h$
<p>Hi {{first}},</p>
<p>Thanks for joining us at BNI Business Developers this morning. It was great to have you in the room, and thanks to {{inviter_first}} for bringing you along.</p>
<p>If you'd like an introduction to anyone you met today, just reply and I'll connect you.</p>
<p>You're welcome back any time. We meet every Wednesday, 6:45 am for a 7:00 am start, at The Mitcham Hotel, 556 Maroondah Highway, Mitcham.</p>
<p>Kind regards,<br>Andrew Ottewill &amp; Jose Chavez<br>BNI Business Developers</p>$h$, 'Wednesday after the meeting, visitors who attended', 'Claude (build)'),
('thank_you_sub', 'Thank-you – sub', 'Thanks for subbing in this morning', $h$
<p>Hi {{first}},</p>
<p>Thanks for subbing in for {{inviter_first}} this morning, we really appreciate it.</p>
<p>Hope you enjoyed the meeting. If you'd like an intro to anyone you met, just reply and I'll connect you.</p>
<p>You're welcome back any time.</p>
<p>Cheers,</p>
<p>Jose Chavez<br>Visitor Host Team<br>BNI Business Developers</p>$h$, 'Wednesday after the meeting, subs who attended', 'Claude (build)'),
('missed_you', 'We missed you', 'Sorry we missed you this morning, {{first}}', $h$
<p>Hi {{first}},</p>
<p>We were sorry to miss you at BNI Business Developers this morning. We hope everything is OK.</p>
<p>We'd love to have you along another week. We meet every Wednesday, 6:45 am for a 7:00 am start, at The Mitcham Hotel, 556 Maroondah Highway, Mitcham. You can book your seat and breakfast here: <a href="{{trybooking}}">Book your seat</a></p>
<p>Any questions, reply to this email or reach out to {{inviter_first}}.</p>
<p>Kind regards,<br>Andrew Ottewill &amp; Jose Chavez<br>BNI Business Developers</p>$h$, 'Wednesday after the meeting, registered but didn''t come', 'Claude (build)')
on conflict (key) do nothing;

create or replace function practice.portal_state(p_meeting date default null)
returns jsonb language plpgsql stable security invoker set search_path = practice, public, extensions as $$
declare
  m date; prev date; res jsonb; fu_from date;
  ddmm text := 'DD/MM';
begin
  if not private.is_coordinator() then return jsonb_build_object('denied', true); end if;
  m := coalesce(p_meeting, (select min(meeting_date) from meetings where meeting_date >= (now() at time zone 'Australia/Melbourne')::date and not is_break),
                (select max(meeting_date) from meetings));
  prev := (select max(meeting_date) from meetings where meeting_date < m and not is_break);
  fu_from := m - 56;

  with
  att as (select g.id, string_agg(to_char(r.meeting_date, ddmm), ', ' order by r.meeting_date) visited, max(r.meeting_date) last
          from guests g join registrations r on r.guest_id = g.id and r.attended group by g.id),
  reg as (select distinct on (g.id) g.id, r.meeting_date, r.invited_by, r.type from guests g join registrations r on r.guest_id = g.id
          order by g.id, r.meeting_date desc),
  gl as (select g.*, coalesce(att.visited, 'Registered ' || to_char(reg.meeting_date, ddmm)) visited, att.last, reg.invited_by inv,
                reg.type last_type, (g.cant_join_reason is null and g.stage not in ('Not interested','Can''t join')) can_join
         from guests g left join att on att.id = g.id left join reg on reg.id = g.id),
  wk as (select g.name, split_part(g.name,' ',1) first, g.email, g.company, g.profession category, r.type, r.invited_by,
                mb.email inviter_email, g.phone, r.booked, coalesce(r.drink,'') drink, r.subbing_for, r.paid_by,
                case when exists (select 1 from events e where e.guest_id = g.id and e.kind = 'email' and e.title ilike 'welcome%' and e.at > r.created_at - interval '14 days')
                     then 'sent' else 'pending' end welcome,
                case when r.type = 'Sub' then null else g.cant_join_reason is null end can_join
         from registrations r join guests g on g.id = r.guest_id left join members mb on mb.name = r.invited_by or mb.name = r.invited_by
         where r.meeting_date = m),
  mtg as (select meeting_date d from meetings where meeting_date <= m and not is_break order by meeting_date desc limit 8),
  weekly as (select d, count(*) filter (where r.type='Visitor' and coalesce(r.attended, true)) v, count(*) filter (where r.type='Sub' and coalesce(r.attended, true)) s
             from mtg left join registrations r on r.meeting_date = mtg.d group by d),
  rweeks as (select distinct meeting_date d from roster order by 1 desc limit 3),
  rpeople as (select ro.role, ro.meeting_date, array_agg(ro.member_name order by ro.member_name) ppl
              from roster ro where ro.meeting_date in (select d from rweeks) group by 1,2),
  rroles as (select ri.sort, ri.role, ri.time, ri.icon, ri.what,
                    (select count(distinct ppl::text) from rpeople p where p.role = ri.role) variants,
                    (select ppl from rpeople p where p.role = ri.role order by meeting_date limit 1) first_ppl,
                    (select jsonb_object_agg(p.meeting_date, p.ppl) from rpeople p where p.role = ri.role) weekly
             from roles_info ri where exists (select 1 from rpeople p where p.role = ri.role))
  select jsonb_build_object(
    'generated', to_char(now() at time zone 'Australia/Melbourne', 'YYYY-MM-DD'),
    'meeting', (select jsonb_build_object('date', meeting_date, 'label', to_char(meeting_date, 'Dy DD/MM/YYYY'),
                'venue', case when venue = 'The Mitcham Hotel' then jsonb_build_array('The Mitcham Hotel','556 Maroondah Highway, Mitcham VIC 3132') else jsonb_build_array(venue) end,
                'trybooking', 'https://www.trybooking.com/DRCNX', 'notes', notes, 'attending', attending) from meetings where meeting_date = m),
    'week', coalesce((select jsonb_agg(to_jsonb(wk) order by wk.type desc, wk.name) from wk), '[]'),
    'guests', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'company', coalesce(company,''), 'visited', visited, 'inv', coalesce(inv,'—'),
                'phone', coalesce(phone,''), 'email', coalesce(email::text,''), 'note', coalesce(cant_join_reason, notes, ''), 'stage', stage,
                'can_join', can_join, 'id', id) order by coalesce(last, '1900-01-01') desc, name) from gl), '[]'),
    'followups', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'company', coalesce(company,''), 'visited', visited, 'last', last,
                'inv', coalesce(inv,'—'), 'phone', coalesce(phone,''), 'email', coalesce(email::text,''), 'note', coalesce(notes,''),
                'prio', priority, 'new', last = prev, 'stage', stage, 'can_join', true, 'id', id) order by priority desc, last desc)
               from gl where can_join and last_type = 'Visitor' and stage in ('Follow-up','Interested','Applied') and last >= fu_from), '[]'),
    'log', coalesce((select jsonb_object_agg(name, evs) from (select g.name, jsonb_agg(jsonb_build_object('at', to_char(e.at at time zone 'Australia/Melbourne','YYYY-MM-DD"T"HH24:MI'),
                'kind', e.kind, 'title', e.title, 'by', coalesce(e.by_who,''), 'detail', coalesce(e.detail,''), 'src', coalesce(e.source,'')) order by e.at desc) evs
               from events e join guests g on g.id = e.guest_id group by g.name) x), '{}'),
    'weekly', coalesce((select jsonb_agg(jsonb_build_object('date', d, 'visitors', v, 'subs', s) order by d) from weekly), '[]'),
    'trend', jsonb_build_object('this_week', (select count(*) from wk),
               'last_week', (select count(*) from registrations where meeting_date = prev and coalesce(attended, true)),
               'last_label', to_char(prev, ddmm) || ' (' || (select count(*) from registrations where meeting_date = prev and type='Visitor' and coalesce(attended,true)) || ' visitors, '
                             || (select count(*) from registrations where meeting_date = prev and type='Sub' and coalesce(attended,true)) || ' subs)'),
    'approvals', coalesce((select jsonb_agg(jsonb_build_object('id', o.id::text, 'kind', coalesce(t.name, o.template_key), 'when', to_char(o.created_at at time zone 'Australia/Melbourne', 'Dy DD/MM, HH12:MIam'),
                'to', o.to_email, 'cc', coalesce(o.cc,''), 'subject', o.subject, 'person', coalesce(g.name, o.to_email::text), 'html', o.body_html,
                'status', o.status, 'error', coalesce(o.error,''), 'attachment', o.attachment_path) order by o.created_at)
               from outbox o left join templates t on t.key = o.template_key left join guests g on g.id = o.guest_id
               where o.status in ('waiting','approved','held','released','sending','failed')
                  or (o.status = 'tested' and o.test_sent_at > now() - interval '14 days')), '[]'),
    'send', (select jsonb_build_object('mode', h.send_mode, 'test_to', coalesce(c.name, '')) from hub_settings h left join coordinators c on c.email = h.test_recipient where h.id = 1),
    'coordinators', coalesce((select jsonb_agg(jsonb_build_object('email', email::text, 'name', name, 'role', role) order by role desc, name) from coordinators), '[]'),
    'fu', coalesce((select jsonb_object_agg(g.name, jsonb_build_object('called', f.called, 'interested', f.interested, 'not', f.not_interested, 'left', f.left_message, 'note', coalesce(f.note,''), 'by', coalesce(f.by_coordinator,'')))
               from followups f join guests g on g.id = f.guest_id where f.list_date = m), '{}'),
    'members', coalesce((select jsonb_object_agg(name, jsonb_build_object('name', name, 'email', coalesce(email::text,''), 'photo', coalesce(photo_path,''),
                'specialty', coalesce(specialty,''), 'company', coalesce(company,''))) from members where active), '{}'),
    'roster2', jsonb_build_object(
                'block', coalesce((select to_char(min(d), ddmm) || ' – ' || to_char(max(d), 'DD/MM/YYYY') from rweeks), ''),
                'weeks', coalesce((select jsonb_agg(d order by d) from rweeks), '[]'),
                'roles', coalesce((select jsonb_agg(case when variants = 1 then jsonb_build_object('role', role, 'time', time, 'icon', icon, 'what', what, 'people', to_jsonb(first_ppl))
                                                    else jsonb_build_object('role', role, 'time', time, 'icon', icon, 'what', what, 'weekly', weekly) end order by sort) from rroles), '[]'),
                'fill_in', '{}'::jsonb),
    'me', (select jsonb_build_object('email', email::text, 'name', name, 'role', role, 'modules', modules) from coordinators where email = (auth.jwt()->>'email')::citext)
  ) into res;

  -- needs attention (computed, never typed in)
  res := res || jsonb_build_object('attention', coalesce((
    select jsonb_agg(a) from (
      select jsonb_build_object('level','bad','title', (select count(*) from jsonb_array_elements(res->'week') w where not (w->>'booked')::boolean) || ' of '
                 || jsonb_array_length(res->'week') || ' guests haven’t booked', 'detail', 'Cut-off is COB Monday. Booking reminders go out from Approve & release.',
                 'action', 'Review reminders', 'go', 'approvals') a
       where exists (select 1 from jsonb_array_elements(res->'week') w where not (w->>'booked')::boolean)
      union all
      select jsonb_build_object('level','warn','title', w->>'name' || ' can’t join this chapter', 'detail', initcap(left(coalesce(g.cant_join_reason,''),1)) || substr(coalesce(g.cant_join_reason,''),2) || '. They can still visit.',
                 'action','Open profile','guest', w->>'name')
       from jsonb_array_elements(res->'week') w join guests g on g.name = w->>'name' where (w->>'can_join')::boolean is false
      union all
      select jsonb_build_object('level','info','title', jsonb_array_length(res->'followups') || ' people on the follow-up list', 'detail','Call them this week and tick off how it went.',
                 'action','Open follow-ups','go','followups') where jsonb_array_length(res->'followups') > 0
    ) z), '[]'::jsonb));
  return res;
end $$;

revoke all on function practice.portal_state(date) from public, anon;
grant execute on function practice.portal_state(date) to authenticated;

-- links between the practice tables (LIKE doesn't copy foreign keys; the practice function joins registrations -> guests)
alter table practice.registrations add constraint registrations_guest_fk foreign key (guest_id) references practice.guests(id) on delete cascade;
alter table practice.events add constraint events_guest_fk foreign key (guest_id) references practice.guests(id) on delete cascade;
alter table practice.followups add constraint followups_guest_fk foreign key (guest_id) references practice.guests(id) on delete cascade;
alter table practice.outbox add constraint outbox_guest_fk foreign key (guest_id) references practice.guests(id) on delete cascade;
alter table practice.registrations add constraint registrations_meeting_fk foreign key (meeting_date) references practice.meetings(meeting_date) on delete cascade;
notify pgrst, 'reload schema';
