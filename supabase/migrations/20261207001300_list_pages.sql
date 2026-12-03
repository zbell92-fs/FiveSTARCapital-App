-- Menu list pages (app/src/Clients.tsx). The Schedule, Tasks and Invoices pages read their tables directly through row-level
-- security; the Clients page needs one cross-table read, scoped to ONE company, so the two competing companies stay separate.

-- company_clients(company): the clients this person may see (can_see_client) that belong to this company: a project or lead
-- in this company that the person can see, or (no projects or leads anywhere yet) created by someone who works for this
-- company. Each row carries that company's leads, quotes (PRICE only, never cost) and projects the person can see.
create or replace function public.company_clients(p_company uuid)
returns table (id uuid, name text, email text, phone text, city text, leads jsonb, quotes jsonb, projects jsonb)
language sql stable security definer set search_path = public as $$
  with me as (
    select public.uid() as uid,
           is_staff() and exists (select 1 from memberships m where m.profile_id = public.uid() and m.company_id = p_company) as ok,
           has_role(p_company, array['admin','owner_overview','office_support','receptionist']::app_role[]) as office
  ),
  vis_projects as (
    select p.* from projects p, me where me.ok and p.company_id = p_company and can_see_project(p.id)
  ),
  vis_leads as (
    select l.* from leads l, me where me.ok and l.company_id = p_company and (me.office or l.salesperson_id = me.uid)
  )
  select c.id, c.name, c.email, c.phone,
         coalesce((select pr.city from properties pr where pr.client_id = c.id and pr.city is not null order by pr.city limit 1), '') as city,
         coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'status', l.status, 'source', l.source, 'services', l.services_wanted,
                     'consult_at', l.consult_at, 'created_at', l.created_at, 'project_id', l.project_id,
                     'salesperson', (select full_name from profiles where profiles.id = l.salesperson_id)) order by l.created_at desc)
                   from vis_leads l where l.client_id = c.id), '[]'::jsonb) as leads,
         coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'project_id', q.project_id, 'project', p.name, 'kind', q.kind,
                     'status', q.status, 'version', q.version, 'sent_at', q.sent_at, 'created_at', q.created_at,
                     'price', (select coalesce(sum(round(l.quantity * l.unit_price)), 0)::bigint from quote_lines l
                                where l.quote_id = q.id and (not l.is_option or l.option_selected))) order by q.created_at desc)
                   from quotes q join vis_projects p on p.id = q.project_id where p.client_id = c.id and q.status <> 'superseded'), '[]'::jsonb) as quotes,
         coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'status', p.status, 'created_at', p.created_at,
                     'contract', project_contract(p.id),
                     'salesperson', (select full_name from profiles where profiles.id = p.salesperson_id),
                     'pm', (select full_name from profiles where profiles.id = p.pm_id)) order by p.created_at desc)
                   from vis_projects p where p.client_id = c.id), '[]'::jsonb) as projects
    from clients c, me
   where me.ok and can_see_client(c.id)
     and (exists (select 1 from vis_projects p where p.client_id = c.id)
          or exists (select 1 from vis_leads l where l.client_id = c.id)
          or (not exists (select 1 from projects p where p.client_id = c.id)
              and not exists (select 1 from leads l where l.client_id = c.id)
              and (c.created_by is null
                   or exists (select 1 from memberships m where m.profile_id = c.created_by and m.company_id = p_company))))
   order by c.name;
$$;
revoke all on function public.company_clients(uuid) from public, anon;
grant execute on function public.company_clients(uuid) to authenticated;
