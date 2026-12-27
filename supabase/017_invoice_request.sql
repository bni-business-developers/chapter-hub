-- 017 (Jose 27/12/2026): when a member pays for their visitor, email the chapter treasurer (Janine Wright) an invoice request:
-- who to invoice, for which meeting, how many visitors. Today it's started from the guest's page; once Adam grants inbox
-- access, the cloud job will start it from the member's email.

-- several emails of one kind to one person for one meeting (e.g. one invoice request per member) need a tie-breaker
do $$ declare sch text; begin foreach sch in array array['public','practice'] loop
  execute format('alter table %I.outbox add column if not exists dedupe text not null default %L', sch, '');
  execute format('alter table %I.outbox drop constraint if exists outbox_template_key_to_email_meeting_date_key', sch);
  execute format('drop index if exists %I.outbox_template_key_to_email_meeting_date_key', sch);
  begin execute format('alter table %I.outbox add constraint outbox_once unique (template_key, to_email, meeting_date, dedupe)', sch);
  exception when duplicate_table or duplicate_object then null; end;
end loop; end $$;

alter table hub_settings add column if not exists treasurer text not null default 'Janine Wright';
alter table hub_settings add column if not exists visitor_fee int not null default 45;

insert into templates (key, name, subject, body_html, updated_by) values
('invoice_request', 'Invoice request – treasurer', 'Invoice request: {{member}} – {{count_text}} on Wed {{meeting_short}}', $h$
<p>Hi {{first}},</p>
<p>{{member_first}} is paying for their visitor{{plural}} at our meeting on Wednesday {{meeting_long}}. Could you please send them an invoice?</p>
<table cellpadding="6" style="border-collapse:collapse">
<tr><td><b>Invoice to</b></td><td>{{member}}{{company_part}}<br>{{member_email}}</td></tr>
<tr><td><b>For</b></td><td>Visitor breakfast{{plural}} – BNI Business Developers, Wednesday {{meeting_long}}</td></tr>
<tr><td><b>How many</b></td><td>{{count}} × ${{fee}} = <b>${{total}}</b></td></tr>
<tr><td><b>Visitor{{plural}}</b></td><td>{{visitors}}</td></tr></table>
{{update_line}}
<p>Thank you!</p>
<p>Kind Regards,</p>
<p>Andrew Ottewill &amp; Jose Chavez<br>Visitor Host Team<br>BNI Business Developers</p>$h$, 'Claude (Jose 27/12)')
on conflict (key) do update set subject = excluded.subject, body_html = excluded.body_html, name = excluded.name, updated_at = now();

do $outer$ declare sch text; body text := $f$
create or replace function SCH.member_pays(p_meeting date, p_guest text, p_member text, p_by text default null)
returns jsonb language plpgsql set search_path = SCH, public, extensions as $q$
declare tr text; te text; me record; fee int; n int; names text; t record; x jsonb; prior int; ex bigint;
begin
  if not (coalesce(auth.jwt()->>'role','') = 'service_role' or private.is_coordinator()) then raise exception 'not allowed'; end if;
  select * into me from members where name = p_member;
  if me is null then return jsonb_build_object('ok', false, 'reason', p_member || ' isn''t a member'); end if;
  update registrations r set paid_by = p_member from guests g
   where g.id = r.guest_id and g.name = p_guest and r.meeting_date = p_meeting and r.type <> 'Sub';
  if not found then return jsonb_build_object('ok', false, 'reason', p_guest || ' isn''t registered as a visitor for that meeting'); end if;
  select h.treasurer, h.visitor_fee into tr, fee from hub_settings h limit 1;
  select email into te from members where name = tr;
  if te is null then return jsonb_build_object('ok', false, 'reason', 'No email for the treasurer (' || coalesce(tr,'not set') || ')'); end if;
  select count(*), string_agg(g.name, ', ' order by g.name) into n, names from registrations r join guests g on g.id = r.guest_id
   where r.meeting_date = p_meeting and r.paid_by = p_member and r.type <> 'Sub';
  select count(*) into prior from outbox where template_key = 'invoice_request' and meeting_date = p_meeting and to_email = te
     and dedupe like p_member || '%' and status in ('released','sending','sent','tested');
  select * into t from templates where key = 'invoice_request';
  x := jsonb_build_object('first', split_part(tr, ' ', 1), 'member', p_member, 'member_first', split_part(p_member, ' ', 1),
    'company_part', coalesce(' – ' || nullif(me.company, ''), ''), 'member_email', coalesce(me.email::text, ''),
    'meeting_long', to_char(p_meeting, 'FMDD FMMonth YYYY'), 'meeting_short', to_char(p_meeting, 'DD/MM'),
    'count', n, 'count_text', n || ' visitor' || case when n > 1 then 's' else '' end, 'plural', case when n > 1 then 's' else '' end,
    'fee', fee, 'total', n * fee, 'visitors', names,
    'update_line', case when prior > 0 then '<p><b>Update:</b> this replaces our earlier request for this meeting – it now covers ' || n || ' visitor' || case when n > 1 then 's' else '' end || '.</p>' else '' end);
  -- not released yet: refresh it; already gone: a new, updated request
  select id into ex from outbox where template_key = 'invoice_request' and meeting_date = p_meeting and to_email = te
     and dedupe like p_member || '%' and status in ('waiting','approved','held','failed') order by id desc limit 1;
  if ex is not null then
    update outbox set subject = private.fill(t.subject, x), body_html = private.fill(t.body_html, x), status = 'waiting' where id = ex;
  else
    insert into outbox (template_key, meeting_date, to_email, to_name, subject, body_html, status, dedupe)
    values ('invoice_request', p_meeting, te, tr, private.fill(t.subject, x), private.fill(t.body_html, x), 'waiting',
            p_member || case when prior > 0 then ' #' || (prior + 1) else '' end);
  end if;
  return jsonb_build_object('ok', true, 'count', n, 'treasurer', tr);
end $q$;
grant execute on function SCH.member_pays(date, text, text, text) to authenticated, service_role;
$f$;
begin foreach sch in array array['public','practice'] loop execute replace(body, 'SCH', sch); end loop; end $outer$;
notify pgrst, 'reload schema';
