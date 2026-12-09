-- Line tables: same access rules, checked once per query instead of once per line.
-- With the Jobber line items loaded (8,500 quote lines) the projects list timed out: every line ran can_see_project
-- (and the FOR ALL write policy ran can_edit_project on reads too). Security-definer functions can't be inlined,
-- so the read policies now test membership in a set computed once (hashed subplan), and write policies are
-- split into insert / update / delete so SELECT no longer evaluates them.

create or replace function public.visible_quote_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select q.id from quotes q where can_see_project(q.project_id)
$$;

create or replace function public.visible_co_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select c.id from change_orders c where can_see_project(c.project_id)
$$;

revoke all on function public.visible_quote_ids() from public, anon;
revoke all on function public.visible_co_ids() from public, anon;
grant execute on function public.visible_quote_ids() to authenticated;
grant execute on function public.visible_co_ids() to authenticated;

-- Reads
drop policy if exists quote_lines_read on quote_lines;
create policy quote_lines_read on quote_lines for select
  using ((select is_staff()) and quote_id in (select visible_quote_ids()));

drop policy if exists quote_sections_read on quote_sections;
create policy quote_sections_read on quote_sections for select
  using (quote_id in (select visible_quote_ids()));

drop policy if exists quote_exclusions_read on quote_exclusions;
create policy quote_exclusions_read on quote_exclusions for select
  using (quote_id in (select visible_quote_ids()));

drop policy if exists co_lines_read on change_order_lines;
create policy co_lines_read on change_order_lines for select
  using ((select is_staff()) and change_order_id in (select visible_co_ids()));

-- Writes: same checks as the old FOR ALL policies, minus SELECT.
do $$
declare
  t record;
begin
  for t in select * from (values
    ('quote_lines', 'quote_lines_write', '(select q.project_id from quotes q where q.id = quote_id)'),
    ('quote_sections', 'quote_sections_write', '(select q.project_id from quotes q where q.id = quote_id)'),
    ('quote_exclusions', 'quote_exclusions_write', '(select q.project_id from quotes q where q.id = quote_id)'),
    ('change_order_lines', 'co_lines_write', '(select c.project_id from change_orders c where c.id = change_order_id)'),
    ('sub_contract_lines', 'sub_contract_lines_write', '(select sc.project_id from sub_contracts sc where sc.id = sub_contract_id)')
  ) v(tbl, pol, pid) loop
    execute format('drop policy if exists %I on %I', t.pol, t.tbl);
    execute format('drop policy if exists %I on %I', t.pol || '_insert', t.tbl);
    execute format('drop policy if exists %I on %I', t.pol || '_update', t.tbl);
    execute format('drop policy if exists %I on %I', t.pol || '_delete', t.tbl);
    execute format('create policy %I on %I for insert with check (can_edit_project(%s))', t.pol || '_insert', t.tbl, t.pid);
    execute format('create policy %I on %I for update using (can_edit_project(%s)) with check (can_edit_project(%s))', t.pol || '_update', t.tbl, t.pid, t.pid);
    execute format('create policy %I on %I for delete using (can_edit_project(%s))', t.pol || '_delete', t.tbl, t.pid);
  end loop;
end $$;
