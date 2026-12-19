-- throttle for the request-code function (service role only; no API access for anyone else)
create table if not exists login_requests (id bigserial primary key, email citext not null, at timestamptz not null default now());
create index if not exists login_requests_email_at on login_requests (email, at);
alter table login_requests enable row level security;
revoke all on login_requests from anon, authenticated;
