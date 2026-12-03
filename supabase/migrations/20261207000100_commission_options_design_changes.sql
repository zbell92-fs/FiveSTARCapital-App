-- 1. Option (off by default): credit change orders reduce the sales/PM commission base.
-- 2. Per-project "no commission" flag (e.g. at-cost or house jobs).
-- 3. Design changes after the final design meeting: billed hourly ($150/hr) with a 2-hour minimum.

-- ---------------------------------------------------------------- 1. Credit change orders
alter table companies add column if not exists credit_cos_reduce_commission boolean not null default false;

create or replace function public.commission_base(p_project uuid) returns bigint
language sql stable security definer set search_path = public as $$
  select (select coalesce(sum(round(l.quantity * l.unit_price)), 0)
            from quotes q join quote_lines l on l.quote_id = q.id
           where q.project_id = p_project and q.kind = 'install' and q.status = 'countersigned'
             and (not l.is_option or l.option_selected) and not l.pass_through)::bigint
       + case when (select cm.credit_cos_reduce_commission from projects p join companies cm on cm.id = p.company_id where p.id = p_project)
              then (select coalesce(sum(least(t.total, 0)), 0) from (
                      select sum(round(l.quantity * l.unit_price)) as total
                        from change_orders co join change_order_lines l on l.change_order_id = co.id
                       where co.project_id = p_project and co.type = 'client_billed' and co.status = 'client_signed'
                       group by co.id) t)::bigint
              else 0 end
$$;
revoke execute on function public.commission_base(uuid) from public, anon;

create or replace function public.set_company_option(p_company uuid, p_key text, p_value jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from memberships m where m.profile_id = public.uid() and m.company_id = p_company and m.role = 'admin') then
    raise exception 'Only an admin can change company settings';
  end if;
  if p_key = 'credit_cos_reduce_commission' then
    update companies set credit_cos_reduce_commission = (p_value #>> '{}')::boolean where id = p_company;
  elsif p_key = 'design_hourly_rate' then
    update companies set design_hourly_rate = (p_value #>> '{}')::bigint where id = p_company;
  elsif p_key = 'design_min_hours' then
    update companies set design_min_hours = (p_value #>> '{}')::numeric where id = p_company;
  else raise exception 'Unknown setting %', p_key; end if;
end $$;
revoke execute on function public.set_company_option(uuid, text, jsonb) from public, anon;
grant execute on function public.set_company_option(uuid, text, jsonb) to authenticated;

-- ---------------------------------------------------------------- 2. No-commission jobs
alter table projects add column if not exists no_commission boolean not null default false;

create or replace function public.skip_no_commission() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind in ('sales_commission', 'pm_commission', 'co_commission', 'co_bonus')
     and new.project_id is not null and (select no_commission from projects where id = new.project_id) then
    return null;
  end if;
  return new;
end $$;
drop trigger if exists a_skip_no_commission on payouts;
create trigger a_skip_no_commission before insert on payouts for each row execute function public.skip_no_commission();

-- Only admins may flip the flag (it changes people's pay).
create or replace function public.guard_no_commission() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.no_commission is distinct from old.no_commission and public.uid() is not null and not is_admin() then
    raise exception 'Only an admin can mark a job no-commission';
  end if;
  return new;
end $$;
drop trigger if exists guard_no_commission on projects;
create trigger guard_no_commission before update of no_commission on projects for each row execute function public.guard_no_commission();

-- ---------------------------------------------------------------- 3. Design changes billed hourly
alter table companies add column if not exists design_hourly_rate bigint not null default 15000;
alter table companies add column if not exists design_min_hours numeric(5,2) not null default 2;

create table if not exists design_changes (
  id                 uuid primary key default gen_random_uuid(),
  design_contract_id uuid not null references design_contracts(id) on delete cascade,
  project_id         uuid not null references projects(id) on delete cascade,
  description        text not null check (length(trim(description)) > 0),
  hours              numeric(6,2) not null check (hours > 0),
  billed_hours       numeric(6,2) not null,
  rate               bigint not null,
  amount             bigint not null,
  paid_at            timestamptz,
  created_by         uuid references profiles(id) on update cascade,
  created_at         timestamptz not null default now()
);
alter table design_changes enable row level security;
create policy design_changes_read on design_changes for select using (is_staff() and can_see_project(project_id));
grant select on design_changes to authenticated;

alter table client_payments add column if not exists design_change_id uuid references design_changes(id);

create or replace function public.bill_design_change(p_design uuid, p_hours numeric, p_description text) returns bigint
language plpgsql security definer set search_path = public as $$
declare dc record; c record; v_billed numeric; v_amount bigint;
begin
  select d.*, p.company_id into dc from design_contracts d join projects p on p.id = d.project_id where d.id = p_design;
  if not found then raise exception 'Design contract not found'; end if;
  if not (is_staff() and can_edit_project(dc.project_id)) then raise exception 'You can''t bill this design'; end if;
  if coalesce(p_hours, 0) <= 0 then raise exception 'Enter the hours spent'; end if;
  select * into c from companies where id = dc.company_id;
  v_billed := greatest(p_hours, c.design_min_hours);
  v_amount := round(v_billed * c.design_hourly_rate);
  insert into design_changes (design_contract_id, project_id, description, hours, billed_hours, rate, amount, created_by)
  values (p_design, dc.project_id, trim(p_description), p_hours, v_billed, c.design_hourly_rate, v_amount, public.uid());
  return v_amount;
end $$;
revoke execute on function public.bill_design_change(uuid, numeric, text) from public, anon;
grant execute on function public.bill_design_change(uuid, numeric, text) to authenticated;

-- A payment against a design change is an "additional design" payment (designer earns 60% pre-tax) and marks it paid.
create or replace function public.design_change_payment() returns trigger
language plpgsql security definer set search_path = public as $$
declare d record;
begin
  if new.design_change_id is null then return new; end if;
  select * into d from design_changes where id = new.design_change_id;
  new.design_contract_id := d.design_contract_id;
  new.design_stage := 'additional';
  new.project_id := d.project_id;
  return new;
end $$;
drop trigger if exists a_design_change_payment on client_payments;
create trigger a_design_change_payment before insert on client_payments for each row execute function public.design_change_payment();

create or replace function public.design_change_paid() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.design_change_id is not null then
    update design_changes dc set paid_at = now()
     where dc.id = new.design_change_id and dc.paid_at is null
       and (select coalesce(sum(amount), 0) from client_payments where design_change_id = dc.id) >= dc.amount;
  end if;
  return new;
end $$;
drop trigger if exists design_change_paid on client_payments;
create trigger design_change_paid after insert on client_payments for each row execute function public.design_change_paid();
