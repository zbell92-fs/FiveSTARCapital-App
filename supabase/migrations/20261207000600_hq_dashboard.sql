-- HQ dashboard, Sales page, My commissions and the ops meeting: replaces the Jobber-fed HQ dashboard and commission trackers.
-- Everything is computed from app data. Company-wide numbers (HQ, all salespeople, costs) are for admins, owner overview
-- and office support; a salesperson's Sales page shows only their own row and quotes.

alter table projects add column if not exists on_hold boolean not null default false;
alter table projects add column if not exists hold_reason text;
alter table projects add column if not exists hold_on date;
alter table projects add column if not exists ready_to_close boolean not null default false;
alter table payouts  add column if not exists received_at timestamptz;   -- the payee's own "I got it" mark

create or replace function public.sees_company_numbers(p_company uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships m where m.profile_id = public.uid() and m.company_id = p_company
                   and m.role in ('admin', 'owner_overview', 'office_support'));
$$;
revoke execute on function public.sees_company_numbers(uuid) from public, anon;
grant execute on function public.sees_company_numbers(uuid) to authenticated;

-- ---------------------------------------------------------------- HQ: headline numbers
create or replace function public.hq_summary(p_company uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  if not sees_company_numbers(p_company) then raise exception 'Only the office and owners see company numbers'; end if;
  select jsonb_build_object(
    'open_jobs', (select count(*) from projects where company_id = p_company and not imported and status in ('sold', 'job_walk', 'scheduled', 'in_progress', 'punch_list')),
    'on_hold', (select count(*) from projects where company_id = p_company and on_hold and status not in ('complete', 'warranty', 'cancelled')),
    'open_contract', (select coalesce(sum(project_contract(id)), 0) from projects where company_id = p_company and not imported and status in ('sold', 'job_walk', 'scheduled', 'in_progress', 'punch_list')),
    'pending_cos', (select count(*) from change_orders co join projects p on p.id = co.project_id where p.company_id = p_company and co.type = 'client_billed' and co.status in ('draft', 'approved', 'sent')),
    'designs', (select count(*) from design_contracts d join projects p on p.id = d.project_id where p.company_id = p_company and d.status = 'active'),
    'collected_7d', (select coalesce(sum(cp.amount), 0) from client_payments cp join projects p on p.id = cp.project_id where p.company_id = p_company and cp.received_at > now() - interval '7 days' and cp.jobber_id is null),
    'collected_month', (select coalesce(sum(cp.amount), 0) from client_payments cp join projects p on p.id = cp.project_id where p.company_id = p_company and cp.received_at >= date_trunc('month', now()) and cp.jobber_id is null),
    'owed_subs', (select coalesce(sum(amount), 0) from payouts where company_id = p_company and kind = 'sub_payment' and status in ('awaiting_pm', 'awaiting_office', 'approved')),
    'owed_commissions', (select coalesce(sum(amount), 0) from payouts where company_id = p_company and kind not in ('sub_payment', 'backcharge') and status in ('awaiting_pm', 'awaiting_office', 'approved')),
    'sub_payments_overdue', (select count(*) from payouts where company_id = p_company and kind = 'sub_payment' and status in ('awaiting_pm', 'awaiting_office', 'approved') and due_by < current_date),
    'open_invoices', (select count(*) from payment_milestones m join projects p on p.id = m.project_id where p.company_id = p_company and m.status = 'invoiced' and not p.imported),
    'invoices_over_30', (select count(*) from payment_milestones m join projects p on p.id = m.project_id where p.company_id = p_company and m.status = 'invoiced' and not p.imported and m.completed_at < now() - interval '30 days'),
    'receivable', (select coalesce(sum(m.amount - coalesce((select sum(cp.amount) from client_payments cp where cp.milestone_id = m.id), 0)), 0)
                     from payment_milestones m join projects p on p.id = m.project_id where p.company_id = p_company and m.status = 'invoiced' and not p.imported),
    'new_jobs_7d', (select count(*) from projects where company_id = p_company and not imported and sold_at > now() - interval '7 days'),
    'closed_7d', (select count(*) from projects where company_id = p_company and not imported and completed_at > now() - interval '7 days'),
    'sold_month', (select coalesce(sum(project_contract(id)), 0) from projects where company_id = p_company and sold_at >= date_trunc('month', now())),
    'new_leads_7d', (select count(*) from leads where company_id = p_company and created_at > now() - interval '7 days' and jobber_id is null)
  ) into v;
  return v;
end $$;
revoke execute on function public.hq_summary(uuid) from public, anon;
grant execute on function public.hq_summary(uuid) to authenticated;

-- ---------------------------------------------------------------- HQ: open jobs with flags
create or replace function public.hq_jobs(p_company uuid)
returns table (project_id uuid, number int, client text, name text, status text, pm text, salesperson text, subs text,
               contract bigint, cost bigint, cost_pct numeric, invoiced bigint, paid bigint, on_hold boolean, hold_reason text,
               ready_to_close boolean, last_activity timestamptz, flags text[])
language sql stable security definer set search_path = public as $$
  with j as (
    select p.*, c.name as client_name, s.contract + s.co_price as revised,
           greatest(s.budget_cost + s.co_cost, s.sub_contracts + s.co_cost + s.receipts) + s.pending_co_cost as fcost,
           s.budget_cost, s.sub_contracts as sub_total, s.invoiced as inv, s.billed_paid as paid_amt,
           greatest((select max(dl.log_date)::timestamptz from daily_logs dl where dl.project_id = p.id),
                    (select max(a.created_at) from activity_log a where a.project_id = p.id),
                    (select max(si.done_at) from schedule_items si where si.project_id = p.id),
                    (select max(cp.received_at) from client_payments cp where cp.project_id = p.id),
                    p.sold_at) as last_act
      from projects p join clients c on c.id = p.client_id
      join project_cost_summary_all s on s.project_id = p.id
     where p.company_id = p_company and not p.imported and sees_company_numbers(p_company)
       and (p.status in ('sold', 'job_walk', 'scheduled', 'in_progress', 'punch_list') or (p.status = 'complete' and p.ready_to_close))
  )
  select j.id, j.number, j.client_name, j.name, j.status::text,
         (select full_name from profiles where id = j.pm_id), (select full_name from profiles where id = j.salesperson_id),
         (select string_agg(distinct sb.company_name, ', ') from sub_contracts sc join subcontractors sb on sb.id = sc.subcontractor_id where sc.project_id = j.id and sc.status <> 'void'),
         j.revised, j.fcost, case when j.revised > 0 then round(j.fcost::numeric / j.revised, 4) end, j.inv, j.paid_amt,
         j.on_hold, j.hold_reason, j.ready_to_close, j.last_act,
         case when j.on_hold then array['on_hold'] else array_remove(array[
           case when j.revised > 0 and j.fcost::numeric / j.revised > 0.60 then 'cost_over_60' end,
           case when j.budget_cost = 0 and j.sub_total = 0 then 'no_cost' end,
           case when not exists (select 1 from sub_contracts sc where sc.project_id = j.id and sc.status <> 'void') then 'no_sub' end,
           case when exists (select 1 from sub_contracts sc where sc.project_id = j.id and sc.status in ('draft', 'sent')) then 'sub_unsigned' end,
           case when j.sub_total > 0 and abs(j.sub_total - j.budget_cost) > 100 then 'cost_differs' end,
           case when j.status in ('sold', 'job_walk', 'scheduled') and j.job_walk_at is null then 'no_job_walk' end,
           case when j.pm_id is null then 'no_pm' end,
           case when exists (select 1 from change_orders co where co.project_id = j.id and co.type = 'client_billed' and co.status in ('approved', 'sent')) then 'co_unsigned' end,
           case when exists (select 1 from change_orders co join change_order_lines l on l.change_order_id = co.id
                              where co.project_id = j.id and co.status = 'client_signed' group by co.id having sum(l.quantity * l.unit_price) < 0)
                 and not exists (select 1 from payouts po where po.project_id = j.id and po.kind = 'backcharge' and po.status <> 'void') then 'credit_no_backcharge' end,
           case when j.status in ('in_progress', 'punch_list') and coalesce(j.last_act, j.created_at) < now() - interval '14 days' then 'needs_update' end,
           case when j.salesperson_id is null and not j.no_commission then 'no_salesperson' end,
           case when j.ready_to_close or (j.completed_at is not null) then 'ready_to_close' end
         ], null) end
    from j
   order by j.on_hold, j.number
$$;
revoke execute on function public.hq_jobs(uuid) from public, anon;
grant execute on function public.hq_jobs(uuid) to authenticated;

-- ---------------------------------------------------------------- Sales
create table if not exists quote_calls (
  quote_id  uuid primary key references quotes(id) on delete cascade,
  called_at timestamptz not null default now(),
  called_by uuid references profiles(id) on update cascade
);
alter table quote_calls enable row level security;
drop policy if exists quote_calls_rw on quote_calls;
create policy quote_calls_rw on quote_calls for all
  using (exists (select 1 from quotes q where q.id = quote_id and can_see_project(q.project_id)))
  with check (exists (select 1 from quotes q where q.id = quote_id and can_see_project(q.project_id)));
grant select, insert, update, delete on quote_calls to authenticated;

-- One row per salesperson for the period. Office/owners see everyone; a salesperson sees their own row.
create or replace function public.sales_report(p_company uuid, p_from date, p_to date)
returns table (profile_id uuid, full_name text, leads int, quoted int, sold int, sold_estimates bigint, sold_designs bigint,
               close_rate numeric, avg_sale bigint, avg_days_to_close numeric, open_quotes int, open_value bigint, collected bigint, goal bigint)
language sql stable security definer set search_path = public as $$
  with people as (
    select pr.id, pr.full_name from profiles pr
     where exists (select 1 from memberships m where m.profile_id = pr.id and m.company_id = p_company and m.role = 'salesperson')
       and (pr.active or exists (select 1 from projects p where p.salesperson_id = pr.id and p.company_id = p_company and p.sold_at::date between p_from and p_to))
       and is_staff() and (sees_company_numbers(p_company) or pr.id = public.uid())
  ), q as (
    select p.salesperson_id as sp, q.kind, q.status, q.sent_at, q.created_at, p.sold_at, p.id as project_id, p.created_at as p_created,
           project_contract(p.id) as amount
      from quotes q join projects p on p.id = q.project_id
     where p.company_id = p_company and q.status <> 'superseded'
  )
  select pe.id, pe.full_name,
    (select count(*) from leads l where l.company_id = p_company and l.salesperson_id = pe.id and l.created_at::date between p_from and p_to)::int,
    (select count(*) from q where q.sp = pe.id and coalesce(q.sent_at, q.created_at)::date between p_from and p_to and q.status <> 'draft')::int,
    (select count(*) from projects p where p.company_id = p_company and p.salesperson_id = pe.id and p.sold_at::date between p_from and p_to)::int,
    (select coalesce(sum(project_contract(p.id)), 0) from projects p where p.company_id = p_company and p.salesperson_id = pe.id and p.sold_at::date between p_from and p_to
        and not exists (select 1 from quotes x where x.project_id = p.id and x.kind = 'design' and x.status = 'countersigned'))::bigint,
    ((select coalesce(sum(project_contract(p.id)), 0) from projects p where p.company_id = p_company and p.salesperson_id = pe.id and p.sold_at::date between p_from and p_to
        and exists (select 1 from quotes x where x.project_id = p.id and x.kind = 'design' and x.status = 'countersigned'))
     + (select coalesce(sum(d.price), 0) from design_contracts d join projects p on p.id = d.project_id
         where p.company_id = p_company and p.salesperson_id = pe.id and d.created_at::date between p_from and p_to and d.status <> 'cancelled'))::bigint,
    case when (select count(*) from q where q.sp = pe.id and q.created_at::date between p_from and p_to) > 0
      then round((select count(*) from projects p where p.company_id = p_company and p.salesperson_id = pe.id and p.sold_at::date between p_from and p_to)::numeric
                 / (select count(*) from q where q.sp = pe.id and q.created_at::date between p_from and p_to), 3) end,
    (select avg(project_contract(p.id))::bigint from projects p where p.company_id = p_company and p.salesperson_id = pe.id and p.sold_at::date between p_from and p_to),
    (select round(avg(extract(epoch from p.sold_at - p.created_at) / 86400)::numeric, 1) from projects p where p.company_id = p_company and p.salesperson_id = pe.id and p.sold_at::date between p_from and p_to),
    (select count(*) from q where q.sp = pe.id and q.status = 'sent')::int,
    (select coalesce(sum(q.amount), 0) from q where q.sp = pe.id and q.status = 'sent')::bigint,
    (select coalesce(sum(cp.amount), 0) from client_payments cp join projects p on p.id = cp.project_id
      where p.company_id = p_company and p.salesperson_id = pe.id and cp.received_at::date between p_from and p_to)::bigint,
    (select sum(g.amount) from sales_goals g where g.company_id = p_company and g.profile_id = pe.id and g.month between date_trunc('month', p_from)::date and p_to)::bigint
  from people pe
  order by 6 desc, 2
$$;
revoke execute on function public.sales_report(uuid, date, date) from public, anon;
grant execute on function public.sales_report(uuid, date, date) to authenticated;

-- Call list: quotes out with the client (not signed) and designs sold with no build quote yet.
create or replace function public.call_list(p_company uuid)
returns table (quote_id uuid, project_id uuid, salesperson text, salesperson_id uuid, client text, phone text, title text, kind text,
               amount bigint, sent_at timestamptz, age_days int, grp text, called_at timestamptz)
language sql stable security definer set search_path = public as $$
  select q.id, p.id, sp.full_name, p.salesperson_id, c.name, c.phone, p.name, q.kind,
         (select coalesce(sum(round(l.quantity * l.unit_price)), 0) from quote_lines l where l.quote_id = q.id and (not l.is_option or l.option_selected))::bigint,
         q.sent_at, (current_date - q.sent_at::date),
         case when q.sent_at > now() - interval '30 days' then 'recent' else 'going_cold' end,
         (select qc.called_at from quote_calls qc where qc.quote_id = q.id and qc.called_at > now() - interval '7 days')
    from quotes q join projects p on p.id = q.project_id join clients c on c.id = p.client_id left join profiles sp on sp.id = p.salesperson_id
   where p.company_id = p_company and q.status = 'sent' and q.kind = 'install' and q.sent_at is not null
     and (sees_company_numbers(p_company) or p.salesperson_id = public.uid())
  union all
  select null, p.id, sp.full_name, p.salesperson_id, c.name, c.phone, p.name, 'design', d.price, d.created_at, (current_date - d.created_at::date),
         'design_no_build', null
    from design_contracts d join projects p on p.id = d.project_id join clients c on c.id = p.client_id left join profiles sp on sp.id = p.salesperson_id
   where p.company_id = p_company and d.status <> 'cancelled'
     and not exists (select 1 from quotes q where q.project_id = p.id and q.kind = 'install' and q.status <> 'draft')
     and (sees_company_numbers(p_company) or p.salesperson_id = public.uid())
   order by 11 desc
$$;
revoke execute on function public.call_list(uuid) from public, anon;
grant execute on function public.call_list(uuid) to authenticated;

-- Drafts that haven't gone out.
create or replace function public.stale_drafts(p_company uuid)
returns table (project_id uuid, salesperson text, client text, title text, amount bigint, days int)
language sql stable security definer set search_path = public as $$
  select p.id, sp.full_name, c.name, p.name,
         (select coalesce(sum(round(l.quantity * l.unit_price)), 0) from quote_lines l where l.quote_id = q.id)::bigint,
         (current_date - q.created_at::date)
    from quotes q join projects p on p.id = q.project_id join clients c on c.id = p.client_id left join profiles sp on sp.id = p.salesperson_id
   where p.company_id = p_company and q.status = 'draft' and not p.imported
     and (sees_company_numbers(p_company) or p.salesperson_id = public.uid())
   order by 6 desc
$$;
revoke execute on function public.stale_drafts(uuid) from public, anon;
grant execute on function public.stale_drafts(uuid) to authenticated;

-- Sales log: everything sold in the period (new sales, designs, change orders), never with commission.
create or replace function public.sales_log(p_company uuid, p_from date, p_to date)
returns table (sold_on date, person text, person_id uuid, role text, client text, title text, kind text, amount bigint)
language sql stable security definer set search_path = public as $$
  select p.sold_at::date, sp.full_name, p.salesperson_id, 'Salespeople', c.name, p.name,
         case when exists (select 1 from quotes x where x.project_id = p.id and x.kind = 'design' and x.status = 'countersigned') then 'Design' else 'Estimate' end,
         project_contract(p.id)
    from projects p join clients c on c.id = p.client_id left join profiles sp on sp.id = p.salesperson_id
   where p.company_id = p_company and p.sold_at::date between p_from and p_to
     and (sees_company_numbers(p_company) or p.salesperson_id = public.uid())
  union all
  select d.created_at::date, sp.full_name, p.salesperson_id, 'Salespeople', c.name, p.name || ' (design)', 'Design', d.price
    from design_contracts d join projects p on p.id = d.project_id join clients c on c.id = p.client_id left join profiles sp on sp.id = p.salesperson_id
   where p.company_id = p_company and d.created_at::date between p_from and p_to and d.status <> 'cancelled'
     and (sees_company_numbers(p_company) or p.salesperson_id = public.uid())
  union all
  select co.client_signed_at::date, pm.full_name, p.pm_id, 'Project managers', c.name, format('%s · CO #%s %s', p.name, co.number, co.title), 'Change order',
         (select coalesce(sum(round(l.quantity * l.unit_price)), 0) from change_order_lines l where l.change_order_id = co.id)::bigint
    from change_orders co join projects p on p.id = co.project_id join clients c on c.id = p.client_id left join profiles pm on pm.id = p.pm_id
   where p.company_id = p_company and co.type = 'client_billed' and co.status = 'client_signed' and co.client_signed_at::date between p_from and p_to
     and (sees_company_numbers(p_company) or p.pm_id = public.uid())
   order by 4 desc, 2, 1
$$;
revoke execute on function public.sales_log(uuid, date, date) from public, anon;
grant execute on function public.sales_log(uuid, date, date) to authenticated;

-- ---------------------------------------------------------------- My commissions: the payee marks a payment received
create or replace function public.mark_payout_received(p_payout uuid, p_received boolean default true) returns void
language plpgsql security definer set search_path = public as $$
begin
  update payouts set received_at = case when p_received then now() end
   where id = p_payout and payee_profile_id = public.uid() and status = 'paid';
  if not found then raise exception 'Only the person paid can mark it received, once it''s paid'; end if;
end $$;
revoke execute on function public.mark_payout_received(uuid, boolean) from public, anon;
grant execute on function public.mark_payout_received(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------- Ops meeting
create table if not exists meeting_notes (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  body       text not null check (length(trim(body)) > 0),
  meeting_on date not null default (now() at time zone 'America/Los_Angeles')::date,
  created_by uuid references profiles(id) on update cascade default public.uid(),
  created_at timestamptz not null default now()
);
create index if not exists meeting_notes_project on meeting_notes (project_id, created_at desc);
alter table meeting_notes enable row level security;
drop policy if exists meeting_notes_read on meeting_notes;
drop policy if exists meeting_notes_write on meeting_notes;
create policy meeting_notes_read on meeting_notes for select using (is_staff() and can_see_project(project_id));
create policy meeting_notes_write on meeting_notes for insert with check (is_staff() and can_edit_project(project_id));
grant select, insert on meeting_notes to authenticated;

-- Hold / ready to close (staff who can edit the job).
create or replace function public.set_project_flags(p_project uuid, p_on_hold boolean, p_reason text, p_ready boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (is_staff() and can_edit_project(p_project)) then raise exception 'You can''t change this job'; end if;
  update projects set on_hold = coalesce(p_on_hold, on_hold),
    hold_reason = case when coalesce(p_on_hold, on_hold) then coalesce(nullif(trim(p_reason), ''), hold_reason) end,
    hold_on = case when p_on_hold and not on_hold then current_date when coalesce(p_on_hold, on_hold) then hold_on end,
    ready_to_close = coalesce(p_ready, ready_to_close)
   where id = p_project;
  -- Ready to close: Shamarie checks everyone is paid and the books are zeroed (the system never closes a job itself).
  if p_ready then
    insert into tasks (company_id, project_id, title, assignee_id, due_date, source, source_key)
    select p.company_id, p.id, format('Close out %s · %s: check everyone is paid and the books are zeroed', c.name, p.name), r, current_date + 3, 'closeout', format('closeout:%s:%s', p.id, r)
      from projects p join clients c on c.id = p.client_id, office_task_recipients() r
     where p.id = p_project
    on conflict (source_key) do nothing;
  end if;
end $$;
revoke execute on function public.set_project_flags(uuid, boolean, text, boolean) from public, anon;
grant execute on function public.set_project_flags(uuid, boolean, text, boolean) to authenticated;

alter table profiles add column if not exists receives_ops_recap boolean not null default false;

-- What happened since the last meeting, for the recap (never commission, cost or sub contract amounts).
create or replace function public.ops_recap(p_company uuid, p_since date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not sees_company_numbers(p_company) and not exists (select 1 from memberships m where m.profile_id = public.uid() and m.company_id = p_company and m.role = 'pm') then
    raise exception 'Not allowed';
  end if;
  return jsonb_build_object(
    'notes', coalesce((select jsonb_agg(jsonb_build_object('job', format('#%s %s', p.number, c.name), 'note', n.body) order by p.number)
                         from meeting_notes n join projects p on p.id = n.project_id join clients c on c.id = p.client_id
                        where p.company_id = p_company and n.meeting_on >= p_since), '[]'),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('title', t.title, 'who', pr.full_name, 'due', t.due_date) order by t.created_at)
                         from tasks t left join profiles pr on pr.id = t.assignee_id
                        where t.company_id = p_company and t.source = 'meeting' and t.created_at::date >= p_since), '[]'),
    'new_jobs', coalesce((select jsonb_agg(format('#%s %s · %s', p.number, c.name, p.name)) from projects p join clients c on c.id = p.client_id
                           where p.company_id = p_company and not p.imported and p.sold_at::date >= p_since), '[]'),
    'completed', coalesce((select jsonb_agg(format('#%s %s · %s', p.number, c.name, p.name)) from projects p join clients c on c.id = p.client_id
                            where p.company_id = p_company and not p.imported and p.completed_at::date >= p_since), '[]'),
    'on_hold', coalesce((select jsonb_agg(format('#%s %s: %s', p.number, c.name, coalesce(p.hold_reason, 'no reason given'))) from projects p join clients c on c.id = p.client_id
                          where p.company_id = p_company and p.on_hold and p.status not in ('complete', 'warranty', 'cancelled')), '[]'),
    'ready_to_close', coalesce((select jsonb_agg(format('#%s %s · %s', p.number, c.name, p.name)) from projects p join clients c on c.id = p.client_id
                                 where p.company_id = p_company and p.ready_to_close and p.status not in ('cancelled')), '[]'),
    'recipients', coalesce((select jsonb_agg(distinct coalesce(ce.email, pr.email)) from profiles pr
                             left join company_emails ce on ce.profile_id = pr.id and ce.company_id = p_company
                             where pr.active and pr.receives_ops_recap and coalesce(ce.email, pr.email) is not null
                               and (ce.email is not null or exists (select 1 from memberships m where m.profile_id = pr.id and m.company_id = p_company))), '[]'),
    'missing_email', coalesce((select jsonb_agg(pr.full_name) from profiles pr
                             left join company_emails ce on ce.profile_id = pr.id and ce.company_id = p_company
                             where pr.active and pr.receives_ops_recap and coalesce(ce.email, pr.email) is null), '[]')
  );
end $$;
update profiles set receives_ops_recap = true
 where full_name in ('Mark Chester', 'Shamarie Tong', 'Scott Armstrong', 'Ryan Driffill', 'Zachary Bell') and not receives_ops_recap;
revoke execute on function public.ops_recap(uuid, date) from public, anon;
grant execute on function public.ops_recap(uuid, date) to authenticated;
