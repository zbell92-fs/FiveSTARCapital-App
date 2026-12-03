-- Tim: all invoices are due as soon as the work is completed (no 30-day terms). hq_summary drops invoices_over_30 for
-- invoices_past_due (unpaid after the completion day) and not_invoiced (work done, not billed yet).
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
    -- Every invoice is due as soon as the work is completed: past due = work completed before today and still unpaid
    -- (invoiced or not yet invoiced). not_invoiced = work completed but no invoice sent yet.
    'invoices_past_due', (select count(*) from payment_milestones m join projects p on p.id = m.project_id
                            where p.company_id = p_company and not p.imported and m.status in ('ready', 'invoiced')
                              and (coalesce(m.completed_at, m.invoiced_at) at time zone 'America/Los_Angeles')::date < (now() at time zone 'America/Los_Angeles')::date
                              and m.amount > coalesce((select sum(cp.amount) from client_payments cp where cp.milestone_id = m.id), 0)),
    'not_invoiced', (select count(*) from payment_milestones m join projects p on p.id = m.project_id where p.company_id = p_company and not p.imported and m.status = 'ready'),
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
