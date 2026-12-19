-- chapter-hub (BNI Business Developers) – owned by hello@bnibusinessdevelopers.com.au
-- One database for the whole chapter: Visitor Host, lead gen, reports, chapter admin.
-- Security: every table has RLS on, nothing is granted to anon. Signed-in users only see data if their
-- email is in `coordinators` (checked by a security-definer function, so the policy can't recurse).
-- Scheduled jobs use the service role inside Edge Functions; that key never reaches a browser.

create extension if not exists citext;

-- ---------- people who can log in ----------
create table coordinators (
  email citext primary key,
  name text not null,
  role text not null default 'coordinator' check (role in ('owner','coordinator','viewer')),
  modules text[] not null default array['visitors'],      -- which sections they see: visitors, leads, reports, admin
  added_at timestamptz default now());

create or replace function public.is_coordinator() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from coordinators c where c.email = (auth.jwt()->>'email')::citext)
$$;
revoke all on function public.is_coordinator() from public, anon;
grant execute on function public.is_coordinator() to authenticated;

-- ---------- chapter ----------
create table members (
  id bigserial primary key, name text not null unique, nickname text, email citext, phone text,
  company text, specialty text, email_domain text generated always as (lower(split_part(email::text,'@',2))) stored,
  drink text, photo_url text, active boolean default true, joined_on date, left_on date,
  created_at timestamptz default now(), updated_at timestamptz default now());

create table meetings (
  meeting_date date primary key, venue text not null default 'The Mitcham Hotel', trybooking_session text,
  is_break boolean default false, attending int, notes text);

create table roster (
  meeting_date date references meetings on delete cascade, role text not null, member_name text not null,
  note text, primary key (meeting_date, role, member_name));

-- ---------- visitor host (guest CRM) ----------
create table guests (
  id bigserial primary key, name text not null, email citext, phone text, company text, profession text,
  stage text not null default 'Registered'
    check (stage in ('Registered','Welcomed','Booked','Attended','No-show','Follow-up','Interested','Applied','Joined','Not interested','Can''t join')),
  cant_join_reason text, priority boolean default false, notes text,
  created_at timestamptz default now(), updated_at timestamptz default now());
create unique index guests_email_uq on guests (email) where email is not null;
create unique index guests_name_noemail_uq on guests (name) where email is null;

create table registrations (
  id bigserial primary key, guest_id bigint not null references guests on delete cascade,
  meeting_date date not null references meetings, type text check (type in ('Visitor','Sub','Guest')),
  invited_by text, subbing_for text, booked boolean default false, drink text, dietary text, paid_by text,
  attended boolean, source text default 'BNI Connect', created_at timestamptz default now(),
  unique (guest_id, meeting_date));

create table followups (
  id bigserial primary key, guest_id bigint references guests on delete cascade, list_date date,
  called boolean default false, interested boolean default false, not_interested boolean default false,
  left_message boolean default false, note text, by_coordinator text, updated_at timestamptz default now(),
  unique (guest_id, list_date));

create table events (                       -- timeline: only evidenced entries, each with its source
  id bigserial primary key, guest_id bigint references guests on delete cascade, at timestamptz not null default now(),
  kind text not null, title text not null, detail text, by_who text, source text);

-- ---------- outgoing email (approval queue) ----------
create table templates (
  key text primary key, name text not null, subject text not null, body_html text not null,
  sends_when text, attach text, updated_by text, updated_at timestamptz default now());

create table outbox (                       -- nothing leaves unless status = 'released'
  id bigserial primary key, template_key text references templates, guest_id bigint references guests,
  meeting_date date, to_email citext not null, cc text, subject text not null, body_html text not null,
  attachment_path text,
  status text not null default 'waiting' check (status in ('waiting','approved','released','sent','failed','held')),
  approved_by text, approved_at timestamptz, sent_at timestamptz, error text, created_at timestamptz default now(),
  unique (template_key, to_email, meeting_date));

-- ---------- lead gen (prospecting; Spam Act 2003 compliant) ----------
create table leads (
  id bigserial primary key, business text not null, contact_name text, email citext, phone text, website text,
  suburb text, category text, source text not null,            -- where the published address was found (inferred consent)
  source_url text, status text not null default 'new'
    check (status in ('new','approved','invited','replied','registered','visited','joined','not interested','unsubscribed','bounced')),
  category_open boolean, notes text, created_at timestamptz default now(), updated_at timestamptz default now());
create unique index leads_email_uq on leads (email) where email is not null;

create table suppression (                  -- never email these again (unsubscribes, bounces, complaints)
  email citext primary key, reason text not null, added_at timestamptz default now());

-- ---------- reports ----------
create table report_snapshots (             -- monthly/weekly chapter numbers as pulled (never typed in)
  id bigserial primary key, period text not null, kind text not null, data jsonb not null,
  source text not null, pulled_at timestamptz default now(), unique (period, kind));

-- ---------- ops ----------
create table job_runs (
  id bigserial primary key, job text not null, started_at timestamptz default now(), finished_at timestamptz,
  ok boolean, summary text);

-- ---------- security ----------
do $$ declare t text; begin
  foreach t in array array['coordinators','members','meetings','roster','guests','registrations','followups','events',
                           'templates','outbox','leads','suppression','report_snapshots','job_runs'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format($p$create policy coord_all on %I for all to authenticated
                     using (public.is_coordinator()) with check (public.is_coordinator())$p$, t);
  end loop; end $$;
grant usage, select on all sequences in schema public to authenticated;

-- only owners change who can log in
create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from coordinators c where c.email = (auth.jwt()->>'email')::citext and c.role = 'owner')
$$;
revoke all on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated;
drop policy coord_all on coordinators;
create policy coord_read on coordinators for select to authenticated using (public.is_coordinator());
create policy owner_insert on coordinators for insert to authenticated with check (public.is_owner());
create policy owner_update on coordinators for update to authenticated using (public.is_owner()) with check (public.is_owner());
create policy owner_delete on coordinators for delete to authenticated using (public.is_owner());
