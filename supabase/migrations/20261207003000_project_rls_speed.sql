-- Speed: the projects list (one request embedding quotes, lines, change orders, payments, subs...) was hitting the
-- 8-second statement timeout again (Dec 11). Two causes, same as 20261207002400:
-- 1. Read policies called can_see_project() / can_see_client() once PER ROW (each a security-definer lookup).
-- 2. FOR ALL write policies (can_edit_project per row) also apply to SELECT, so every read paid for them too.
-- Fix: set-based helpers (one query per statement, same rules as can_see_project / can_see_client), and write
-- policies split into INSERT / UPDATE / DELETE so reads only check the read policy.

-- Same rules as can_see_project(), for all projects at once.
create or replace function public.visible_project_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  with me as (select public.uid() as u)
  select p.id from projects p, me
   where p.company_id in (select m.company_id from memberships m where m.profile_id = me.u
                            and m.role in ('admin', 'owner_overview', 'office_support', 'receptionist', 'pm'))
      or p.salesperson_id = me.u or p.pm_id = me.u
      or p.client_id in (select c.id from clients c where c.portal_profile_id = me.u)
      or p.id in (select sc.project_id from sub_contracts sc join subcontractors s on s.id = sc.subcontractor_id where s.portal_profile_id = me.u)
$$;

-- Projects where the caller is the client (portal login).
create or replace function public.client_project_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select p.id from projects p join clients c on c.id = p.client_id where c.portal_profile_id = public.uid()
$$;

-- Same rules as can_see_client(), for all clients at once.
create or replace function public.visible_client_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select c.id from clients c where is_office() or c.created_by = public.uid() or c.portal_profile_id = public.uid()
  union
  select p.client_id from projects p where is_staff() and p.id in (select visible_project_ids())
  union
  select l.client_id from leads l where l.salesperson_id = public.uid() and l.client_id is not null
$$;

create or replace function public.visible_quote_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select q.id from quotes q where q.project_id in (select visible_project_ids())
$$;
create or replace function public.visible_co_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select c.id from change_orders c where c.project_id in (select visible_project_ids())
$$;

revoke all on function public.visible_project_ids() from public, anon;
revoke all on function public.client_project_ids() from public, anon;
revoke all on function public.visible_client_ids() from public, anon;
grant execute on function public.visible_project_ids() to authenticated;
grant execute on function public.client_project_ids() to authenticated;
grant execute on function public.visible_client_ids() to authenticated;

-- Split FOR ALL write policies on these tables into insert / update / delete (same expressions).
do $$
declare r record; v_check text;
begin
  for r in select * from pg_policies
            where schemaname = 'public' and cmd = 'ALL' and permissive = 'PERMISSIVE'
              and tablename in ('projects', 'change_orders', 'client_payments', 'design_contracts', 'payment_milestones',
                                'properties', 'quotes', 'sub_contracts', 'sub_milestones')
  loop
    v_check := coalesce(r.with_check, r.qual);
    execute format('drop policy %I on %I', r.policyname, r.tablename);
    execute format('create policy %I on %I for insert to %s with check (%s)', r.policyname || '_insert', r.tablename, array_to_string(r.roles, ','), v_check);
    execute format('create policy %I on %I for update to %s using (%s) with check (%s)', r.policyname || '_update', r.tablename, array_to_string(r.roles, ','), r.qual, v_check);
    execute format('create policy %I on %I for delete to %s using (%s)', r.policyname || '_delete', r.tablename, array_to_string(r.roles, ','), r.qual);
  end loop;
end $$;

-- Reads.
drop policy if exists projects_read on projects;
create policy projects_read on projects for select using (id in (select visible_project_ids()));

drop policy if exists co_read on change_orders;
create policy co_read on change_orders for select using (project_id in (select visible_project_ids()));

drop policy if exists sub_contracts_read on sub_contracts;
create policy sub_contracts_read on sub_contracts for select using (project_id in (select visible_project_ids()));

drop policy if exists quotes_read on quotes;
create policy quotes_read on quotes for select
  using (((select is_staff()) and project_id in (select visible_project_ids())) or project_id in (select client_project_ids()));

drop policy if exists client_payments_read on client_payments;
create policy client_payments_read on client_payments for select
  using (((select is_staff()) and project_id in (select visible_project_ids())) or project_id in (select client_project_ids()));

drop policy if exists payment_milestones_read on payment_milestones;
create policy payment_milestones_read on payment_milestones for select
  using (((select is_staff()) and project_id in (select visible_project_ids())) or project_id in (select client_project_ids()));

drop policy if exists design_read on design_contracts;
create policy design_read on design_contracts for select
  using (((select is_staff()) and project_id in (select visible_project_ids())) or designer_id = (select public.uid()));

drop policy if exists clients_read on clients;
create policy clients_read on clients for select using (id in (select visible_client_ids()));

drop policy if exists properties_read on properties;
create policy properties_read on properties for select using (client_id in (select visible_client_ids()));
