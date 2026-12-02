-- Marking a quote sold, in one all-or-nothing step:
--  * checks every sold line has a sub and the payment schedule adds up to the contract
--  * records the client signature and the company countersignature (CSLB requires both)
--  * marks the project sold and supersedes other install quotes
--  * builds each sub's contract at price-book COST, with milestones mirroring the client's
--  * gives the salesperson a task to set the job walk date within a day

alter table quote_lines add column if not exists milestone_id uuid references payment_milestones(id) on delete set null;

create or replace function public.mark_quote_sold(p_quote uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  q record; pr record; v_total bigint; v_sched bigint; v_last uuid; v_missing int;
begin
  select * into q from quotes where id = p_quote for update;
  if not found then raise exception 'Quote not found'; end if;
  if not can_edit_project(q.project_id) then raise exception 'You can''t sell this project'; end if;
  if q.status not in ('draft', 'sent', 'client_signed') then raise exception 'This quote is already %', q.status; end if;
  select * into pr from projects where id = q.project_id;

  select coalesce(sum(round(quantity * unit_price)), 0)::bigint into v_total
    from quote_lines where quote_id = p_quote and (not is_option or option_selected);
  if v_total <= 0 then raise exception 'The quote has no sold lines'; end if;

  select count(*) into v_missing from quote_lines
   where quote_id = p_quote and (not is_option or option_selected) and subcontractor_id is null;
  if v_missing > 0 then raise exception '% line(s) have no sub assigned', v_missing; end if;

  select coalesce(sum(amount), 0) into v_sched from payment_milestones where project_id = q.project_id;
  if v_sched <> v_total then
    raise exception 'Payment schedule adds up to % but the contract is %', to_char(v_sched / 100.0, 'FM$999,999,990.00'), to_char(v_total / 100.0, 'FM$999,999,990.00');
  end if;
  if exists (select 1 from payment_milestones where project_id = q.project_id and is_deposit
             and amount > least(round(v_total * 0.10), 100000)) then
    raise exception 'Deposit is over the CSLB limit (10%% of the contract, max $1,000)';
  end if;

  update quotes set status = 'countersigned', client_signed_at = coalesce(client_signed_at, now()),
         countersigned_at = now(), countersigned_by = auth.uid() where id = p_quote;
  update quotes set status = 'superseded'
   where project_id = q.project_id and kind = q.kind and id <> p_quote and status in ('draft', 'sent');
  update projects set status = 'sold', sold_at = coalesce(sold_at, now()) where id = q.project_id and status = 'quoting';

  -- Last non-deposit milestone takes any work not tied to a specific milestone.
  select id into v_last from payment_milestones where project_id = q.project_id and not is_deposit order by sort desc limit 1;
  if v_last is null then raise exception 'Add at least one payment milestone besides the deposit'; end if;

  insert into sub_contracts (project_id, subcontractor_id, status, sent_at)
  select distinct q.project_id, subcontractor_id, 'sent'::signature_status, now()
    from quote_lines where quote_id = p_quote and (not is_option or option_selected)
  on conflict (project_id, subcontractor_id) do nothing;

  insert into sub_contract_lines (sub_contract_id, quote_line_id, description, quantity, unit, unit_cost)
  select sc.id, l.id, l.description, l.quantity, l.unit, l.unit_cost
    from quote_lines l join sub_contracts sc on sc.project_id = q.project_id and sc.subcontractor_id = l.subcontractor_id
   where l.quote_id = p_quote and (not l.is_option or l.option_selected)
     and not exists (select 1 from sub_contract_lines x where x.quote_line_id = l.id);

  insert into sub_milestones (sub_contract_id, client_milestone_id, name, amount)
  select sc.id, m.id, m.name, sum(round(l.quantity * l.unit_cost))::bigint
    from quote_lines l
    join sub_contracts sc on sc.project_id = q.project_id and sc.subcontractor_id = l.subcontractor_id
    join payment_milestones m on m.id = coalesce(l.milestone_id, v_last)
   where l.quote_id = p_quote and (not l.is_option or l.option_selected)
     and not exists (select 1 from sub_milestones x where x.sub_contract_id = sc.id and x.client_milestone_id = m.id)
   group by sc.id, m.id, m.name;

  if pr.salesperson_id is not null then
    insert into tasks (company_id, project_id, title, assignee_id, created_by, due_date, source, source_key)
    select pr.company_id, pr.id, format('Set the job walk date with %s', c.name), pr.salesperson_id, auth.uid(),
           current_date + 1, 'job_walk', format('job_walk:%s', pr.id)
      from clients c where c.id = pr.client_id
    on conflict (source_key) do nothing;
  end if;
end $$;

revoke execute on function public.mark_quote_sold(uuid) from public, anon;
grant execute on function public.mark_quote_sold(uuid) to authenticated;
