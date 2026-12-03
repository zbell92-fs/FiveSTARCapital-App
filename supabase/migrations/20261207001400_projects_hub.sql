-- Projects hub: Estimates / Designs / Jobs / Change orders under Projects.
-- Salespeople see their own estimates and notes and client engagement; designers see their designs and notes;
-- PMs, office and admins see everything in the company. Visibility follows the same rules as RLS
-- (can_see_project / can_see_client / the designer on a design contract). No cost is returned.

-- ---------------------------------------------------------------- Project notes (quick notes on a project / quote)
create table if not exists project_notes (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  quote_id   uuid references quotes(id) on delete set null,
  body       text not null check (length(trim(body)) between 1 and 4000),
  created_by uuid references profiles(id) on update cascade default public.uid(),
  created_at timestamptz not null default now()
);
create index if not exists project_notes_project on project_notes (project_id, created_at desc);

-- Who can read and add notes on a project: staff who can see it, or the designer on its design contract.
create or replace function public.can_see_project_notes(p_project uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select (is_staff() and can_see_project(p_project))
      or exists (select 1 from design_contracts d where d.project_id = p_project and d.designer_id = public.uid());
$$;
revoke execute on function public.can_see_project_notes(uuid) from public, anon;
grant execute on function public.can_see_project_notes(uuid) to authenticated;

alter table project_notes enable row level security;
drop policy if exists project_notes_read on project_notes;
drop policy if exists project_notes_insert on project_notes;
create policy project_notes_read on project_notes for select using (can_see_project_notes(project_id));
create policy project_notes_insert on project_notes for insert
  with check (created_by = public.uid() and can_see_project_notes(project_id));
grant select, insert on project_notes to authenticated;   -- no update/delete: notes are a log

-- Latest notes for a project the caller may read: project notes, ops-meeting notes (staff on the job) and the lead's note.
create or replace function public.hub_notes(p_project uuid, p_limit int default 3) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(n) order by n.at desc), '[]'::jsonb)
    from (
      select * from (
        select 'note' as kind, pn.body, pn.created_at as at, pr.full_name as author
          from project_notes pn left join profiles pr on pr.id = pn.created_by
         where pn.project_id = p_project and can_see_project_notes(p_project)
        union all
        select 'meeting', mn.body, mn.created_at, pr.full_name
          from meeting_notes mn left join profiles pr on pr.id = mn.created_by
         where mn.project_id = p_project and is_staff() and can_see_project(p_project)
        union all
        select 'lead', l.notes, l.created_at, null
          from leads l join projects p on p.id = p_project
         where (l.project_id = p_project or l.id = p.lead_id) and nullif(trim(l.notes), '') is not null
           and is_staff() and can_see_project(p_project)
      ) x order by at desc limit greatest(p_limit, 1)
    ) n
$$;
revoke execute on function public.hub_notes(uuid, int) from public, anon, authenticated;

-- ---------------------------------------------------------------- Estimates board
-- Every install and design quote (not superseded) the caller can see in the company, with client engagement.
create or replace function public.estimates_board(p_company uuid)
returns table (quote_id uuid, project_id uuid, kind text, status text, version int, amount bigint,
               created_at timestamptz, sent_at timestamptz, client_signed_at timestamptz, countersigned_at timestamptz, age_days int,
               client text, phone text, project_name text, project_status text,
               salesperson_id uuid, salesperson text, pm text, lead_source text,
               last_called_at timestamptz, open_tasks int, next_task_due date,
               portal_opened_at timestamptz, sign_sent_at timestamptz, sign_expires_at timestamptz, sign_signed_at timestamptz,
               notes jsonb)
language sql stable security definer set search_path = public as $$
  select q.id, p.id, q.kind, q.status::text, q.version,
         (select coalesce(sum(round(l.quantity * l.unit_price)), 0) from quote_lines l
           where l.quote_id = q.id and (not l.is_option or l.option_selected))::bigint,
         q.created_at, q.sent_at, q.client_signed_at, q.countersigned_at,
         (current_date - coalesce(q.sent_at, q.created_at)::date)::int,
         c.name, case when can_see_client(c.id) then c.phone end, p.name, p.status::text,
         p.salesperson_id, sp.full_name, pm.full_name,
         (select l.source from leads l where l.project_id = p.id or l.id = p.lead_id order by l.created_at desc limit 1),
         (select qc.called_at from quote_calls qc where qc.quote_id = q.id),
         (select count(*) from tasks t where t.project_id = p.id and t.status = 'open')::int,
         (select min(t.due_date) from tasks t where t.project_id = p.id and t.status = 'open'),
         (select max(pl.last_opened_at) from portal_links pl where pl.project_id = p.id and pl.revoked_at is null),
         sr.created_at, sr.expires_at, sr.signed_at,
         hub_notes(p.id, 3)
    from quotes q
    join projects p on p.id = q.project_id
    join clients c on c.id = p.client_id
    left join profiles sp on sp.id = p.salesperson_id
    left join profiles pm on pm.id = p.pm_id
    left join lateral (select s.created_at, s.expires_at, s.signed_at from sign_requests s
                        where s.document_type = 'quote' and s.document_id = q.id order by s.created_at desc limit 1) sr on true
   where p.company_id = p_company and q.status <> 'superseded'
     and is_staff() and can_see_project(p.id)
   order by coalesce(q.sent_at, q.created_at) desc
$$;
revoke execute on function public.estimates_board(uuid) from public, anon;
grant execute on function public.estimates_board(uuid) to authenticated;

-- ---------------------------------------------------------------- Designs board
-- Design contracts the caller can see (staff on the project, or the designer), with stage payments, the latest
-- design quote and how the install side is going (designers can't open projects, so the board carries it).
create or replace function public.designs_board(p_company uuid)
returns table (design_id uuid, project_id uuid, designer_id uuid, designer text, price bigint, status text,
               concept_meeting_at timestamptz, final_at timestamptz, created_at timestamptz,
               paid_deposit bigint, paid_concept bigint, paid_final bigint, paid_additional bigint,
               due_deposit bigint, due_concept bigint, due_final bigint,
               client text, phone text, project_name text, project_status text, salesperson_id uuid, salesperson text, pm text,
               design_quote_id uuid, design_quote_status text, design_quote_amount bigint,
               install_status text, install_amount bigint, notes jsonb)
language sql stable security definer set search_path = public as $$
  select d.id, p.id, d.designer_id, dz.full_name, d.price, d.status, d.concept_meeting_at, d.final_at, d.created_at,
         coalesce(pay.dep, 0)::bigint, coalesce(pay.con, 0)::bigint, coalesce(pay.fin, 0)::bigint, coalesce(pay.adl, 0)::bigint,
         design_stage_amount(d.price, 'deposit'), design_stage_amount(d.price, 'concept'), design_stage_amount(d.price, 'final'),
         c.name, case when can_see_client(c.id) then c.phone end, p.name, p.status::text, p.salesperson_id, sp.full_name, pm.full_name,
         dq.id, dq.status::text,
         (select coalesce(sum(round(l.quantity * l.unit_price)), 0) from quote_lines l where l.quote_id = dq.id and (not l.is_option or l.option_selected))::bigint,
         iq.status::text,
         case when iq.id is null then null else
           (select coalesce(sum(round(l.quantity * l.unit_price)), 0) from quote_lines l where l.quote_id = iq.id and (not l.is_option or l.option_selected)) end::bigint,
         hub_notes(p.id, 3)
    from design_contracts d
    join projects p on p.id = d.project_id
    join clients c on c.id = p.client_id
    left join profiles dz on dz.id = d.designer_id
    left join profiles sp on sp.id = p.salesperson_id
    left join profiles pm on pm.id = p.pm_id
    left join lateral (select sum(cp.amount) filter (where cp.design_stage = 'deposit') as dep,
                              sum(cp.amount) filter (where cp.design_stage = 'concept') as con,
                              sum(cp.amount) filter (where cp.design_stage = 'final') as fin,
                              sum(cp.amount) filter (where cp.design_stage = 'additional') as adl
                         from client_payments cp where cp.design_contract_id = d.id) pay on true
    left join lateral (select q.id, q.status from quotes q where q.project_id = p.id and q.kind = 'design' and q.status <> 'superseded'
                        order by q.created_at desc limit 1) dq on true
    left join lateral (select q.id, q.status from quotes q where q.project_id = p.id and q.kind = 'install' and q.status <> 'superseded'
                        order by (q.status = 'countersigned') desc, q.created_at desc limit 1) iq on true
   where p.company_id = p_company
     and ((is_staff() and can_see_project(p.id)) or d.designer_id = public.uid())
   order by (d.status = 'active') desc, d.created_at desc
$$;
revoke execute on function public.designs_board(uuid) from public, anon;
grant execute on function public.designs_board(uuid) to authenticated;
