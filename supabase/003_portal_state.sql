-- portal_state(): everything the dashboard shows, in one call, in the shape app.js expects.
-- SECURITY INVOKER: it runs as the signed-in person, so RLS applies (non-coordinators get empty lists).
insert into meetings (meeting_date, venue, notes) values ('2027-02-03', 'The Mitcham Hotel', 'First meeting of 2027 (new Mitcham contract starts)')
  on conflict do nothing;
alter table members add column if not exists photo_path text;

create table if not exists roles_info (role text primary key, sort int, time text, icon text, what text);
alter table roles_info enable row level security;
revoke all on roles_info from anon;
grant select on roles_info to authenticated;
drop policy if exists coord_read on roles_info;
create policy coord_read on roles_info for select to authenticated using (private.is_coordinator());
insert into roles_info values
 ('Set-up',1,'6:00am','box','Name cards, banners, A-frame, sign-in table'),
 ('Meet & Greet',2,'6:30am','hand','Welcome visitors after sign-in and introduce them'),
 ('Coffee',3,'6:30am','cup','Meet the venue staff and hand out coffees by table'),
 ('Mic duty',4,'6:45am','mic','Test the mic and speaker, pass the mic, pack it away'),
 ('Visitor orientation',5,'8:20am','compass','Take visitors out after the meeting and ask about their experience'),
 ('Pack-up',6,'8:30am','pack','Name cards, tables, banners and A-frame')
on conflict (role) do update set sort=excluded.sort, time=excluded.time, icon=excluded.icon, what=excluded.what;

create or replace function public.portal_state(p_meeting date default null)
returns jsonb language plpgsql stable security invoker set search_path = public, extensions as $$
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
                'status', o.status, 'attachment', o.attachment_path) order by o.created_at)
               from outbox o left join templates t on t.key = o.template_key left join guests g on g.id = o.guest_id
               where o.status in ('waiting','approved','held')), '[]'),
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
revoke all on function public.portal_state(date) from public, anon;
grant execute on function public.portal_state(date) to authenticated;
