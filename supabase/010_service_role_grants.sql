-- 010: server-side functions (request-code, send-outbox, the cloud jobs) run as service_role.
-- The project has the Data API auto-grant turned off, so grant it explicitly. service_role never reaches a browser.
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;
