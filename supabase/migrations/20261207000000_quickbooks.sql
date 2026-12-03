-- QuickBooks export: each company has its own QuickBooks file, so every export is for ONE company.
-- Files follow QuickBooks Online's own import layouts (Customers, Vendors, Invoices, Bills), plus a vendor credits list
-- and a payments list for matching deposits. Rows can be marked exported so the next export only brings new ones.
-- Only admins and office support (who see costs) can export.

alter table companies add column if not exists qb_income_account        text not null default 'Landscape Installation Income';
alter table companies add column if not exists qb_design_income_account text not null default 'Design Income';
alter table companies add column if not exists qb_item_name             text not null default 'Landscape Installation';
alter table companies add column if not exists qb_design_item_name      text not null default 'Landscape Design';
alter table companies add column if not exists qb_sub_account           text not null default 'Subcontractors';
alter table companies add column if not exists qb_commission_account    text not null default 'Commissions';
alter table companies add column if not exists qb_design_cost_account   text not null default 'Design Contractors';
alter table companies add column if not exists qb_advance_account       text not null default 'Contractor Advances';

alter table client_payments add column if not exists qb_exported_at timestamptz;
alter table payouts         add column if not exists qb_exported_at timestamptz;

create table if not exists qb_exports (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid not null references companies(id),
  kind        text not null,
  from_date   date,
  to_date     date,
  only_new    boolean not null,
  row_count   int not null,
  created_by  uuid references profiles(id) on update cascade,
  created_at  timestamptz not null default now()
);
alter table qb_exports enable row level security;
grant select on qb_exports to authenticated;

create or replace function public.can_export_books(p_company uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from memberships m where m.profile_id = public.uid() and m.company_id = p_company
                   and m.role in ('admin', 'office_support'));
$$;
revoke execute on function public.can_export_books(uuid) from public, anon;
grant execute on function public.can_export_books(uuid) to authenticated;
create policy qb_exports_read on qb_exports for select using (can_export_books(company_id));

-- Company account names (admins edit them on the Reports page).
create or replace function public.set_qb_accounts(p_company uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from memberships m where m.profile_id = public.uid() and m.company_id = p_company and m.role = 'admin') then
    raise exception 'Only an admin can change QuickBooks settings';
  end if;
  update companies set
    qb_income_account        = coalesce(nullif(trim(p->>'income'), ''), qb_income_account),
    qb_design_income_account = coalesce(nullif(trim(p->>'design_income'), ''), qb_design_income_account),
    qb_item_name             = coalesce(nullif(trim(p->>'item'), ''), qb_item_name),
    qb_design_item_name      = coalesce(nullif(trim(p->>'design_item'), ''), qb_design_item_name),
    qb_sub_account           = coalesce(nullif(trim(p->>'sub'), ''), qb_sub_account),
    qb_commission_account    = coalesce(nullif(trim(p->>'commission'), ''), qb_commission_account),
    qb_design_cost_account   = coalesce(nullif(trim(p->>'design_cost'), ''), qb_design_cost_account),
    qb_advance_account       = coalesce(nullif(trim(p->>'advance'), ''), qb_advance_account)
  where id = p_company;
end $$;
revoke execute on function public.set_qb_accounts(uuid, jsonb) from public, anon;
grant execute on function public.set_qb_accounts(uuid, jsonb) to authenticated;

-- Who a payout is paid to, as QuickBooks sees the vendor.
create or replace function public.qb_vendor_name(p payouts) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select s.company_name from subcontractors s where s.id = p.payee_sub_id),
                  (select pr.full_name from profiles pr where pr.id = p.payee_profile_id));
$$;
revoke execute on function public.qb_vendor_name(payouts) from public, anon, authenticated;

-- One export. Returns rows of text; the first row is the header.
-- kind: customers | vendors | invoices | payments | bills | credits
-- Invoices and payments come from client payments RECEIVED in the range (one invoice per payment, already paid);
-- bills and credits come from payouts PAID in the range. p_only_new skips rows already exported; p_mark records the export.
create or replace function public.qb_export(p_company uuid, p_kind text, p_from date, p_to date, p_only_new boolean default true, p_mark boolean default true)
returns setof text[]
language plpgsql security definer set search_path = public as $$
declare c record; v_n int := 0; r record;
begin
  if not can_export_books(p_company) then raise exception 'Only admins and office support can export to QuickBooks'; end if;
  select * into c from companies where id = p_company;
  if p_kind not in ('customers', 'vendors', 'invoices', 'payments', 'bills', 'credits') then raise exception 'Unknown export %', p_kind; end if;

  if p_kind = 'customers' then
    return next array['Name', 'Company', 'Email', 'Phone', 'Street', 'City', 'State', 'ZIP', 'Notes'];
    for r in
      select distinct on (cl.id) cl.name, cl.email, cl.phone, pp.street, pp.city, pp.state, pp.postal_code
        from clients cl join projects p on p.client_id = cl.id and p.company_id = p_company
        left join properties pp on pp.id = p.property_id
       order by cl.id, p.created_at desc
    loop
      v_n := v_n + 1;
      return next array[r.name, '', coalesce(r.email, ''), coalesce(r.phone, ''), coalesce(r.street, ''), coalesce(r.city, ''),
                        coalesce(r.state, 'CA'), coalesce(r.postal_code, ''), ''];
    end loop;

  elsif p_kind = 'vendors' then
    return next array['Name', 'Company', 'Email', 'Phone', 'Track payments for 1099', 'Tax ID / license', 'Notes'];
    for r in
      select s.company_name as name, s.company_name as company, s.email, s.phone, coalesce(s.cslb_license, '') as lic, 'Subcontractor' as note
        from subcontractors s
       where exists (select 1 from sub_contracts sc join projects p on p.id = sc.project_id where sc.subcontractor_id = s.id and p.company_id = p_company)
          or exists (select 1 from payouts po where po.payee_sub_id = s.id and po.company_id = p_company)
      union
      select pr.full_name, '', pr.email, pr.phone, '', 'Independent contractor (commissions)'
        from profiles pr
       where exists (select 1 from payouts po where po.payee_profile_id = pr.id and po.company_id = p_company)
      order by 1
    loop
      v_n := v_n + 1;
      return next array[r.name, coalesce(r.company, ''), coalesce(r.email, ''), coalesce(r.phone, ''), 'Yes', r.lic, r.note];
    end loop;

  elsif p_kind in ('invoices', 'payments') then
    if p_kind = 'invoices' then
      return next array['InvoiceNo', 'Customer', 'InvoiceDate', 'DueDate', 'Terms', 'Memo', 'Item(Product/Service)', 'ItemDescription',
                        'ItemQuantity', 'ItemRate', 'ItemAmount', 'Taxable', 'Account'];
    else
      return next array['Date', 'Customer', 'InvoiceNo', 'Amount', 'Method', 'Reference', 'Memo'];
    end if;
    for r in
      select cp.id, cp.amount, cp.method, cp.received_at, cp.notes, cp.design_contract_id, cp.design_stage,
             cl.name as client, p.name as project, m.name as milestone, co.number as co_number, co.title as co_title
        from client_payments cp join projects p on p.id = cp.project_id join clients cl on cl.id = p.client_id
        left join payment_milestones m on m.id = cp.milestone_id left join change_orders co on co.id = cp.change_order_id
       where p.company_id = p_company
         and (cp.received_at at time zone 'America/Los_Angeles')::date between p_from and p_to
         and (p_kind = 'payments' or not p_only_new or cp.qb_exported_at is null)
       order by cp.received_at
    loop
      v_n := v_n + 1;
      declare
        v_no text := upper(c.slug) || '-' || to_char(r.received_at at time zone 'America/Los_Angeles', 'YYMMDD') || '-' || upper(left(r.id::text, 6));
        v_date text := to_char(r.received_at at time zone 'America/Los_Angeles', 'MM/DD/YYYY');
        v_what text := case
          when r.design_contract_id is not null then 'Design ' || coalesce(r.design_stage, 'payment')
          when r.co_number is not null then format('Change order #%s %s', r.co_number, coalesce(r.co_title, ''))
          else coalesce(r.milestone, 'Payment') end;
        v_amt text := to_char(r.amount / 100.0, 'FM999999990.00');
        v_method text := case r.method when 'ach' then 'ACH' when 'card' then 'Card' when 'check' then 'Check'
          when 'financing_wells_fargo' then 'Financing (Wells Fargo)' when 'financing_regions' then 'Financing (Regions)' else 'Other' end;
      begin
        if p_kind = 'invoices' then
          return next array[v_no, r.client, v_date, v_date, 'Due on receipt', r.project || ' · ' || v_what,
            case when r.design_contract_id is not null then c.qb_design_item_name else c.qb_item_name end,
            r.project || ' · ' || v_what, '1', v_amt, v_amt, 'N',
            case when r.design_contract_id is not null then c.qb_design_income_account else c.qb_income_account end];
        else
          return next array[v_date, r.client, v_no, v_amt, v_method, coalesce(r.notes, ''), r.project || ' · ' || v_what];
        end if;
      end;
    end loop;
    if p_mark then
      update client_payments cp set qb_exported_at = now()
        from projects p where p.id = cp.project_id and p.company_id = p_company
         and (cp.received_at at time zone 'America/Los_Angeles')::date between p_from and p_to and cp.qb_exported_at is null
         and p_kind = 'invoices';
    end if;

  else -- bills / credits
    if p_kind = 'bills' then
      return next array['Bill No', 'Supplier', 'Bill Date', 'Due Date', 'Terms', 'Memo', 'Account', 'Line Description', 'Line Amount'];
    else
      return next array['Ref No', 'Supplier', 'Date', 'Memo', 'Account', 'Line Description', 'Line Amount'];
    end if;
    for r in
      select po.*, qb_vendor_name(po) as vendor, p.name as project, cl.name as client
        from payouts po left join projects p on p.id = po.project_id left join clients cl on cl.id = p.client_id
       where po.company_id = p_company and po.status = 'paid'
         and (po.paid_at at time zone 'America/Los_Angeles')::date between p_from and p_to
         and (not p_only_new or po.qb_exported_at is null)
         and ((p_kind = 'bills' and po.amount > 0) or (p_kind = 'credits' and po.amount < 0))
       order by po.paid_at
    loop
      v_n := v_n + 1;
      declare
        v_no text := coalesce(nullif(r.check_number, ''), upper(c.slug) || '-P' || upper(left(r.id::text, 6)));
        v_date text := to_char(r.paid_at at time zone 'America/Los_Angeles', 'MM/DD/YYYY');
        v_acct text := case
          when r.kind = 'sub_payment' or r.kind = 'backcharge' then c.qb_sub_account
          when r.kind in ('design_payout', 'planting_plan') then c.qb_design_cost_account
          when r.kind = 'advance' then c.qb_advance_account
          else c.qb_commission_account end;
        v_desc text := concat_ws(' · ', nullif(concat_ws(' ', r.client, r.project), ''),
          case r.kind when 'sub_payment' then 'Sub payment' when 'sales_commission' then 'Sales commission'
            when 'pm_commission' then 'PM commission' when 'co_commission' then 'Change order commission'
            when 'co_bonus' then 'Month-end CO bonus' when 'design_payout' then 'Design payout' when 'planting_plan' then 'Planting plan'
            when 'clawback' then 'Clawback' when 'advance' then 'Advance' when 'backcharge' then 'Back-charge' else r.kind::text end,
          nullif(r.note, ''),
          case when coalesce(r.recovered_amount, 0) > 0 then 'after ' || to_char(r.recovered_amount / 100.0, 'FM$999,999,990.00') || ' recovered' end);
        v_amt text := to_char(abs(r.amount) / 100.0, 'FM999999990.00');
        v_memo text := concat_ws(' ', case r.paid_method when 'check' then 'Check ' || coalesce(r.check_number, '') when 'ach' then 'ACH' end);
      begin
        if p_kind = 'bills' then
          return next array[v_no, r.vendor, v_date, v_date, 'Due on receipt', v_memo, v_acct, v_desc, v_amt];
        else
          return next array[v_no, r.vendor, v_date, v_memo, v_acct, v_desc, v_amt];
        end if;
      end;
    end loop;
    if p_mark then
      update payouts set qb_exported_at = now()
       where company_id = p_company and status = 'paid' and qb_exported_at is null
         and (paid_at at time zone 'America/Los_Angeles')::date between p_from and p_to
         and ((p_kind = 'bills' and amount > 0) or (p_kind = 'credits' and amount < 0));
    end if;
  end if;

  insert into qb_exports (company_id, kind, from_date, to_date, only_new, row_count, created_by)
  values (p_company, p_kind, p_from, p_to, p_only_new, v_n, public.uid());
end $$;
revoke execute on function public.qb_export(uuid, text, date, date, boolean, boolean) from public, anon;
grant execute on function public.qb_export(uuid, text, date, date, boolean, boolean) to authenticated;
