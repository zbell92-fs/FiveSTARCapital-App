-- Jobber history import from Jobber's own CSV exports (Clients, Requests, Quotes, Jobs, Invoices, Payments).
-- The app parses each CSV in the browser, normalises column names (lower case, letters and digits only) and uploads rows
-- into import_rows. import_jobber(batch) turns them into app records, idempotently (jobber_id on every row), for ONE company.
-- Imported history never creates tasks, payouts or follow-ups: side-effect triggers are paused while app.importing = 'on'.
-- Imported projects are flagged (projects.imported) so cost reports and reminders leave them alone: Jobber lines carry no cost.
-- Admins only.

alter table projects           add column if not exists imported boolean not null default false;
alter table leads              add column if not exists jobber_id text unique;
alter table quotes             add column if not exists jobber_id text unique;
alter table change_orders      add column if not exists jobber_id text unique;
alter table payment_milestones add column if not exists jobber_id text unique;
alter table client_payments    add column if not exists jobber_id text unique;
alter table subcontractors     add column if not exists jobber_id text unique;

-- ---------------------------------------------------------------- pause side effects during an import
do $$
declare r record; def text;
begin
  for r in
    select t.oid, t.tgname, c.relname from pg_trigger t join pg_class c on c.oid = t.tgrelid
     where not t.tgisinternal and c.relnamespace = 'public'::regnamespace
       and t.tgname in ('client_payment_design', 'client_payment_settle', 'leads_task', 'projects_completed_followups',
                        'projects_completed_payout', 'projects_job_walk', 'quotes_status', 'change_orders_flag_task')
  loop
    def := pg_get_triggerdef(r.oid);
    continue when def like '%app.importing%';
    if def like '% WHEN (%' then
      def := replace(def, ' WHEN (', ' WHEN ((current_setting(''app.importing'', true) IS DISTINCT FROM ''on'') AND (');
      def := replace(def, ') EXECUTE FUNCTION', ')) EXECUTE FUNCTION');
    else
      def := replace(def, ' EXECUTE FUNCTION', ' WHEN (current_setting(''app.importing'', true) IS DISTINCT FROM ''on'') EXECUTE FUNCTION');
    end if;
    execute format('drop trigger %I on %I', r.tgname, r.relname);
    execute def;
  end loop;
end $$;

-- Imported history stays out of the job cost / WIP view.
do $$ begin
  if exists (select 1 from pg_views where viewname = 'project_cost_summary' and definition not like '%imported%') then
    execute 'alter view project_cost_summary rename to project_cost_summary_all';
    execute 'create view project_cost_summary with (security_invoker = true) as
             select s.* from project_cost_summary_all s join projects p on p.id = s.project_id where not p.imported';
    execute 'grant select on project_cost_summary to authenticated';
  end if;
end $$;

-- ---------------------------------------------------------------- staging
create table if not exists import_rows (
  id         bigserial primary key,
  batch      uuid not null,
  company_id uuid not null references companies(id),
  kind       text not null check (kind in ('clients', 'requests', 'quotes', 'jobs', 'invoices', 'payments')),
  file_name  text,
  row        jsonb not null,
  status     text not null default 'pending' check (status in ('pending', 'done', 'skipped', 'error')),
  message    text,
  created_by uuid references profiles(id) on update cascade,
  created_at timestamptz not null default now()
);
create index if not exists import_rows_batch on import_rows (batch, kind, id);
alter table import_rows enable row level security;
drop policy if exists import_rows_admin on import_rows;
create policy import_rows_admin on import_rows for all using (is_admin()) with check (is_admin());
grant select, insert, delete on import_rows to authenticated;
grant usage, select on sequence import_rows_id_seq to authenticated;

-- First non-empty value among the (normalised) column names.
create or replace function public.jv(r jsonb, variadic names text[]) returns text
language sql immutable as $$
  select nullif(trim(r ->> n), '') from unnest(names) with ordinality u(n, i) where nullif(trim(r ->> n), '') is not null order by i limit 1
$$;
-- Money text ("$1,234.50", "(12.00)") to cents.
create or replace function public.jmoney(t text) returns bigint
language sql immutable as $$
  select case when t is null or regexp_replace(t, '[^0-9.]', '', 'g') !~ '^\d*\.?\d+$' then null
    else (case when t ~ '^\s*\(|^\s*-' then -1 else 1 end) * round(regexp_replace(t, '[^0-9.]', '', 'g')::numeric * 100)::bigint end
$$;
-- Dates in Jobber exports: ISO, "Dec 2, 2026", "12/02/2026", with or without a time.
create or replace function public.jdate(t text) returns timestamptz
language plpgsql immutable as $$
begin
  if t is null then return null; end if;
  begin return (t::timestamp at time zone 'America/Los_Angeles');
  exception when others then
    begin return to_timestamp(t, 'MM/DD/YYYY')::timestamp at time zone 'America/Los_Angeles'; exception when others then return null; end;
  end;
end $$;
-- Jobber user name -> profile ("Timothy Bell" matches "Tim Bell": same last name, same first letter).
create or replace function public.jperson(t text) returns uuid
language sql stable security definer set search_path = public as $$
  select p.id from profiles p
   where t is not null and (lower(p.full_name) = lower(trim(t))
      or (lower(split_part(p.full_name, ' ', 2)) = lower(split_part(trim(t), ' ', 2))
          and lower(left(p.full_name, 1)) = lower(left(trim(t), 1))))
   order by (lower(p.full_name) = lower(trim(t))) desc, p.active desc limit 1
$$;

create or replace function public.jclient(p_company uuid, p_name text) returns uuid
language sql stable security definer set search_path = public as $$
  select c.id from clients c where lower(c.name) = lower(trim(p_name))
   order by (exists (select 1 from projects p where p.client_id = c.id and p.company_id = p_company)) desc, c.created_at limit 1
$$;

-- ---------------------------------------------------------------- the import
create or replace function public.import_jobber(p_batch uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r record; v jsonb; co uuid; v_id uuid; v_client uuid; v_prop uuid; v_proj uuid; v_q uuid; v_name text; v_title text; v_no text;
  v_status text; v_total bigint; v_when timestamptz; v_kind text; v_done int := 0; v_skip int := 0; v_err int := 0; v_n int;
  v_street text; v_city text; v_zip text; v_ms uuid;
begin
  if not is_admin() then raise exception 'Only an admin can import'; end if;
  perform set_config('app.importing', 'on', true);

  for r in select * from import_rows where batch = p_batch and status = 'pending'
            order by array_position(array['clients', 'requests', 'quotes', 'jobs', 'invoices', 'payments'], kind), id
  loop
    v := r.row; co := r.company_id;
    begin
      -- -------------------------------------------------------- clients (and subs stored as clients)
      if r.kind = 'clients' then
        v_name := coalesce(jv(v, 'displayname', 'clientname', 'name', 'companyname'),
                           nullif(trim(concat_ws(' ', jv(v, 'firstname'), jv(v, 'lastname'))), ''));
        if v_name is null then raise exception 'No client name'; end if;
        v_no := 'client:' || coalesce(jv(v, 'jid', 'clientid', 'id', 'clientnumber'), lower(v_name));
        if v_name ~* 'CCL\s*#' then
          insert into subcontractors (company_name, cslb_license, email, phone, jobber_id)
          values (trim(regexp_replace(v_name, '\s*-?\s*CCL\s*#\s*:?.*$', '', 'i')), substring(v_name from '(?i)CCL\s*#\s*:?\s*([0-9]+)'),
                  jv(v, 'emails', 'email', 'emailaddress'), jv(v, 'mainphones', 'mainphone', 'phone', 'mobilephones', 'phonenumber'), v_no)
          on conflict (jobber_id) do nothing;
          update import_rows set status = 'done', message = 'Subcontractor' where id = r.id; v_done := v_done + 1; continue;
        end if;
        insert into clients (name, email, phone, notes, jobber_id, created_at)
        values (v_name, split_part(coalesce(jv(v, 'emails', 'email', 'emailaddress'), ''), ',', 1),
                split_part(coalesce(jv(v, 'mainphones', 'mainphone', 'phone', 'mobilephones', 'phonenumber'), ''), ',', 1),
                nullif(concat_ws(' · ', 'From Jobber', 'lead source: ' || jv(v, 'leadsource'), 'tags: ' || jv(v, 'tags')), 'From Jobber'),
                v_no, coalesce(jdate(jv(v, 'createddate', 'created', 'createdat')), now()))
        on conflict (jobber_id) do update set email = coalesce(nullif(clients.email, ''), excluded.email), phone = coalesce(nullif(clients.phone, ''), excluded.phone)
        returning id into v_client;
        update clients set email = nullif(email, ''), phone = nullif(phone, '') where id = v_client;
        v_street := jv(v, 'billingstreet1', 'billingstreet', 'billingaddress', 'street1', 'street', 'address', 'propertystreet1', 'propertystreet');
        if v_street is not null then
          insert into properties (client_id, street, city, postal_code, jobber_id)
          values (v_client, v_street, jv(v, 'billingcity', 'city', 'propertycity'), jv(v, 'billingzipcode', 'billingzip', 'billingpostalcode', 'zipcode', 'zip', 'postalcode', 'propertyzipcode'),
                  'prop:' || v_no || ':' || lower(v_street))
          on conflict (jobber_id) do nothing;
        end if;

      -- -------------------------------------------------------- requests -> leads
      elsif r.kind = 'requests' then
        v_name := jv(v, 'clientname', 'client', 'name', 'contactname');
        v_no := 'request:' || coalesce(jv(v, 'requestid', 'jid', 'id', 'request', 'requestnumber'), md5(v::text));
        v_status := lower(coalesce(jv(v, 'status'), 'new'));
        v_when := coalesce(jdate(jv(v, 'createddate', 'created', 'requestdate', 'date', 'createdat')), now());
        insert into leads (company_id, client_id, client_name, phone, email, address, services_wanted, source, channel, status,
                           salesperson_id, created_at, contacted_at, jobber_id, notes)
        values (co, jclient(co, v_name), v_name, jv(v, 'phone', 'clientphone', 'mainphone'), jv(v, 'email', 'clientemail'),
                jv(v, 'property', 'propertyaddress', 'address', 'serviceaddress'), jv(v, 'title', 'servicedetails', 'details', 'requestdetails'),
                coalesce(jv(v, 'leadsource', 'source'), 'Jobber (imported)'), 'Jobber',
                (case when v_status like '%convert%' then 'quoted' when v_status like '%archiv%' then 'lost' else 'new' end)::lead_status,
                jperson(jv(v, 'salesperson', 'assignedto', 'assessmentassignedto')), v_when, v_when, v_no, 'Imported from Jobber')
        on conflict (jobber_id) do nothing;

      -- -------------------------------------------------------- quotes -> projects / quotes / change orders
      elsif r.kind = 'quotes' then
        v_no := jv(v, 'quote', 'quotenumber', 'quoteno', 'number', 'id');
        if v_no is null then raise exception 'No quote number'; end if;
        v_name := jv(v, 'clientname', 'client', 'name');
        v_title := coalesce(jv(v, 'title', 'quotetitle', 'jobtitle'), 'Quote #' || v_no);
        v_status := lower(coalesce(jv(v, 'status', 'quotestatus'), 'draft'));
        v_total := coalesce(jmoney(jv(v, 'total', 'totalprice', 'quotetotal', 'total$', 'amount', 'subtotal')), 0);
        v_when := coalesce(jdate(jv(v, 'createddate', 'created', 'datecreated', 'createdat', 'drafteddate')), now());
        if v_name ~* 'CCL\s*#' then
          update import_rows set status = 'skipped', message = format('Sub contract quote #%s (%s) kept as history only', v_no, v_title) where id = r.id;
          v_skip := v_skip + 1; continue;
        end if;
        v_client := jclient(co, v_name);
        if v_client is null then
          insert into clients (name, notes, jobber_id) values (coalesce(v_name, 'Unknown client'), 'From Jobber quote #' || v_no, 'client:quote:' || v_no)
          on conflict (jobber_id) do update set name = excluded.name returning id into v_client;
        end if;
        v_kind := case when v_title ~* '(change order|\mc/?o\M)' then 'co' when v_title ~* '\mdesign\M' then 'design' when v_title ~* 'warranty' then 'skip' else 'install' end;
        if v_kind = 'skip' then
          update import_rows set status = 'skipped', message = 'Warranty quote' where id = r.id; v_skip := v_skip + 1; continue;
        end if;

        if v_kind = 'co' then
          select p.id into v_proj from projects p where p.client_id = v_client and p.company_id = co
           order by (p.created_at <= v_when) desc, p.created_at desc limit 1;
          if v_proj is null then raise exception 'Change order #% has no project for this client yet', v_no; end if;
          select coalesce(max(number), 0) + 1 into v_n from change_orders where project_id = v_proj;
          insert into change_orders (project_id, number, title, type, origin, status, client_signed_at, created_at, jobber_id)
          values (v_proj, v_n, v_title, 'client_billed', 'client',
                  (case when v_status ~ '(approved|converted)' then 'client_signed' when v_status ~ 'archiv' then 'void' else 'sent' end)::co_status,
                  case when v_status ~ '(approved|converted)' then coalesce(jdate(jv(v, 'approveddate', 'approved', 'converteddate')), v_when) end,
                  v_when, 'quote:' || v_no)
          on conflict (jobber_id) do nothing returning id into v_id;
          if v_id is not null then
            insert into change_order_lines (change_order_id, description, quantity, unit, unit_cost, unit_price)
            values (v_id, 'Jobber quote #' || v_no || ': ' || v_title, 1, 'ls', 0, v_total);
          end if;
        else
          v_street := jv(v, 'propertystreet1', 'propertystreet', 'property', 'propertyaddress', 'serviceaddress', 'address');
          select id into v_prop from properties where client_id = v_client
           order by (v_street is not null and lower(street) = lower(split_part(v_street, ',', 1))) desc limit 1;
          insert into projects (company_id, client_id, property_id, name, status, salesperson_id, sold_at, created_at, imported, jobber_id)
          values (co, v_client, v_prop, v_title,
                  (case when v_status ~ '(approved|converted)' then 'sold' when v_status ~ 'archiv' then 'cancelled' else 'quoting' end)::project_status,
                  jperson(jv(v, 'salesperson', 'salespersonname')),
                  case when v_status ~ '(approved|converted)' then coalesce(jdate(jv(v, 'approveddate', 'approved', 'converteddate')), v_when) end,
                  v_when, true, 'quote:' || v_no)
          on conflict (jobber_id) do nothing returning id into v_proj;
          if v_proj is not null then
            insert into quotes (project_id, kind, status, sent_at, client_signed_at, created_at, jobber_id)
            values (v_proj, v_kind, (case when v_status ~ '(approved|converted)' then 'countersigned' when v_status ~ 'archiv' then 'declined'
                                         when v_status ~ '(awaiting|changes)' then 'sent' else 'draft' end)::quote_status,
                    jdate(jv(v, 'sentdate', 'sent', 'sentat')),
                    case when v_status ~ '(approved|converted)' then coalesce(jdate(jv(v, 'approveddate', 'approved')), v_when) end,
                    v_when, 'quote:' || v_no)
            returning id into v_q;
            insert into quote_lines (quote_id, description, quantity, unit, unit_cost, unit_price, sort)
            values (v_q, 'Jobber quote #' || v_no || ': ' || v_title, 1, 'ls', 0, v_total, 0);
            update leads set project_id = v_proj, status = case when v_status ~ '(approved|converted)' then 'won'::lead_status else status end
             where company_id = co and client_id = v_client and project_id is null;
          end if;
        end if;

      -- -------------------------------------------------------- jobs -> dates, PM, completion on the project
      elsif r.kind = 'jobs' then
        v_name := jv(v, 'clientname', 'client', 'name');
        v_title := jv(v, 'title', 'jobtitle');
        v_client := jclient(co, v_name);
        v_no := jv(v, 'quote', 'quotenumber', 'quoteno');
        select p.id into v_proj from projects p
         where p.company_id = co and p.client_id = v_client
         order by (v_no is not null and p.jobber_id = 'quote:' || v_no) desc, p.imported desc, p.created_at desc limit 1;
        if v_proj is null then raise exception 'No project found for job % (%)', jv(v, 'job', 'jobnumber', 'id'), v_name; end if;
        if v_title ~* '(change order|\mc/?o\M|design)' then
          update import_rows set status = 'skipped', message = 'Change order / design job (covered by its quote)' where id = r.id; v_skip := v_skip + 1; continue;
        end if;
        update projects p set
          start_date   = coalesce(p.start_date, jdate(jv(v, 'startdate', 'start', 'scheduledstart', 'startat'))::date),
          completed_at = coalesce(p.completed_at, jdate(jv(v, 'completeddate', 'completed', 'closeddate', 'closed', 'completedat'))),
          pm_id        = coalesce(p.pm_id, (select pr.id from profiles pr join memberships m on m.profile_id = pr.id and m.company_id = p.company_id and m.role = 'pm'
                                             where pr.initials is not null
                                               and upper(pr.initials) = upper(substring(v_title from '-\s*([A-Za-z]{2,3})\s*$')) limit 1)),
          status       = case when jdate(jv(v, 'completeddate', 'completed', 'closeddate', 'closed', 'completedat')) is not null then 'complete'::project_status
                              when lower(coalesce(jv(v, 'status'), '')) ~ 'archiv' then 'complete'::project_status
                              when p.status in ('quoting', 'sold') then 'in_progress'::project_status else p.status end
         where p.id = v_proj and p.imported;

      -- -------------------------------------------------------- invoices -> payment milestones
      elsif r.kind = 'invoices' then
        v_no := jv(v, 'invoice', 'invoicenumber', 'invoiceno', 'number', 'id');
        if v_no is null then raise exception 'No invoice number'; end if;
        v_client := jclient(co, jv(v, 'clientname', 'client', 'name'));
        select p.id into v_proj from projects p where p.company_id = co and p.client_id = v_client
         order by p.imported desc, p.created_at desc limit 1;
        if v_proj is null then raise exception 'No project found for invoice #%', v_no; end if;
        v_status := lower(coalesce(jv(v, 'status'), ''));
        select coalesce(max(sort), -1) + 1 into v_n from payment_milestones where project_id = v_proj;
        insert into payment_milestones (project_id, name, amount, sort, is_deposit, status, completed_at, jobber_id)
        values (v_proj, coalesce(jv(v, 'subject', 'title', 'description'), 'Invoice #' || v_no) || ' (Jobber #' || v_no || ')',
                coalesce(jmoney(jv(v, 'total', 'invoicetotal', 'total$', 'amount')), 0), v_n,
                coalesce(jv(v, 'subject', 'title'), '') ~* 'deposit',
                (case when v_status ~ 'paid' then 'paid' when v_status ~ '(draft|upcoming)' then 'upcoming' when v_status ~ 'void' then 'upcoming' else 'invoiced' end)::milestone_status,
                coalesce(jdate(jv(v, 'paiddate', 'receiveddate', 'datepaid')), jdate(jv(v, 'issueddate', 'issued', 'createddate'))),
                'invoice:' || v_no)
        on conflict (jobber_id) do nothing;

      -- -------------------------------------------------------- payments -> client payments (no payouts)
      elsif r.kind = 'payments' then
        v_total := jmoney(jv(v, 'amount', 'total', 'paymentamount', 'amount$'));
        if coalesce(v_total, 0) = 0 then raise exception 'No amount'; end if;
        v_no := jv(v, 'invoice', 'invoicenumber', 'invoiceno', 'invoices');
        select m.id, m.project_id into v_ms, v_proj from payment_milestones m where v_no is not null and m.jobber_id = 'invoice:' || split_part(v_no, ',', 1);
        if v_proj is null then
          v_client := jclient(co, jv(v, 'clientname', 'client', 'name'));
          select p.id into v_proj from projects p where p.company_id = co and p.client_id = v_client order by p.imported desc, p.created_at desc limit 1;
        end if;
        if v_proj is null then raise exception 'No project found for payment (invoice %)', coalesce(v_no, '?'); end if;
        v_when := coalesce(jdate(jv(v, 'date', 'paymentdate', 'entrydate', 'paiddate', 'createddate')), now());
        v_title := lower(coalesce(jv(v, 'method', 'paymentmethod', 'type', 'paymenttype'), ''));
        insert into client_payments (project_id, milestone_id, amount, method, received_at, notes, jobber_id)
        values (v_proj, v_ms, v_total,
                case when v_title ~ '(card|credit|visa|master|amex)' then 'card' when v_title ~ '(bank|ach|eft|transfer)' then 'ach'
                     when v_title ~ 'check|cheque' then 'check' when v_title ~ 'wells' then 'financing_wells_fargo' when v_title ~ 'regions' then 'financing_regions'
                     else 'other' end,
                v_when, 'Imported from Jobber', 'payment:' || coalesce(jv(v, 'paymentid', 'id', 'transactionid'), md5(v::text)))
        on conflict (jobber_id) do nothing;
      end if;

      update import_rows set status = 'done', message = null where id = r.id;
      v_done := v_done + 1;
    exception when others then
      update import_rows set status = 'error', message = sqlerrm where id = r.id;
      v_err := v_err + 1;
    end;
  end loop;

  perform set_config('app.importing', 'off', true);
  return jsonb_build_object('done', v_done, 'skipped', v_skip, 'errors', v_err);
end $$;
revoke execute on function public.import_jobber(uuid) from public, anon;
grant execute on function public.import_jobber(uuid) to authenticated;
revoke execute on function public.jperson(text) from public, anon;
revoke execute on function public.jclient(uuid, text) from public, anon;
