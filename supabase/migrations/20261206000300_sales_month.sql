-- Sales vs goal for one company and month, for the Reports page.
-- (sales_vs_goal is security_invoker and calls project_contract, which signed-in users can't execute.)
-- Office roles see every salesperson; anyone else sees only their own row.
create or replace function public.sales_month(p_company uuid, p_month date)
returns table (profile_id uuid, full_name text, goal bigint, sold bigint)
language sql stable security definer set search_path = public as $$
  select pr.id, pr.full_name,
         (select g.amount from sales_goals g where g.company_id = p_company and g.profile_id = pr.id and g.month = date_trunc('month', p_month)::date),
         coalesce((select sum(project_contract(p.id)) from projects p
                    where p.company_id = p_company and p.salesperson_id = pr.id
                      and p.sold_at >= date_trunc('month', p_month) and p.sold_at < date_trunc('month', p_month) + interval '1 month'), 0)::bigint
    from profiles pr
   where pr.active
     and exists (select 1 from memberships m where m.profile_id = pr.id and m.company_id = p_company and m.role = 'salesperson')
     and is_staff() and (is_office() or pr.id = public.uid())
$$;
revoke execute on function public.sales_month(uuid, date) from public, anon;
grant execute on function public.sales_month(uuid, date) to authenticated;
