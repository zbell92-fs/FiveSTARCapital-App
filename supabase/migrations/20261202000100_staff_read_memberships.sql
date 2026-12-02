-- Staff can see who works for which company in which role (needed to pick a salesperson or PM).
-- Subcontractor and client portal logins still only see their own memberships.
create policy memberships_staff_read on memberships for select using (is_staff());

-- Logged-in users need the id/number counters to create rows (e.g. project numbers). Row-level security
-- still decides which rows they may insert.
grant usage, select on all sequences in schema public to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
