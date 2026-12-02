-- Design contracts (their own contract): 10% deposit / 50% at concept meeting / 40% at final.
-- Designer earns 60% and the salesperson 20% of the design price, each half when the concept payment is in
-- and half when the final payment is in. Additional design invoices: designer earns 60% once paid.
-- Planting plans (a line on the install quote): designer earns a flat $350 when the plan is delivered.

create table design_contracts (
  id             uuid primary key default gen_random_uuid(),
  project_id     uuid not null unique references projects(id) on delete cascade,
  designer_id    uuid references profiles(id) on update cascade,
  price          bigint not null check (price > 0),
  status         text not null default 'active' check (status in ('active', 'complete', 'cancelled')),
  concept_meeting_at timestamptz,
  final_at       timestamptz,
  created_by     uuid references profiles(id) on update cascade,
  created_at     timestamptz not null default now()
);
alter table design_contracts enable row level security;
create policy design_read on design_contracts for select using (is_staff() and can_see_project(project_id) or designer_id = auth.uid());
create policy design_write on design_contracts for all using (can_edit_project(project_id)) with check (can_edit_project(project_id));
grant select, insert, update, delete on design_contracts to authenticated;

alter table client_payments add column if not exists design_contract_id uuid references design_contracts(id);
alter table client_payments add column if not exists design_stage text check (design_stage in ('deposit', 'concept', 'final', 'additional'));

create or replace function public.design_stage_amount(p_price bigint, p_stage text) returns bigint
language sql immutable as $$
  select case p_stage when 'deposit' then round(p_price * 0.10) when 'concept' then round(p_price * 0.50)
                      else p_price - round(p_price * 0.10) - round(p_price * 0.50) end::bigint
$$;

create or replace function public.on_design_payment() returns trigger
language plpgsql security definer set search_path = public as $$
declare dc record; pr record; v_paid bigint; v_due bigint; v_des bigint; v_sales bigint; v_sales_rate numeric;
begin
  if new.design_contract_id is null or new.design_stage is null then return new; end if;
  select * into dc from design_contracts where id = new.design_contract_id;
  select * into pr from projects where id = dc.project_id;

  if new.design_stage = 'additional' then
    perform queue_payout(pr.company_id, pr.id, 'design_payout', dc.designer_id, null, round(new.amount * 0.60)::bigint,
                         'awaiting_office', 'additional_design', format('adddesign:%s', new.id));
    return new;
  end if;
  if new.design_stage not in ('concept', 'final') then return new; end if;

  select coalesce(sum(amount), 0) into v_paid from client_payments where design_contract_id = dc.id and design_stage = new.design_stage;
  v_due := design_stage_amount(dc.price, new.design_stage);
  if v_paid < v_due then return new; end if;

  -- each half: designer 30% of price, salesperson 10% (final half takes any rounding remainder)
  v_des := round(dc.price * 0.30);
  v_sales := round(dc.price * 0.10);
  if new.design_stage = 'final' then
    v_des := round(dc.price * 0.60) - round(dc.price * 0.30);
    v_sales := round(dc.price * 0.20) - round(dc.price * 0.10);
  end if;
  select coalesce(cs.sales_rate, 0.08) into v_sales_rate from commission_settings cs where cs.profile_id = pr.salesperson_id;
  perform queue_payout(pr.company_id, pr.id, 'design_payout', dc.designer_id, null, v_des, 'awaiting_office',
                       format('design_%s', new.design_stage), format('design:%s:%s', dc.id, new.design_stage));
  if coalesce(v_sales_rate, 0.08) > 0 then  -- people with a 0% sales rate (Mark) earn no design commission either
    perform queue_payout(pr.company_id, pr.id, 'sales_commission', pr.salesperson_id, null, v_sales, 'awaiting_office',
                         format('design_%s', new.design_stage), format('designsales:%s:%s', dc.id, new.design_stage));
  end if;
  if new.design_stage = 'concept' then update design_contracts set concept_meeting_at = coalesce(concept_meeting_at, now()) where id = dc.id; end if;
  if new.design_stage = 'final' then update design_contracts set final_at = coalesce(final_at, now()), status = 'complete' where id = dc.id; end if;
  return new;
end $$;
revoke execute on function public.on_design_payment() from public, anon, authenticated;
create trigger client_payment_design after insert on client_payments for each row execute function public.on_design_payment();

-- Planting plan delivered: flat $350 to the designer (once per project).
create or replace function public.planting_plan_delivered(p_project uuid, p_designer uuid) returns void
language plpgsql security definer set search_path = public as $$
declare pr record;
begin
  if not can_edit_project(p_project) then raise exception 'You can''t update this project'; end if;
  if not exists (select 1 from memberships where profile_id = p_designer and role = 'designer') then raise exception 'Choose a designer'; end if;
  select * into pr from projects where id = p_project;
  perform queue_payout(pr.company_id, pr.id, 'planting_plan', p_designer, null, 35000, 'awaiting_office', 'planting_plan_delivered',
                       format('plant:%s', pr.id));
end $$;
revoke execute on function public.planting_plan_delivered(uuid, uuid) from public, anon;
grant execute on function public.planting_plan_delivered(uuid, uuid) to authenticated;
