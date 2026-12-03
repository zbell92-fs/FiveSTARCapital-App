-- Changes from Tim's process questionnaire (docs/process-answers-round1.md, round 2 on the same page).

-- ================================================================ 1. FiveSTAR and Capital compete: client privacy
-- Office roles see every client. Everyone else sees a client only if they created it, sell or run one of the
-- client's projects, or hold one of the client's leads. Salespeople never see the other company's clients.
alter table clients add column if not exists created_by uuid references profiles(id) default public.uid();

create or replace function public.is_office() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships m where m.profile_id = public.uid()
                 and m.role in ('admin', 'owner_overview', 'office_support', 'receptionist'));
$$;

create or replace function public.can_see_client(p_client uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_office()
      or exists (select 1 from clients c where c.id = p_client and (c.created_by = public.uid() or c.portal_profile_id = public.uid()))
      or (is_staff() and exists (select 1 from projects p where p.client_id = p_client and can_see_project(p.id)))
      or exists (select 1 from leads l where l.client_id = p_client and l.salesperson_id = public.uid());
$$;
revoke execute on function public.is_office() from public, anon;
revoke execute on function public.can_see_client(uuid) from public, anon;
grant execute on function public.is_office() to authenticated;
grant execute on function public.can_see_client(uuid) to authenticated;

drop policy if exists clients_staff on clients;
drop policy if exists clients_write on clients;
create policy clients_read on clients for select using (can_see_client(id));
create policy clients_insert on clients for insert with check (is_staff());
create policy clients_update on clients for update using (is_staff() and can_see_client(id)) with check (is_staff());
create policy clients_delete on clients for delete using (is_staff() and can_see_client(id));

drop policy if exists properties_read on properties;
drop policy if exists properties_write on properties;
create policy properties_read on properties for select using (can_see_client(client_id));
create policy properties_write on properties for all using (is_staff() and can_see_client(client_id)) with check (is_staff() and can_see_client(client_id));

-- ================================================================ 2. Deleting
-- Only admins delete (a setting can give other roles the right later). Signed documents are never deleted or edited.
create table if not exists role_permissions (
  role       app_role primary key,
  can_delete boolean not null default false
);
alter table role_permissions enable row level security;
create policy role_permissions_read on role_permissions for select using (is_staff());
create policy role_permissions_admin on role_permissions for all using (is_admin()) with check (is_admin());
grant select, insert, update, delete on role_permissions to authenticated;

create or replace function public.can_delete() returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin() or exists (select 1 from memberships m join role_permissions rp on rp.role = m.role
                               where m.profile_id = public.uid() and rp.can_delete);
$$;
revoke execute on function public.can_delete() from public, anon;
grant execute on function public.can_delete() to authenticated;

do $$ declare t text; begin
  foreach t in array array['clients', 'properties', 'leads', 'projects', 'client_payments', 'payouts', 'design_contracts'] loop
    execute format('create policy %I on %I as restrictive for delete to authenticated using (can_delete())', t || '_delete_rule', t);
  end loop;
end $$;
create policy quotes_delete_rule on quotes as restrictive for delete to authenticated
  using (can_delete() and status not in ('client_signed', 'countersigned'));
create policy change_orders_delete_rule on change_orders as restrictive for delete to authenticated
  using (can_delete() and status <> 'client_signed');
create policy sub_contracts_delete_rule on sub_contracts as restrictive for delete to authenticated
  using (can_delete() and status <> 'signed');
create policy signatures_never_deleted on signatures as restrictive for delete to authenticated using (false);
create policy signatures_never_edited on signatures as restrictive for update to authenticated using (false);

-- Lines of a signed quote / change order / sub contract can't be added, changed or removed.
create or replace function public.quote_is_open(p_quote uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select status not in ('client_signed', 'countersigned', 'superseded') from quotes where id = p_quote), true);
$$;
create or replace function public.co_is_open(p_co uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select status <> 'client_signed' from change_orders where id = p_co), true);
$$;
create or replace function public.sub_contract_is_open(p_sc uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select status <> 'signed' from sub_contracts where id = p_sc), true);
$$;
grant execute on function public.quote_is_open(uuid), public.co_is_open(uuid), public.sub_contract_is_open(uuid) to authenticated;
do $$ declare t text; begin
  foreach t in array array['quote_lines', 'quote_sections', 'quote_exclusions'] loop
    execute format('create policy %I on %I as restrictive for all to authenticated using (quote_is_open(quote_id)) with check (quote_is_open(quote_id))', t || '_signed_lock', t);
  end loop;
end $$;
create policy change_order_lines_signed_lock on change_order_lines as restrictive for all to authenticated
  using (co_is_open(change_order_id)) with check (co_is_open(change_order_id));
create policy sub_contract_lines_signed_lock on sub_contract_lines as restrictive for all to authenticated
  using (sub_contract_is_open(sub_contract_id)) with check (sub_contract_is_open(sub_contract_id));

-- ================================================================ 3. Leads not contacted within 24 business hours
alter table leads add column if not exists contacted_at timestamptz;
create or replace function public.mark_lead_contacted() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.contacted_at is null and (new.status <> 'new' or new.consult_at is not null) then new.contacted_at := now(); end if;
  return new;
end $$;
create trigger leads_contacted before insert or update on leads for each row execute function public.mark_lead_contacted();

-- Hours since a moment, counting Monday to Friday only (Pacific time).
create or replace function public.business_hours_since(p_from timestamptz) returns int
language sql stable set search_path = public as $$
  select count(*)::int from generate_series(p_from, now() - interval '1 hour', interval '1 hour') g
   where extract(isodow from g at time zone 'America/Los_Angeles') < 6;
$$;

create or replace function public.lead_alerts() returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; r record; who uuid;
begin
  for r in
    select l.id, l.company_id, l.source, c.name as client, l.client_name, cm.display_name as company, sp.full_name as salesperson
      from leads l join companies cm on cm.id = l.company_id
      left join clients c on c.id = l.client_id left join profiles sp on sp.id = l.salesperson_id
     where l.status = 'new' and l.contacted_at is null and l.created_at < now() - interval '24 hours'
       and business_hours_since(l.created_at) >= 24
  loop
    for who in select * from owner_task_recipients(r.company_id) union select * from office_task_recipients() loop
      insert into tasks (company_id, title, assignee_id, due_date, source, source_key)
      values (r.company_id, format('Lead not contacted in 24 business hours: %s (%s, %s)%s', coalesce(r.client, r.client_name, 'new lead'), r.company, r.source,
                                   coalesce(', assigned to ' || r.salesperson, ', no salesperson yet')),
              who, current_date, 'lead_alert', format('leadalert:%s:%s', r.id, who))
      on conflict (source_key) do nothing;
      if found then n := n + 1; end if;
    end loop;
  end loop;
  return n;
end $$;
revoke execute on function public.lead_alerts() from public, anon, authenticated;

-- ================================================================ 4. Pass-through fees (permits, HOA): no commission, counted in cost
alter table price_book_items add column if not exists pass_through boolean not null default false;
alter table quote_lines add column if not exists pass_through boolean not null default false;
create or replace function public.pass_through_cost() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.pass_through then new.unit_cost := new.unit_price; end if;
  return new;
end $$;
create trigger quote_lines_pass_through before insert or update on quote_lines for each row execute function public.pass_through_cost();

-- What commissions are figured on: the sold contract minus pass-through fees (design credits are negative lines, so
-- commission is after the credit).
create or replace function public.commission_base(p_project uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(round(l.quantity * l.unit_price)), 0)::bigint
    from quotes q join quote_lines l on l.quote_id = q.id
   where q.project_id = p_project and q.kind = 'install' and q.status = 'countersigned'
     and (not l.is_option or l.option_selected) and not l.pass_through
$$;
revoke execute on function public.commission_base(uuid) from public, anon;

-- ================================================================ 5. Advances and back-charges
-- An advance is money paid ahead (commission or a sub's up-front money). A back-charge is what a sub owes for damage.
-- Both are taken out of the payee's next payout automatically.
alter table payouts add column if not exists recovered_amount bigint not null default 0;
alter table payouts add column if not exists gross_amount bigint;

create or replace function public.payee_balance_owed(p_profile uuid, p_sub uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select coalesce(sum(case when kind = 'advance' and status in ('approved', 'paid') then amount
                           when kind = 'backcharge' and status <> 'void' then -amount
                           else 0 end), 0)
       - coalesce(sum(case when status <> 'void' then recovered_amount else 0 end), 0)
    from payouts
   where (p_profile is not null and payee_profile_id = p_profile) or (p_sub is not null and payee_sub_id = p_sub);
$$;
revoke execute on function public.payee_balance_owed(uuid, uuid) from public, anon;
grant execute on function public.payee_balance_owed(uuid, uuid) to authenticated;

create or replace function public.recover_from_payout() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_owed bigint; v_take bigint;
begin
  if new.kind in ('advance', 'backcharge', 'clawback') or new.amount <= 0 then return new; end if;
  v_owed := payee_balance_owed(new.payee_profile_id, new.payee_sub_id);
  if v_owed <= 0 then return new; end if;
  v_take := least(v_owed, new.amount);
  new.gross_amount := new.amount;
  new.amount := new.amount - v_take;
  new.recovered_amount := v_take;
  new.note := concat_ws('; ', new.note, format('%s taken out for an earlier advance or back-charge', to_char(v_take / 100.0, 'FM$999,999,990.00')));
  return new;
end $$;
revoke execute on function public.recover_from_payout() from public, anon, authenticated;
create trigger payouts_recover before insert on payouts for each row execute function public.recover_from_payout();

create or replace function public.create_advance(p_project uuid, p_profile uuid, p_sub uuid, p_amount bigint, p_note text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_company uuid; v_id uuid;
begin
  if not is_admin() then raise exception 'Only admins can give advances'; end if;
  if coalesce(trim(p_note), '') = '' then raise exception 'An advance needs a note'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Enter the advance amount'; end if;
  if num_nonnulls(p_profile, p_sub) <> 1 then raise exception 'Pick one person or one sub'; end if;
  select company_id into v_company from projects where id = p_project;
  if p_sub is not null and not exists (select 1 from sub_contracts where project_id = p_project and subcontractor_id = p_sub and status = 'signed') then
    raise exception 'Subcontract not signed: no money can go to this sub yet';
  end if;
  insert into payouts (company_id, project_id, kind, payee_profile_id, payee_sub_id, amount, status, trigger, note)
  values (v_company, p_project, 'advance', p_profile, p_sub, p_amount, 'awaiting_office', 'advance', trim(p_note)) returning id into v_id;
  return v_id;
end $$;

create or replace function public.create_backcharge(p_project uuid, p_sub uuid, p_amount bigint, p_note text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_company uuid; v_pm uuid; v_id uuid;
begin
  select company_id, pm_id into v_company, v_pm from projects where id = p_project;
  if not (is_admin() or v_pm = public.uid()) then raise exception 'Only the job''s PM or an admin can back-charge a sub'; end if;
  if coalesce(trim(p_note), '') = '' then raise exception 'A back-charge needs a note saying what happened'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Enter the back-charge amount'; end if;
  insert into payouts (company_id, project_id, kind, payee_sub_id, amount, status, trigger, note, approved_by, approved_at)
  values (v_company, p_project, 'backcharge', p_sub, -p_amount, 'approved', 'backcharge', trim(p_note), public.uid(), now()) returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.create_advance(uuid, uuid, uuid, bigint, text) from public, anon;
revoke execute on function public.create_backcharge(uuid, uuid, bigint, text) from public, anon;
grant execute on function public.create_advance(uuid, uuid, uuid, bigint, text) to authenticated;
grant execute on function public.create_backcharge(uuid, uuid, bigint, text) to authenticated;

-- ================================================================ 6. Sub compliance: city business license
alter table subcontractors add column if not exists city_license_on_file boolean not null default false;
alter table subcontractors add column if not exists city_license_expires date;

-- ================================================================ 7. Final walkthrough sign-off + office follow-ups
alter table sign_requests drop constraint if exists sign_requests_document_type_check;
alter table sign_requests add constraint sign_requests_document_type_check check (document_type in ('sub_contract', 'change_order', 'completion'));

-- Office calls and emails the client 30 and 90 days after completion.
create or replace function public.on_project_completed_followups() returns trigger
language plpgsql security definer set search_path = public as $$
declare who uuid; v_client text;
begin
  if new.completed_at is not null and old.completed_at is null then
    select name into v_client from clients where id = new.client_id;
    for who in select * from office_task_recipients() loop
      insert into tasks (company_id, project_id, title, assignee_id, due_date, source, source_key) values
        (new.company_id, new.id, format('30-day check-in: call and email %s (%s)', v_client, new.name), who, (new.completed_at + interval '30 days')::date, 'followup', format('followup30:%s:%s', new.id, who)),
        (new.company_id, new.id, format('90-day check-in: call and email %s (%s); softscape warranty ends', v_client, new.name), who, (new.completed_at + interval '90 days')::date, 'followup', format('followup90:%s:%s', new.id, who))
      on conflict (source_key) do nothing;
    end loop;
  end if;
  return new;
end $$;
revoke execute on function public.on_project_completed_followups() from public, anon, authenticated;
create trigger projects_completed_followups after update on projects for each row execute function public.on_project_completed_followups();

-- ================================================================ 8. Sub scorecard
create or replace view sub_scorecard with (security_invoker = true) as
select s.id as subcontractor_id, s.company_name,
  (select count(distinct sc.project_id) from sub_contracts sc where sc.subcontractor_id = s.id) as jobs,
  (select count(*) from schedule_items si where si.subcontractor_id = s.id
     and ((si.done_at is not null and si.done_at::date > si.end_date) or (si.done_at is null and si.end_date < current_date))) as late_items,
  (select count(*) from punch_items pi where pi.subcontractor_id = s.id) as punch_items,
  (select count(*) from warranty_tickets w where w.subcontractor_id = s.id) as callbacks,
  (select count(*) from payouts po where po.payee_sub_id = s.id and po.kind = 'backcharge' and po.status <> 'void') as backcharges,
  (select coalesce(-sum(po.amount), 0) from payouts po where po.payee_sub_id = s.id and po.kind = 'backcharge' and po.status <> 'void')::bigint as backcharge_total
from subcontractors s;
grant select on sub_scorecard to authenticated;

-- ================================================================ 9. Monthly sales goals (set by Tim)
create table if not exists sales_goals (
  company_id uuid not null references companies(id),
  profile_id uuid not null references profiles(id) on update cascade,
  month      date not null check (extract(day from month) = 1),
  amount     bigint not null check (amount >= 0),
  primary key (company_id, profile_id, month)
);
alter table sales_goals enable row level security;
create policy sales_goals_read on sales_goals for select using (is_office() or profile_id = public.uid());
create policy sales_goals_admin on sales_goals for all using (is_admin()) with check (is_admin());
grant select, insert, update, delete on sales_goals to authenticated;

-- Sold this month vs goal, per salesperson and company.
create or replace view sales_vs_goal with (security_invoker = true) as
select g.company_id, g.profile_id, g.month, g.amount as goal,
  coalesce((select sum(project_contract(p.id)) from projects p
             where p.company_id = g.company_id and p.salesperson_id = g.profile_id
               and p.sold_at >= g.month and p.sold_at < g.month + interval '1 month'), 0)::bigint as sold
from sales_goals g;
grant select on sales_vs_goal to authenticated;

-- ================================================================ 10. Someone booked by both companies at once (Mark)
create or replace function public.schedule_conflicts(p_profile uuid, p_at timestamptz, p_ignore_lead uuid default null)
returns table (company text, what text, at timestamptz)
language sql stable security definer set search_path = public as $$
  select cm.display_name, 'Consultation', l.consult_at from leads l join companies cm on cm.id = l.company_id
   where l.salesperson_id = p_profile and l.consult_at between p_at - interval '2 hours' and p_at + interval '2 hours'
     and (p_ignore_lead is null or l.id <> p_ignore_lead) and is_staff()
  union all
  select cm.display_name, 'Job walk', p.job_walk_at from projects p join companies cm on cm.id = p.company_id
   where p_profile in (p.salesperson_id, p.pm_id) and p.job_walk_at between p_at - interval '2 hours' and p_at + interval '2 hours' and is_staff()
$$;
revoke execute on function public.schedule_conflicts(uuid, timestamptz, uuid) from public, anon;
grant execute on function public.schedule_conflicts(uuid, timestamptz, uuid) to authenticated;
-- mark_quote_sold (updated)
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
         countersigned_at = now(), countersigned_by = coalesce(pr.salesperson_id, public.uid()) where id = p_quote;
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
    select pr.company_id, pr.id, format('Set the job walk date with %s', c.name), pr.salesperson_id, public.uid(),
           current_date + 1, 'job_walk', format('job_walk:%s', pr.id)
      from clients c where c.id = pr.client_id
    on conflict (source_key) do nothing;
  end if;
end $$;

-- on_milestone_paid (updated)
create or replace function public.on_milestone_paid(p_milestone uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  m record; pr record; v_contract bigint; v_cost numeric; v_first uuid; v_last uuid; v_mid uuid;
  v_base bigint; v_rate numeric; v_dock numeric; v_total bigint; v_part bigint; v_split jsonb; v_note text;
begin
  select * into m from payment_milestones where id = p_milestone;
  select * into pr from projects where id = m.project_id;
  v_contract := project_contract(pr.id);
  v_cost := project_cost_pct(pr.id);
  v_base := commission_base(pr.id);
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
    v_total := round(v_base * v_rate);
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
    if m.id = v_first then perform queue_payout(pr.company_id, pr.id, 'pm_commission', pr.pm_id, null, round(v_base * (v_split->>'start')::numeric)::bigint, 'awaiting_office', 'start_payment', format('pm1:%s', pr.id)); end if;
    if m.id = v_last then perform queue_payout(pr.company_id, pr.id, 'pm_commission', pr.pm_id, null, round(v_base * (v_split->>'final')::numeric)::bigint, 'awaiting_office', 'final_payment', format('pm2:%s', pr.id)); end if;
  end if;
end $$;

-- on_project_completed (updated)
create or replace function public.on_project_completed() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_split jsonb;
begin
  if new.completed_at is not null and old.completed_at is null and new.pm_id is not null then
    select coalesce(cs.pm_split, '{"start":0.0175,"final":0.0175,"closing":0.01}') into v_split
      from profiles p left join commission_settings cs on cs.profile_id = p.id where p.id = new.pm_id;
    perform queue_payout(new.company_id, new.id, 'pm_commission', new.pm_id, null,
                         round(commission_base(new.id) * (v_split->>'closing')::numeric)::bigint, 'awaiting_office', 'closing_signatures', format('pm3:%s', new.id));
  end if;
  return new;
end $$;

-- payout_checklist (updated)
create or replace function public.payout_checklist(p_payout uuid)
returns table (check_name text, ok boolean, blocking boolean, detail text)
language plpgsql stable security definer set search_path = public as $$
declare po record; s record; c record; v_signed boolean;
begin
  select * into po from payouts where id = p_payout;
  if po.kind <> 'sub_payment' then return; end if;
  if not (is_staff() and can_see_project(po.project_id)) then return; end if;
  select * into s from subcontractors where id = po.payee_sub_id;
  select * into c from companies where id = po.company_id;
  select exists (select 1 from sub_contracts where project_id = po.project_id and subcontractor_id = po.payee_sub_id and status = 'signed') into v_signed;

  return query select 'Subcontract signed'::text, v_signed, true, case when v_signed then 'Signed' else 'Not signed: send the signing link' end;
  return query select 'CSLB license current', s.license_expires is null or s.license_expires >= current_date, s.license_expires is not null,
    case when s.license_expires is null then 'No expiry date on file' when s.license_expires < current_date then format('Expired %s', s.license_expires) else format('Good until %s', s.license_expires) end;
  return query select 'General liability current', s.insurance_gl_expires is null or s.insurance_gl_expires >= current_date, s.insurance_gl_expires is not null,
    case when s.insurance_gl_expires is null then 'No certificate date on file' when s.insurance_gl_expires < current_date then format('Expired %s', s.insurance_gl_expires) else format('Good until %s', s.insurance_gl_expires) end;
  return query select 'Workers'' comp current', s.insurance_wc_expires is not null and s.insurance_wc_expires >= current_date, true,
    case when s.insurance_wc_expires is null then 'Required: no certificate date on file' when s.insurance_wc_expires < current_date then format('Expired %s', s.insurance_wc_expires) else format('Good until %s', s.insurance_wc_expires) end;
  return query select 'City business license on file', s.city_license_on_file, false,
    case when s.city_license_on_file then coalesce('Good until ' || s.city_license_expires::text, 'On file') else 'Not on file' end;
  return query select 'Additional insured endorsement', s.additional_insured, false, case when s.additional_insured then 'On file' else 'Not on file (a certificate alone doesn''t name you)' end;
  return query select 'W-9 on file', s.w9_on_file, false, case when s.w9_on_file then 'On file' else 'Missing: needed for the 1099' end;
  if c.require_lien_waivers then
    return query select 'Conditional lien waiver signed',
      exists (select 1 from lien_waivers w where w.payout_id = po.id and w.kind like 'conditional%' and w.status = 'signed'), true,
      'California Civil Code 8132 / 8136 form';
  end if;
  return query select 'PM okayed', po.pm_okayed_at is not null or po.status in ('awaiting_office', 'approved', 'paid'), false,
    case when po.pm_okayed_at is not null then 'Okayed' else 'Waiting on the PM' end;
end $$;

-- enforce_signed_before_payout (updated)
create or replace function public.enforce_signed_before_payout() returns trigger
language plpgsql set search_path = public as $$
declare s record; c record;
begin
  if new.kind = 'sub_payment' and new.status in ('approved', 'paid') and (tg_op = 'INSERT' or old.status not in ('approved', 'paid')) then
    if new.sub_milestone_id is not null then
      if not exists (select 1 from sub_milestones sm join sub_contracts sc on sc.id = sm.sub_contract_id
                     where sm.id = new.sub_milestone_id and sc.status = 'signed') then
        raise exception 'Subcontract not signed: payment cannot be approved';
      end if;
    elsif not exists (select 1 from sub_contracts sc where sc.project_id = new.project_id
                      and sc.subcontractor_id = new.payee_sub_id and sc.status = 'signed') then
      raise exception 'Subcontract not signed: payment cannot be approved';
    end if;
    select * into s from subcontractors where id = new.payee_sub_id;
    if s.license_expires < current_date then raise exception 'Sub''s CSLB license expired on %: payment on hold', s.license_expires; end if;
    if s.insurance_gl_expires < current_date then raise exception 'Sub''s general liability insurance expired on %: payment on hold', s.insurance_gl_expires; end if;
    if s.insurance_wc_expires is null then raise exception 'No workers'' comp certificate on file for this sub: payment on hold'; end if;
    if s.insurance_wc_expires < current_date then raise exception 'Sub''s workers'' comp expired on %: payment on hold', s.insurance_wc_expires; end if;
    select * into c from companies where id = new.company_id;
    if c.require_lien_waivers and not exists (select 1 from lien_waivers w where w.payout_id = new.id and w.kind like 'conditional%' and w.status = 'signed') then
      raise exception 'Conditional lien waiver not signed: payment on hold';
    end if;
  end if;
  return new;
end $$;

-- create_sign_request (updated)
create or replace function public.create_sign_request(p_type text, p_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_project uuid; v_role text; v_token uuid;
begin
  if p_type = 'sub_contract' then
    select project_id into v_project from sub_contracts where id = p_id and status <> 'signed';
    v_role := 'subcontractor';
  elsif p_type = 'change_order' then
    select project_id into v_project from change_orders
     where id = p_id and type = 'client_billed' and status in ('approved', 'sent');
    v_role := 'client';
  elsif p_type = 'completion' then
    select id into v_project from projects where id = p_id and completed_at is null and status not in ('quoting', 'cancelled');
    v_role := 'client';
  else
    raise exception 'Unknown document type %', p_type;
  end if;
  if v_project is null then raise exception 'This can''t be sent for signature (already signed or completed, still a draft, or internal)'; end if;
  if not (is_staff() and can_edit_project(v_project)) then raise exception 'You can''t send this for signature'; end if;

  select token into v_token from sign_requests
   where document_type = p_type and document_id = p_id and signed_at is null and expires_at > now()
   order by created_at desc limit 1;
  if v_token is null then
    insert into sign_requests (document_type, document_id, project_id, signer_role, created_by)
    values (p_type, p_id, v_project, v_role, public.uid()) returning token into v_token;
  end if;
  if p_type = 'change_order' then update change_orders set status = 'sent' where id = p_id and status = 'approved'; end if;
  if p_type = 'sub_contract' then update sub_contracts set status = 'sent', sent_at = coalesce(sent_at, now()) where id = p_id and status = 'draft'; end if;
  return v_token;
end $$;

-- get_sign_request (updated)
create or replace function public.get_sign_request(p_token uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; v jsonb; co record;
begin
  select sr.*, p.name as project_name, c.name as client_name, pp.street, pp.city,
         cm.display_name as company, cm.cslb_license, cm.phone as company_phone, cm.brand_color, cm.slug as company_slug
    into r
    from sign_requests sr join projects p on p.id = sr.project_id join clients c on c.id = p.client_id
    left join properties pp on pp.id = p.property_id join companies cm on cm.id = p.company_id
   where sr.token = p_token;
  if not found then return jsonb_build_object('error', 'This signing link is not valid.'); end if;
  if r.signed_at is null and r.expires_at < now() then return jsonb_build_object('error', 'This signing link has expired. Ask the office for a new one.'); end if;

  v := jsonb_build_object('type', r.document_type, 'signed_at', r.signed_at, 'signer_name', r.signer_name,
    'company', r.company, 'company_slug', r.company_slug, 'cslb_license', r.cslb_license, 'company_phone', r.company_phone,
    'brand_color', r.brand_color, 'project', r.project_name, 'client', r.client_name,
    'address', concat_ws(', ', r.street, r.city));

  if r.document_type = 'sub_contract' then
    select v || jsonb_build_object(
      'subcontractor', s.company_name, 'sub_license', s.cslb_license,
      'lines', coalesce((select jsonb_agg(jsonb_build_object('description', l.description, 'quantity', l.quantity, 'unit', l.unit,
                 'unit_cost', l.unit_cost, 'total', round(l.quantity * l.unit_cost)) order by l.description)
               from sub_contract_lines l where l.sub_contract_id = sc.id), '[]'),
      'milestones', coalesce((select jsonb_agg(jsonb_build_object('name', m.name, 'amount', m.amount) order by pm.sort)
               from sub_milestones m left join payment_milestones pm on pm.id = m.client_milestone_id
               where m.sub_contract_id = sc.id), '[]'),
      'total', (select coalesce(sum(round(l.quantity * l.unit_cost)), 0) from sub_contract_lines l where l.sub_contract_id = sc.id))
      into v
      from sub_contracts sc join subcontractors s on s.id = sc.subcontractor_id where sc.id = r.document_id;
  elsif r.document_type = 'completion' then
    v := v || jsonb_build_object(
      'title', 'Project completion',
      'statements', jsonb_build_array(
        'We walked the finished project together.',
        'The work in my contract and signed change orders is complete, except any open punch list items listed here.',
        'Open punch list items will be finished at no extra cost.',
        'My warranty starts on the date I sign: 90 days for plants and softscape, 1 year for hardscape, irrigation and lighting.'),
      'open_punch', coalesce((select jsonb_agg(pi.description) from punch_items pi where pi.project_id = r.project_id and pi.done_at is null), '[]'),
      'warranty_softscape_until', (coalesce(r.signed_at, now()) + interval '90 days')::date,
      'warranty_hardscape_until', (coalesce(r.signed_at, now()) + interval '1 year')::date);
  else
    select * into co from change_orders where id = r.document_id;
    v := v || jsonb_build_object('number', co.number, 'title', co.title, 'reason', co.reason,
      'lines', coalesce((select jsonb_agg(jsonb_build_object('description', l.description, 'quantity', l.quantity, 'unit', l.unit,
                 'unit_price', l.unit_price, 'total', round(l.quantity * l.unit_price)))
               from change_order_lines l where l.change_order_id = co.id), '[]'),
      'total', (select coalesce(sum(round(l.quantity * l.unit_price)), 0) from change_order_lines l where l.change_order_id = co.id));
  end if;
  return v;
end $$;

-- sign_document (updated)
create or replace function public.sign_document(p_token uuid, p_name text, p_agree boolean, p_user_agent text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; v_ip inet;
begin
  if not coalesce(p_agree, false) then raise exception 'Please tick the box to agree before signing.'; end if;
  if length(trim(coalesce(p_name, ''))) < 3 then raise exception 'Please type your full name to sign.'; end if;
  select * into r from sign_requests where token = p_token for update;
  if not found then raise exception 'This signing link is not valid.'; end if;
  if r.signed_at is not null then raise exception 'This was already signed on %.', to_char(r.signed_at at time zone 'America/Los_Angeles', 'Mon DD, YYYY'); end if;
  if r.expires_at < now() then raise exception 'This signing link has expired. Ask the office for a new one.'; end if;

  begin
    v_ip := split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1)::inet;
  exception when others then v_ip := null;
  end;

  update sign_requests set signed_at = now(), signer_name = trim(p_name) where token = p_token;
  insert into signatures (document_type, document_id, signer_name, signer_role, signed_at, ip_address, user_agent)
  values (case when r.document_type = 'completion' then 'completion_signoff' else r.document_type end, r.document_id, trim(p_name), r.signer_role, now(), v_ip, left(p_user_agent, 400));

  if r.document_type = 'sub_contract' then
    update sub_contracts set status = 'signed', signed_at = now() where id = r.document_id;
  elsif r.document_type = 'completion' then
    update projects set completed_at = now(), status = 'complete' where id = r.document_id and completed_at is null;
  else
    update change_orders set status = 'client_signed', client_signed_at = now() where id = r.document_id;
  end if;
  return jsonb_build_object('ok', true, 'signed_at', now());
end $$;

-- daily_reminders (updated)
create or replace function public.daily_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0; r record; who uuid; v_level text;
begin
  for r in
    select s.id, s.company_name, d.label, d.expires
      from subcontractors s
      cross join lateral (values ('CSLB license', s.license_expires), ('general liability', s.insurance_gl_expires), ('workers'' comp', s.insurance_wc_expires)) d(label, expires)
     where s.active and d.expires is not null and d.expires <= current_date + 60
  loop
    v_level := case when r.expires < current_date then 'expired' when r.expires <= current_date + 7 then '7' when r.expires <= current_date + 30 then '30' else '60' end;
    for who in select * from office_task_recipients() loop
      insert into tasks (title, assignee_id, due_date, source, source_key)
      values (case when v_level = 'expired' then format('%s %s EXPIRED %s: payments on hold until renewed', r.company_name, r.label, r.expires)
                   else format('%s %s expires %s (%s days): ask for the renewal', r.company_name, r.label, r.expires, v_level) end,
              who, current_date, 'compliance', format('compliance:%s:%s:%s:%s:%s', r.id, r.label, r.expires, v_level, who))
      on conflict (source_key) do nothing;
      if found then n := n + 1; end if;
    end loop;
  end loop;

  for r in
    select po.id, po.amount, po.due_by, s.company_name, c.name as client
      from payouts po join subcontractors s on s.id = po.payee_sub_id
      join projects pr on pr.id = po.project_id join clients c on c.id = pr.client_id
     where po.kind = 'sub_payment' and po.status not in ('paid', 'void') and po.due_by < current_date
  loop
    for who in select * from office_task_recipients() loop
      insert into tasks (title, assignee_id, due_date, source, source_key)
      values (format('Overdue sub payment: %s %s for %s (due %s, CA 7-day rule)', r.company_name, to_char(r.amount / 100.0, 'FM$999,999,990.00'), r.client, r.due_by),
              who, current_date, 'sub_pay_overdue', format('subpay:%s:%s', r.id, who))
      on conflict (source_key) do nothing;
      if found then n := n + 1; end if;
    end loop;
  end loop;
  -- Quotes are priced for 30 days and dead after 90: decline the quote, close its follow-ups, mark the lead lost.
  for r in
    select q.id, q.project_id from quotes q
     where q.kind = 'install' and q.status = 'sent' and q.sent_at < now() - interval '90 days'
  loop
    update quotes set status = 'declined' where id = r.id;
    update tasks set status = 'done', done_at = now() where project_id = r.project_id and source = 'quote_followup' and status = 'open';
    update leads set status = 'lost', lost_reason = coalesce(lost_reason, 'Quote expired (90 days)')
     where (project_id = r.project_id or id = (select lead_id from projects where id = r.project_id)) and status in ('new', 'consult_booked', 'quoted');
    n := n + 1;
  end loop;
  return n;
end $$;
