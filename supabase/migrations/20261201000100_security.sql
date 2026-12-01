-- Row-level security: each person only sees what their role needs.
-- Column-level hiding (e.g. costs for receptionists, clients and subs) is done
-- in the API layer and the client/sub portal views, not here.

create or replace function current_profile() returns uuid language sql stable as $$
  select auth.uid()
$$;

create or replace function has_role(company uuid, roles app_role[]) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships m
                 where m.profile_id = auth.uid() and m.company_id = company and m.role = any(roles))
$$;

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships m where m.profile_id = auth.uid() and m.role = 'admin')
$$;

-- Can the current user see this project?
create or replace function can_see_project(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from projects p
    where p.id = pid and (
      has_role(p.company_id, array['admin','owner_overview','office_support','receptionist']::app_role[])
      or (has_role(p.company_id, array['pm']::app_role[]))
      or p.salesperson_id = auth.uid()
      or p.pm_id = auth.uid()
      or exists (select 1 from clients c where c.id = p.client_id and c.portal_profile_id = auth.uid())
      or exists (select 1 from sub_contracts sc join subcontractors s on s.id = sc.subcontractor_id
                 where sc.project_id = p.id and s.portal_profile_id = auth.uid())
    ))
$$;

-- Can the current user edit this project (office, assigned salesperson or PM)?
create or replace function can_edit_project(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from projects p
    where p.id = pid and (
      has_role(p.company_id, array['admin','office_support','receptionist']::app_role[])
      or p.salesperson_id = auth.uid()
      or p.pm_id = auth.uid()
    ))
$$;

alter table companies enable row level security;
alter table projects enable row level security;
alter table quotes enable row level security;
alter table quote_lines enable row level security;
alter table change_orders enable row level security;
alter table change_order_lines enable row level security;
alter table sub_contracts enable row level security;
alter table payouts enable row level security;
alter table commission_settings enable row level security;
alter table memberships enable row level security;

create policy companies_read on companies for select
  using (exists (select 1 from memberships m where m.profile_id = auth.uid() and m.company_id = companies.id)
         or is_admin());

create policy projects_read on projects for select using (can_see_project(id));
create policy projects_write on projects for all
  using (can_edit_project(id)) with check (has_role(company_id, array['admin','office_support','receptionist','salesperson','pm']::app_role[]));

create policy quotes_read on quotes for select using (can_see_project(project_id));
create policy quotes_write on quotes for all using (can_edit_project(project_id)) with check (can_edit_project(project_id));

create policy quote_lines_read on quote_lines for select
  using (can_see_project((select project_id from quotes q where q.id = quote_id)));
create policy quote_lines_write on quote_lines for all
  using (can_edit_project((select project_id from quotes q where q.id = quote_id)))
  with check (can_edit_project((select project_id from quotes q where q.id = quote_id)));

create policy co_read on change_orders for select using (can_see_project(project_id));
create policy co_write on change_orders for all using (can_edit_project(project_id)) with check (can_edit_project(project_id));
create policy co_lines_read on change_order_lines for select
  using (can_see_project((select project_id from change_orders c where c.id = change_order_id)));
create policy co_lines_write on change_order_lines for all
  using (can_edit_project((select project_id from change_orders c where c.id = change_order_id)))
  with check (can_edit_project((select project_id from change_orders c where c.id = change_order_id)));

create policy sub_contracts_read on sub_contracts for select using (can_see_project(project_id));
create policy sub_contracts_write on sub_contracts for all using (can_edit_project(project_id)) with check (can_edit_project(project_id));

-- Payouts: admins see all; people see their own; PMs see sub payments on their jobs; subs see theirs.
create policy payouts_read on payouts for select using (
  is_admin()
  or payee_profile_id = auth.uid()
  or exists (select 1 from projects p where p.id = project_id and p.pm_id = auth.uid() and kind = 'sub_payment')
  or exists (select 1 from subcontractors s where s.id = payee_sub_id and s.portal_profile_id = auth.uid())
);
-- PMs can okay sub payments on their jobs; only admins (Shamarie, Tim) give final approval.
create policy payouts_pm_okay on payouts for update using (
  exists (select 1 from projects p where p.id = project_id and p.pm_id = auth.uid()) and kind = 'sub_payment'
) with check (status in ('awaiting_pm','awaiting_office'));
create policy payouts_admin on payouts for all using (is_admin()) with check (is_admin());

create policy commission_settings_read on commission_settings for select using (is_admin() or profile_id = auth.uid());
create policy commission_settings_admin on commission_settings for all using (is_admin()) with check (is_admin());

create policy memberships_read on memberships for select using (is_admin() or profile_id = auth.uid());
create policy memberships_admin on memberships for all using (is_admin()) with check (is_admin());
