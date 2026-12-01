-- Lock down every table: row-level security on everything, nothing for anonymous visitors,
-- and views that respect the caller's permissions. Tables without a policy below are
-- reachable only by the server (service role), never directly from the app.

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;

do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;

-- Views run with the caller's permissions (otherwise they would bypass row-level security).
alter view subcontractor_compliance set (security_invoker = true);
alter view change_order_totals set (security_invoker = true);
alter view project_client_ledger set (security_invoker = true);
alter view project_sub_ledger set (security_invoker = true);
alter view warranty_routing set (security_invoker = true);

-- Is the current user internal staff (any role other than subcontractor or client)?
create or replace function is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships m where m.profile_id = auth.uid()
                 and m.role not in ('subcontractor','client'))
$$;

create or replace function my_sub_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select id from subcontractors where portal_profile_id = auth.uid()
$$;

-- People
create policy profiles_read on profiles for select using (is_staff() or id = auth.uid());
create policy profiles_admin on profiles for all using (is_admin()) with check (is_admin());

-- Shared directories
create policy clients_staff on clients for select using (is_staff() or portal_profile_id = auth.uid());
create policy clients_write on clients for all using (is_staff()) with check (is_staff());
create policy properties_read on properties for select
  using (is_staff() or exists (select 1 from clients c where c.id = client_id and c.portal_profile_id = auth.uid()));
create policy properties_write on properties for all using (is_staff()) with check (is_staff());
create policy subs_read on subcontractors for select using (is_staff() or id in (select my_sub_ids()));
create policy subs_admin on subcontractors for all using (is_admin()) with check (is_admin());
create policy price_book_read on price_book_items for select using (is_staff());
create policy price_book_admin on price_book_items for all using (is_admin()) with check (is_admin());

-- Leads: office roles in that company, or the assigned salesperson
create policy leads_read on leads for select using (
  has_role(company_id, array['admin','owner_overview','office_support','receptionist']::app_role[])
  or salesperson_id = auth.uid());
create policy leads_write on leads for all using (
  has_role(company_id, array['admin','office_support','receptionist']::app_role[]) or salesperson_id = auth.uid())
  with check (has_role(company_id, array['admin','office_support','receptionist','salesperson']::app_role[]));

-- Everything that hangs off a project follows the project's rules.
do $$ declare t text; begin
  foreach t in array array['payment_milestones','permits','project_photos','daily_logs','issues',
                           'punch_items','receipts','warranty_tickets','client_payments'] loop
    execute format('create policy %I on %I for select using (can_see_project(project_id))', t || '_read', t);
    execute format('create policy %I on %I for all using (can_edit_project(project_id)) with check (can_edit_project(project_id))', t || '_write', t);
  end loop;
end $$;

-- Subs can add photos, daily logs and issues on projects they have a contract on.
create policy project_photos_sub on project_photos for insert with check (can_see_project(project_id));
create policy daily_logs_sub on daily_logs for insert with check (can_see_project(project_id));
create policy issues_sub on issues for insert with check (can_see_project(project_id));

-- Children of quotes / sub contracts / change orders / permits
create policy quote_sections_read on quote_sections for select
  using (can_see_project((select project_id from quotes q where q.id = quote_id)));
create policy quote_sections_write on quote_sections for all
  using (can_edit_project((select project_id from quotes q where q.id = quote_id)))
  with check (can_edit_project((select project_id from quotes q where q.id = quote_id)));
create policy quote_exclusions_read on quote_exclusions for select
  using (can_see_project((select project_id from quotes q where q.id = quote_id)));
create policy quote_exclusions_write on quote_exclusions for all
  using (can_edit_project((select project_id from quotes q where q.id = quote_id)))
  with check (can_edit_project((select project_id from quotes q where q.id = quote_id)));
create policy milestone_lines_read on milestone_lines for select
  using (can_see_project((select project_id from payment_milestones m where m.id = milestone_id)));
create policy milestone_lines_write on milestone_lines for all
  using (can_edit_project((select project_id from payment_milestones m where m.id = milestone_id)))
  with check (can_edit_project((select project_id from payment_milestones m where m.id = milestone_id)));

-- A sub sees only their own contract lines and milestones (no client prices live there).
create policy sub_contract_lines_read on sub_contract_lines for select using (exists (
  select 1 from sub_contracts sc where sc.id = sub_contract_id
  and (can_edit_project(sc.project_id) or is_staff() and can_see_project(sc.project_id) or sc.subcontractor_id in (select my_sub_ids()))));
create policy sub_contract_lines_write on sub_contract_lines for all
  using (can_edit_project((select project_id from sub_contracts sc where sc.id = sub_contract_id)))
  with check (can_edit_project((select project_id from sub_contracts sc where sc.id = sub_contract_id)));
create policy sub_milestones_read on sub_milestones for select using (exists (
  select 1 from sub_contracts sc where sc.id = sub_contract_id
  and (is_staff() and can_see_project(sc.project_id) or sc.subcontractor_id in (select my_sub_ids()))));
create policy sub_milestones_write on sub_milestones for all
  using (can_edit_project((select project_id from sub_contracts sc where sc.id = sub_contract_id)))
  with check (can_edit_project((select project_id from sub_contracts sc where sc.id = sub_contract_id)));
create policy co_signoffs_read on change_order_sub_signoffs for select using (
  subcontractor_id in (select my_sub_ids())
  or can_see_project((select project_id from change_orders c where c.id = change_order_id)) and is_staff());
create policy co_signoffs_write on change_order_sub_signoffs for all
  using (can_edit_project((select project_id from change_orders c where c.id = change_order_id)))
  with check (can_edit_project((select project_id from change_orders c where c.id = change_order_id)));
create policy inspections_read on inspections for select
  using (can_see_project((select project_id from permits p where p.id = permit_id)));
create policy inspections_write on inspections for all
  using (can_see_project((select project_id from permits p where p.id = permit_id)))
  with check (can_see_project((select project_id from permits p where p.id = permit_id)));

-- Signatures and the activity log: admins read everything; signers see their own.
create policy signatures_read on signatures for select using (is_admin() or signer_profile_id = auth.uid());
create policy activity_admin on activity_log for select using (is_admin());

-- Cost and price detail is staff-only. Client and sub portals read trimmed copies through
-- server functions (clients see prices, never costs; subs see costs, never client prices).
create or replace function is_project_client(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from projects p join clients c on c.id = p.client_id
                 where p.id = pid and c.portal_profile_id = auth.uid())
$$;

drop policy quote_lines_read on quote_lines;
create policy quote_lines_read on quote_lines for select
  using (is_staff() and can_see_project((select project_id from quotes q where q.id = quote_id)));
drop policy co_lines_read on change_order_lines;
create policy co_lines_read on change_order_lines for select
  using (is_staff() and can_see_project((select project_id from change_orders c where c.id = change_order_id)));
drop policy quotes_read on quotes;
create policy quotes_read on quotes for select using (is_staff() and can_see_project(project_id) or is_project_client(project_id));
drop policy payment_milestones_read on payment_milestones;
create policy payment_milestones_read on payment_milestones for select
  using (is_staff() and can_see_project(project_id) or is_project_client(project_id));
drop policy client_payments_read on client_payments;
create policy client_payments_read on client_payments for select
  using (is_staff() and can_see_project(project_id) or is_project_client(project_id));
drop policy receipts_read on receipts;
create policy receipts_read on receipts for select using (is_staff() and can_see_project(project_id));
