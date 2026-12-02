-- Money: client payments drive milestone status, sub payouts and commissions. All rules in one place.
--
-- Sales (per person rate, Mark 0): half at first non-deposit payment, half at completion (last milestone);
--   contracts over $50k in thirds (first non-deposit / midpoint milestone / completion). Docked by the
--   person's sales_dock_pct when job cost is over 60%.
-- PM: 1.75% at first non-deposit payment, 1.75% at the last milestone, 1% at completion sign-off.
-- Change orders (paid up front): seller earns tier rate on the CO price when paid; the bonus part waits for month end.
-- Subs: their milestone (or change order) amount is queued for PM okay -> office approval -> paid.

alter table payouts add column if not exists source_key text unique;
alter table payment_milestones add column if not exists invoiced_at timestamptz;

-- Unsigned sub = no payment, also for change order work (no sub milestone).
create or replace function public.enforce_signed_before_payout() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.kind = 'sub_payment' and new.status in ('approved', 'paid') then
    if new.sub_milestone_id is not null then
      if not exists (select 1 from sub_milestones sm join sub_contracts sc on sc.id = sm.sub_contract_id
                     where sm.id = new.sub_milestone_id and sc.status = 'signed') then
        raise exception 'Subcontract not signed: payment cannot be approved';
      end if;
    elsif not exists (select 1 from sub_contracts sc where sc.project_id = new.project_id
                      and sc.subcontractor_id = new.payee_sub_id and sc.status = 'signed') then
      raise exception 'Subcontract not signed: payment cannot be approved';
    end if;
  end if;
  return new;
end $$;

create or replace function public.project_contract(p_project uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(round(l.quantity * l.unit_price)), 0)::bigint
    from quotes q join quote_lines l on l.quote_id = q.id
   where q.project_id = p_project and q.kind = 'install' and q.status = 'countersigned'
     and (not l.is_option or l.option_selected)
$$;

create or replace function public.project_cost_pct(p_project uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select case when c.price = 0 then null else c.cost::numeric / c.price end
    from (select coalesce(sum(round(l.quantity * l.unit_price)), 0) as price, coalesce(sum(round(l.quantity * l.unit_cost)), 0) as cost
            from quotes q join quote_lines l on l.quote_id = q.id
           where q.project_id = p_project and q.kind = 'install' and q.status = 'countersigned'
             and (not l.is_option or l.option_selected)) c
$$;

-- Queue a payout once (source_key makes it idempotent).
create or replace function public.queue_payout(p_company uuid, p_project uuid, p_kind payout_kind, p_profile uuid, p_sub uuid,
  p_amount bigint, p_status payout_status, p_trigger text, p_key text, p_sub_milestone uuid default null, p_co uuid default null,
  p_note text default null) returns void
language sql security definer set search_path = public as $$
  insert into payouts (company_id, project_id, kind, payee_profile_id, payee_sub_id, amount, status, trigger, source_key,
                       sub_milestone_id, change_order_id, note)
  select p_company, p_project, p_kind, p_profile, p_sub, p_amount, p_status, p_trigger, p_key, p_sub_milestone, p_co, p_note
   where p_amount <> 0 and (p_profile is not null or p_sub is not null)
  on conflict (source_key) do nothing
$$;

-- A client milestone became fully paid.
create or replace function public.on_milestone_paid(p_milestone uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  m record; pr record; v_contract bigint; v_cost numeric; v_first uuid; v_last uuid; v_mid uuid;
  v_rate numeric; v_dock numeric; v_total bigint; v_part bigint; v_split jsonb; v_note text;
begin
  select * into m from payment_milestones where id = p_milestone;
  select * into pr from projects where id = m.project_id;
  v_contract := project_contract(pr.id);
  v_cost := project_cost_pct(pr.id);
  select id into v_first from payment_milestones where project_id = pr.id and not is_deposit order by sort limit 1;
  select id into v_last from payment_milestones where project_id = pr.id and not is_deposit order by sort desc limit 1;
  -- midpoint: first milestone where cumulative scheduled reaches half the contract
  select id into v_mid from (
    select id, sum(amount) over (order by sort) as running from payment_milestones where project_id = pr.id
  ) x where running * 2 >= v_contract order by running limit 1;

  -- Subs: their part of this milestone, waiting for the PM to okay.
  perform queue_payout(pr.company_id, pr.id, 'sub_payment', null, sc.subcontractor_id, sm.amount, 'awaiting_pm',
                       format('milestone:%s', m.name), format('sub:%s', sm.id), sm.id)
    from sub_milestones sm join sub_contracts sc on sc.id = sm.sub_contract_id where sm.client_milestone_id = m.id;

  if m.is_deposit then return; end if;

  -- Sales commission.
  if pr.salesperson_id is not null then
    select coalesce(cs.sales_rate, 0.08), coalesce(cs.sales_dock_pct, 0) into v_rate, v_dock
      from profiles p left join commission_settings cs on cs.profile_id = p.id where p.id = pr.salesperson_id;
    v_total := round(v_contract * v_rate);
    if v_cost is not null and v_cost > 0.60 and v_dock > 0 then
      v_total := v_total - round(v_total * v_dock);
      v_note := format('Docked %s%% (job cost %s%%)', round(v_dock * 100, 1), round(v_cost * 100, 1));
    end if;
    if v_contract > 5000000 then
      v_part := floor(v_total / 3.0);
      if m.id = v_first then perform queue_payout(pr.company_id, pr.id, 'sales_commission', pr.salesperson_id, null, v_part, 'awaiting_office', 'first_non_deposit_payment', format('sales1:%s', pr.id), null, null, v_note); end if;
      if m.id = v_mid then perform queue_payout(pr.company_id, pr.id, 'sales_commission', pr.salesperson_id, null, v_part, 'awaiting_office', 'midpoint_milestone_payment', format('sales2:%s', pr.id), null, null, v_note); end if;
      if m.id = v_last then perform queue_payout(pr.company_id, pr.id, 'sales_commission', pr.salesperson_id, null, v_total - 2 * v_part, 'awaiting_office', 'completion_payment', format('sales3:%s', pr.id), null, null, v_note); end if;
    else
      v_part := floor(v_total / 2.0);
      if m.id = v_first then perform queue_payout(pr.company_id, pr.id, 'sales_commission', pr.salesperson_id, null, v_part, 'awaiting_office', 'first_non_deposit_payment', format('sales1:%s', pr.id), null, null, v_note); end if;
      if m.id = v_last then perform queue_payout(pr.company_id, pr.id, 'sales_commission', pr.salesperson_id, null, v_total - v_part, 'awaiting_office', 'completion_payment', format('sales3:%s', pr.id), null, null, v_note); end if;
    end if;
  end if;

  -- PM commission (start and final payments; closing 1% comes at completion sign-off).
  if pr.pm_id is not null then
    select coalesce(cs.pm_split, '{"start":0.0175,"final":0.0175,"closing":0.01}') into v_split
      from profiles p left join commission_settings cs on cs.profile_id = p.id where p.id = pr.pm_id;
    if m.id = v_first then perform queue_payout(pr.company_id, pr.id, 'pm_commission', pr.pm_id, null, round(v_contract * (v_split->>'start')::numeric)::bigint, 'awaiting_office', 'start_payment', format('pm1:%s', pr.id)); end if;
    if m.id = v_last then perform queue_payout(pr.company_id, pr.id, 'pm_commission', pr.pm_id, null, round(v_contract * (v_split->>'final')::numeric)::bigint, 'awaiting_office', 'final_payment', format('pm2:%s', pr.id)); end if;
  end if;
end $$;

-- A client-billed change order became fully paid.
create or replace function public.on_change_order_paid(p_co uuid) returns void
language plpgsql security definer set search_path = public as $$
declare co record; pr record; v_price bigint; v_cost bigint; v_pct numeric; v_tiers jsonb; t jsonb; v_rate numeric; v_bonus numeric;
begin
  select * into co from change_orders where id = p_co;
  select * into pr from projects where id = co.project_id;
  select coalesce(sum(round(quantity * unit_price)), 0), coalesce(sum(round(quantity * unit_cost)), 0) into v_price, v_cost
    from change_order_lines where change_order_id = co.id;

  -- Subs: the added cost of their work.
  perform queue_payout(pr.company_id, pr.id, 'sub_payment', null, l.subcontractor_id, sum(round(l.quantity * l.unit_cost))::bigint,
                       'awaiting_pm', format('change_order:%s', co.number), format('cosub:%s:%s', co.id, l.subcontractor_id), null, co.id)
    from change_order_lines l where l.change_order_id = co.id and l.subcontractor_id is not null group by l.subcontractor_id;

  if co.sold_by is null or v_price <= 0 or v_cost <= 0 then return; end if;
  v_pct := v_cost::numeric / v_price;
  if v_pct < 0.20 then return; end if; -- cost probably missing or wrong
  select coalesce(cs.co_tiers, '[{"maxCostPct":0.52,"inclusive":false,"rate":0.10,"bonusRate":0.05},{"maxCostPct":0.61,"inclusive":true,"rate":0.10,"bonusRate":0}]')
    into v_tiers from profiles p left join commission_settings cs on cs.profile_id = p.id where p.id = co.sold_by;
  v_rate := null;
  for t in select * from jsonb_array_elements(v_tiers) loop
    if (t->>'inclusive')::boolean and v_pct <= (t->>'maxCostPct')::numeric
       or not (t->>'inclusive')::boolean and v_pct < (t->>'maxCostPct')::numeric then
      v_rate := (t->>'rate')::numeric; v_bonus := (t->>'bonusRate')::numeric; exit;
    end if;
  end loop;
  if v_rate is null then return; end if;
  perform queue_payout(pr.company_id, pr.id, 'co_commission', co.sold_by, null, round(v_price * v_rate)::bigint, 'awaiting_office',
                       format('change_order:%s', co.number), format('co:%s', co.id), null, co.id);
  perform queue_payout(pr.company_id, pr.id, 'co_bonus', co.sold_by, null, round(v_price * v_bonus)::bigint, 'pending_trigger',
                       'month_end', format('cobonus:%s', co.id), null, co.id);
end $$;

-- Every recorded client payment: settle milestones / change orders when fully paid.
create or replace function public.on_client_payment() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_paid bigint; v_amount bigint;
begin
  if new.milestone_id is not null then
    select coalesce(sum(amount), 0) into v_paid from client_payments where milestone_id = new.milestone_id;
    select amount into v_amount from payment_milestones where id = new.milestone_id;
    if v_paid >= v_amount then
      update payment_milestones set status = 'paid' where id = new.milestone_id and status <> 'paid';
      perform on_milestone_paid(new.milestone_id);
    end if;
  end if;
  if new.change_order_id is not null then
    select coalesce(sum(amount), 0) into v_paid from client_payments where change_order_id = new.change_order_id;
    select coalesce(sum(round(quantity * unit_price)), 0) into v_amount from change_order_lines where change_order_id = new.change_order_id;
    if v_paid >= v_amount then perform on_change_order_paid(new.change_order_id); end if;
  end if;
  return new;
end $$;
create trigger client_payment_settle after insert on client_payments for each row execute function public.on_client_payment();

-- Completion sign-off: PM's closing 1%.
create or replace function public.on_project_completed() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_split jsonb;
begin
  if new.completed_at is not null and old.completed_at is null and new.pm_id is not null then
    select coalesce(cs.pm_split, '{"start":0.0175,"final":0.0175,"closing":0.01}') into v_split
      from profiles p left join commission_settings cs on cs.profile_id = p.id where p.id = new.pm_id;
    perform queue_payout(new.company_id, new.id, 'pm_commission', new.pm_id, null,
                         round(project_contract(new.id) * (v_split->>'closing')::numeric)::bigint, 'awaiting_office', 'closing_signatures', format('pm3:%s', new.id));
  end if;
  return new;
end $$;
create trigger projects_completed_payout after update on projects for each row execute function public.on_project_completed();

-- ----------------------------------------------------------------- payout approval flow

-- PM okays a sub payment on their job.
create or replace function public.okay_payout(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare po record;
begin
  select * into po from payouts where id = p_id for update;
  if po.status <> 'awaiting_pm' then raise exception 'This payment isn''t waiting on the PM'; end if;
  if not (is_admin() or exists (select 1 from projects where id = po.project_id and pm_id = auth.uid())) then
    raise exception 'Only the job''s PM can okay this payment';
  end if;
  update payouts set status = 'awaiting_office', pm_okayed_by = auth.uid(), pm_okayed_at = now() where id = p_id;
end $$;

-- Office Manager / admin gives final approval.
create or replace function public.approve_payout(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Only the office manager can approve payments'; end if;
  update payouts set status = 'approved', approved_by = auth.uid(), approved_at = now()
   where id = p_id and status = 'awaiting_office';
  if not found then raise exception 'This payment isn''t waiting for approval'; end if;
end $$;

create or replace function public.mark_payout_paid(p_id uuid, p_method text, p_check text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Only the office can mark payments paid'; end if;
  update payouts set status = 'paid', paid_at = now(), paid_method = p_method, check_number = nullif(trim(p_check), '')
   where id = p_id and status = 'approved';
  if not found then raise exception 'Approve the payment before marking it paid'; end if;
end $$;

-- Month end: release change order bonuses for approval.
create or replace function public.release_month_end_bonuses() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not is_admin() then raise exception 'Only admins can release bonuses'; end if;
  update payouts set status = 'awaiting_office' where kind = 'co_bonus' and status = 'pending_trigger';
  get diagnostics n = row_count;
  return n;
end $$;

-- Manual clawback with a required note (Tim / Shamarie).
create or replace function public.create_clawback(p_profile uuid, p_project uuid, p_amount bigint, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare v_company uuid;
begin
  if not is_admin() then raise exception 'Only admins can claw back commission'; end if;
  if coalesce(trim(p_note), '') = '' then raise exception 'A clawback needs a note explaining why'; end if;
  select company_id into v_company from projects where id = p_project;
  insert into payouts (company_id, project_id, kind, payee_profile_id, amount, status, note, approved_by, approved_at)
  values (v_company, p_project, 'clawback', p_profile, -abs(p_amount), 'approved', trim(p_note), auth.uid(), now());
end $$;

-- PM marks a client milestone's work complete (ready to invoice); office marks it invoiced.
create or replace function public.set_milestone_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = public as $$
declare m record;
begin
  select * into m from payment_milestones where id = p_id;
  if not can_edit_project(m.project_id) then raise exception 'You can''t update this project'; end if;
  if p_status = 'ready' then
    update payment_milestones set status = 'ready', completed_at = now(), completed_by = auth.uid() where id = p_id and status = 'upcoming';
  elsif p_status = 'invoiced' then
    update payment_milestones set status = 'invoiced', invoiced_at = now() where id = p_id and status in ('upcoming', 'ready');
  else
    raise exception 'Unknown status %', p_status;
  end if;
end $$;

do $$ declare f text; begin
  foreach f in array array['project_contract(uuid)','project_cost_pct(uuid)','on_milestone_paid(uuid)','on_change_order_paid(uuid)',
    'queue_payout(uuid,uuid,payout_kind,uuid,uuid,bigint,payout_status,text,text,uuid,uuid,text)','on_client_payment()','on_project_completed()'] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['okay_payout(uuid)','approve_payout(uuid)','mark_payout_paid(uuid,text,text)','release_month_end_bonuses()',
    'create_clawback(uuid,uuid,bigint,text)','set_milestone_status(uuid,text)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
