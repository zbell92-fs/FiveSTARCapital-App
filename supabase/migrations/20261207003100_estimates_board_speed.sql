-- Speed: estimates_board took ~7.5 s for a FiveSTAR PM (8 s is the limit) because every quote row called
-- can_see_project, can_see_client and hub_notes (which re-checked visibility three more times).
-- Rows are now filtered with the set-based visible_project_ids() (20261207003000) and hub_notes skips its checks
-- when the caller has already filtered to projects the caller may see as staff.

create or replace function public.hub_notes(p_project uuid, p_limit int, p_checked boolean) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(n) order by n.at desc), '[]'::jsonb)
    from (
      select * from (
        select 'note' as kind, pn.body, pn.created_at as at, pr.full_name as author
          from project_notes pn left join profiles pr on pr.id = pn.created_by
         where pn.project_id = p_project and (p_checked or can_see_project_notes(p_project))
        union all
        select 'meeting', mn.body, mn.created_at, pr.full_name
          from meeting_notes mn left join profiles pr on pr.id = mn.created_by
         where mn.project_id = p_project and (p_checked or (is_staff() and can_see_project(p_project)))
        union all
        select 'lead', l.notes, l.created_at, null
          from leads l join projects p on p.id = p_project
         where (l.project_id = p_project or l.id = p.lead_id) and nullif(trim(l.notes), '') is not null
           and (p_checked or (is_staff() and can_see_project(p_project)))
      ) x order by at desc limit greatest(p_limit, 1)
    ) n
$$;
revoke execute on function public.hub_notes(uuid, int, boolean) from public, anon, authenticated;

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
         c.name, case when c.id in (select visible_client_ids()) then c.phone end, p.name, p.status::text,
         p.salesperson_id, sp.full_name, pm.full_name,
         (select l.source from leads l where l.project_id = p.id or l.id = p.lead_id order by l.created_at desc limit 1),
         (select qc.called_at from quote_calls qc where qc.quote_id = q.id),
         (select count(*) from tasks t where t.project_id = p.id and t.status = 'open')::int,
         (select min(t.due_date) from tasks t where t.project_id = p.id and t.status = 'open'),
         (select max(pl.last_opened_at) from portal_links pl where pl.project_id = p.id and pl.revoked_at is null),
         sr.created_at, sr.expires_at, sr.signed_at,
         hub_notes(p.id, 3, true)
    from quotes q
    join projects p on p.id = q.project_id
    join clients c on c.id = p.client_id
    left join profiles sp on sp.id = p.salesperson_id
    left join profiles pm on pm.id = p.pm_id
    left join lateral (select s.created_at, s.expires_at, s.signed_at from sign_requests s
                        where s.document_type = 'quote' and s.document_id = q.id order by s.created_at desc limit 1) sr on true
   where p.company_id = p_company and q.status <> 'superseded'
     and is_staff() and p.id in (select visible_project_ids())
   order by coalesce(q.sent_at, q.created_at) desc
$$;
revoke execute on function public.estimates_board(uuid) from public, anon;
grant execute on function public.estimates_board(uuid) to authenticated;
