-- Build Now: payment-ready controls, 7-day sub pay clock, compliance reminders, job cost & WIP, contract checklist.

-- ---------------------------------------------------------------- subcontractor compliance
alter table subcontractors add column if not exists additional_insured boolean not null default false;

-- Lien waivers: available per company, off until turned on.
alter table companies add column if not exists require_lien_waivers boolean not null default false;

create table if not exists lien_waivers (
  id          uuid primary key default gen_random_uuid(),
  payout_id   uuid not null references payouts(id) on delete cascade,
  kind        text not null check (kind in ('conditional_progress', 'unconditional_progress', 'conditional_final', 'unconditional_final')),
  status      text not null default 'requested' check (status in ('requested', 'signed', 'void')),
  signed_at   timestamptz,
  signer_name text,
  created_at  timestamptz not null default now(),
  unique (payout_id, kind)
);
alter table lien_waivers enable row level security;
create policy lien_waivers_read on lien_waivers for select using (is_staff());
create policy lien_waivers_admin on lien_waivers for all using (is_admin()) with check (is_admin());
grant select, insert, update, delete on lien_waivers to authenticated;

-- What stands between a sub payout and being paid. Returns one row per check.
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
  return query select 'Workers'' comp current', s.insurance_wc_expires is null or s.insurance_wc_expires >= current_date, s.insurance_wc_expires is not null,
    case when s.insurance_wc_expires is null then 'No date on file (or exempt)' when s.insurance_wc_expires < current_date then format('Expired %s', s.insurance_wc_expires) else format('Good until %s', s.insurance_wc_expires) end;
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
grant execute on function public.payout_checklist(uuid) to authenticated;

-- Approval is blocked by: unsigned contract, any EXPIRED date on file, missing required lien waiver.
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
    if s.insurance_wc_expires < current_date then raise exception 'Sub''s workers'' comp expired on %: payment on hold', s.insurance_wc_expires; end if;
    select * into c from companies where id = new.company_id;
    if c.require_lien_waivers and not exists (select 1 from lien_waivers w where w.payout_id = new.id and w.kind like 'conditional%' and w.status = 'signed') then
      raise exception 'Conditional lien waiver not signed: payment on hold';
    end if;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------- 7-day sub pay clock (BPC 7108.5)
alter table payouts add column if not exists due_by date;

create or replace function public.set_sub_payout_due() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'sub_payment' and new.due_by is null then
    new.due_by := current_date + 7;  -- queued when the client's payment settles the milestone / change order
  end if;
  return new;
end $$;
revoke execute on function public.set_sub_payout_due() from public, anon, authenticated;
create trigger payouts_due_by before insert on payouts for each row execute function public.set_sub_payout_due();

-- ---------------------------------------------------------------- reminders (run daily)
-- Compliance documents expiring in 60 / 30 / 7 days (or expired), and sub payments past the 7-day clock,
-- become tasks for the office manager role (admins without owner hand-offs, else all admins).
create or replace function public.office_task_recipients() returns setof uuid
language sql stable security definer set search_path = public as $$
  with office as (
    select distinct m.profile_id from memberships m join profiles p on p.id = m.profile_id
     where m.role = 'admin' and p.active and not p.receives_owner_tasks
  )
  select profile_id from office
  union all
  select distinct m.profile_id from memberships m where m.role = 'admin' and not exists (select 1 from office);
$$;
revoke execute on function public.office_task_recipients() from public, anon, authenticated;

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
  return n;
end $$;
revoke execute on function public.daily_reminders() from public, anon, authenticated;

-- ---------------------------------------------------------------- job cost panel & WIP
-- Budget = cost in the sold quote. Committed = sub contracts + approved/signed sub change order cost + receipts.
-- Incurred = sub payouts queued (any status but void) + receipts. Paid = paid sub payouts + receipts.
create or replace view project_cost_summary with (security_invoker = true) as
select p.id as project_id, p.company_id, p.status,
  coalesce((select sum(round(ql.quantity * ql.unit_price)) from quotes q join quote_lines ql on ql.quote_id = q.id
            where q.project_id = p.id and q.kind = 'install' and q.status = 'countersigned' and (not ql.is_option or ql.option_selected)), 0)::bigint as contract,
  coalesce((select sum(round(ql.quantity * ql.unit_cost)) from quotes q join quote_lines ql on ql.quote_id = q.id
            where q.project_id = p.id and q.kind = 'install' and q.status = 'countersigned' and (not ql.is_option or ql.option_selected)), 0)::bigint as budget_cost,
  coalesce((select sum(round(l.quantity * l.unit_price)) from change_orders co join change_order_lines l on l.change_order_id = co.id
            where co.project_id = p.id and co.type = 'client_billed' and co.status = 'client_signed'), 0)::bigint as co_price,
  coalesce((select sum(round(l.quantity * l.unit_cost)) from change_orders co join change_order_lines l on l.change_order_id = co.id
            where co.project_id = p.id and co.status in ('approved', 'sent', 'client_signed')), 0)::bigint as co_cost,
  coalesce((select sum(round(l.quantity * l.unit_cost)) from change_orders co join change_order_lines l on l.change_order_id = co.id
            where co.project_id = p.id and co.status = 'draft'), 0)::bigint as pending_co_cost,
  coalesce((select sum(round(l.quantity * l.unit_cost)) from sub_contracts sc join sub_contract_lines l on l.sub_contract_id = sc.id
            where sc.project_id = p.id), 0)::bigint as sub_contracts,
  coalesce((select sum(amount) from receipts r where r.project_id = p.id), 0)::bigint as receipts,
  coalesce((select sum(amount) from payouts po where po.project_id = p.id and po.kind = 'sub_payment' and po.status <> 'void'), 0)::bigint as sub_incurred,
  coalesce((select sum(amount) from payouts po where po.project_id = p.id and po.kind = 'sub_payment' and po.status = 'paid'), 0)::bigint as sub_paid,
  coalesce((select sum(amount) from client_payments cp where cp.project_id = p.id and cp.design_contract_id is null), 0)::bigint as billed_paid,
  coalesce((select sum(amount) from payment_milestones m where m.project_id = p.id and m.status in ('invoiced', 'paid')), 0)::bigint as invoiced
from projects p;
grant select on project_cost_summary to authenticated;

-- ---------------------------------------------------------------- California contract checklist
alter table quotes add column if not exists contract_checklist jsonb not null default '{}';
alter table quotes add column if not exists client_is_65_plus boolean not null default false;
