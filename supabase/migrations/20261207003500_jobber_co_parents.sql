-- Change orders, round 2 (Tim, Dec 11: "Those are all change orders"):
--  * A change order always lives on a job. When the client's job isn't in Jobber (sold before Jobber), the import and
--    merge_co_project make a placeholder job "<client> - job from before Jobber" for it (jobber_placeholder_job).
--  * Once a Jobber quote is a change order it stays one on every later sync, whatever its title (e.g. "Actual Plants minus
--    Contract Plants"): import_jobber checks change_orders.jobber_id first.
--  * import_jobber runs change-order quotes after jobs, so a job made straight in Jobber (no quote) exists before its
--    change orders look for it.
--  * merge_co_project(project, parent) takes an explicit parent job.
--  * Data: Linda Wagner's backyard job (Jobber job #15, no quote) becomes its own project and gets C/O1; Scott Fitzgerald's
--    C/O1 goes on a placeholder job; "Actual Plants minus Contract Plants" becomes a change order on the Dawsons' job.

create or replace function public.jobber_placeholder_job(p_company uuid, p_client uuid, p_when timestamptz) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  select id into v from projects where company_id = p_company and client_id = p_client and name like '% - job from before Jobber' limit 1;
  if v is not null then return v; end if;
  insert into projects (company_id, client_id, property_id, name, status, sold_at, created_at, imported)
  values (p_company, p_client, (select id from properties where client_id = p_client limit 1),
          coalesce((select name from clients where id = p_client), 'Client') || ' - job from before Jobber', 'complete',
          coalesce(p_when, now()) - interval '1 minute', coalesce(p_when, now()) - interval '1 minute', true)
  returning id into v;
  return v;
end $$;
revoke execute on function public.jobber_placeholder_job(uuid, uuid, timestamptz) from public, anon, authenticated;

create or replace function public.import_jobber(p_batch uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r record; v jsonb; co uuid; v_id uuid; v_client uuid; v_prop uuid; v_proj uuid; v_q uuid; v_name text; v_title text; v_no text;
  v_status text; v_total bigint; v_when timestamptz; v_kind text; v_done int := 0; v_skip int := 0; v_err int := 0; v_n int;
  v_street text; v_px text; v_city text; v_zip text; v_ms uuid;
begin
  if not is_admin() then raise exception 'Only an admin can import'; end if;
  perform set_config('app.importing', 'on', true);

  for r in select * from import_rows where batch = p_batch and status = 'pending'
            order by array_position(array['clients', 'requests', 'quotes', 'jobs', 'co_quotes', 'invoices', 'payments'],
                     case when kind = 'quotes' and jobber_is_co(coalesce(row ->> 'title', row ->> 'quotetitle')) then 'co_quotes' else kind end), id
  loop
    v := r.row; co := r.company_id;
    -- Each Jobber account numbers from 1: FiveSTAR keeps the plain keys, every other company's keys carry its slug.
    v_px := (select case when slug = 'fivestar' then '' else slug || ':' end from companies where id = co);
    begin
      -- -------------------------------------------------------- clients (and subs stored as clients)
      if r.kind = 'clients' then
        v_name := coalesce(jv(v, 'displayname', 'clientname', 'name', 'companyname'),
                           nullif(trim(concat_ws(' ', jv(v, 'firstname'), jv(v, 'lastname'))), ''));
        if v_name is null then raise exception 'No client name'; end if;
        v_no := v_px || 'client:' || coalesce(jv(v, 'jid', 'clientid', 'id', 'clientnumber'), lower(v_name));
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
                  v_px || 'prop:' || v_no || ':' || lower(v_street))
          on conflict (jobber_id) do nothing;
        end if;

      -- -------------------------------------------------------- requests -> leads
      elsif r.kind = 'requests' then
        v_name := jv(v, 'clientname', 'client', 'name', 'contactname');
        v_no := v_px || 'request:' || coalesce(jv(v, 'requestid', 'jid', 'id', 'request', 'requestnumber'), md5(v::text));
        v_status := lower(coalesce(jv(v, 'status'), 'new'));
        v_when := coalesce(jdate(jv(v, 'createddate', 'created', 'requestdate', 'date', 'createdat')), now());
        v_client := jclient(co, v_name);
        if v_client is null and v_name is not null and v_name !~* 'CCL\s*#' then
          insert into clients (name, email, phone, notes, jobber_id, created_at)
          values (v_name, jv(v, 'email', 'clientemail'), jv(v, 'phone', 'clientphone', 'mainphone'), 'From Jobber request',
                  v_px || 'client:' || coalesce(jv(v, 'clientid'), v_px || 'request:' || v_no), v_when)
          on conflict (jobber_id) do update set name = excluded.name returning id into v_client;
        end if;
        insert into leads (company_id, client_id, client_name, phone, email, address, services_wanted, source, channel, status,
                           salesperson_id, created_at, contacted_at, jobber_id, notes)
        values (co, v_client, v_name, jv(v, 'phone', 'clientphone', 'mainphone'), jv(v, 'email', 'clientemail'),
                jv(v, 'property', 'propertyaddress', 'address', 'serviceaddress'), jv(v, 'title', 'servicedetails', 'details', 'requestdetails'),
                coalesce(jv(v, 'leadsource', 'source'), 'Jobber (imported)'), 'Jobber',
                (case when v_status like '%convert%' then 'quoted' when v_status like '%archiv%' then 'lost' else 'new' end)::lead_status,
                jperson(jv(v, 'salesperson', 'assignedto', 'assessmentassignedto')), v_when, v_when, v_no, 'Imported from Jobber')
        on conflict (jobber_id) do update set
          status = case when leads.channel = 'Jobber' and leads.status in ('new', 'consult_booked') then excluded.status else leads.status end,
          client_id = coalesce(leads.client_id, excluded.client_id);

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
        v_kind := case when jobber_is_co(v_title) or exists (select 1 from change_orders where jobber_id = v_px || 'quote:' || v_no) then 'co' when v_title ~* '\mdesign\M' then 'design' when v_title ~* 'warranty' then 'skip' else 'install' end;
        if v_kind = 'skip' then
          update import_rows set status = 'skipped', message = 'Warranty quote' where id = r.id; v_skip := v_skip + 1; continue;
        end if;

        if v_kind = 'co' then
          v_proj := jobber_co_parent(co, v_client, v_when, null, v_total);
          if v_proj is null then v_proj := jobber_placeholder_job(co, v_client, v_when); end if;
          select coalesce(max(number), 0) + 1 into v_n from change_orders where project_id = v_proj;
          insert into change_orders (project_id, number, title, type, origin, status, client_signed_at, created_at, jobber_id)
          values (v_proj, v_n, v_title, 'client_billed', 'client',
                  (case when v_status ~ '(approved|converted)' then 'client_signed' when v_status ~ 'archiv' then 'void' else 'sent' end)::co_status,
                  case when v_status ~ '(approved|converted)' then coalesce(jdate(jv(v, 'approveddate', 'approved', 'converteddate')), v_when) end,
                  v_when, v_px || 'quote:' || v_no)
          on conflict (jobber_id) do nothing returning id into v_id;
          if v_id is not null then
            insert into change_order_lines (change_order_id, description, quantity, unit, unit_cost, unit_price)
            values (v_id, 'Jobber quote #' || v_no || ': ' || v_title, 1, 'ls', 0, v_total);
          else
            -- refresh: a Jobber change order that was approved, archived or repriced since the last sync
            update change_orders c set
              status = case when v_status ~ '(approved|converted)' then 'client_signed'::co_status
                            when v_status ~ 'archiv' and c.status <> 'client_signed' then 'void'::co_status else c.status end,
              client_signed_at = coalesce(c.client_signed_at, case when v_status ~ '(approved|converted)'
                                   then coalesce(jdate(jv(v, 'approveddate', 'approved', 'converteddate')), v_when) end)
             where c.jobber_id = v_px || 'quote:' || v_no and exists (select 1 from projects p where p.id = c.project_id and p.imported);
            update change_order_lines l set unit_price = v_total
              from change_orders c join projects p on p.id = c.project_id and p.imported
             where c.jobber_id = v_px || 'quote:' || v_no and l.change_order_id = c.id and l.description like 'Jobber quote #%';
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
                  v_when, true, v_px || 'quote:' || v_no)
          on conflict (jobber_id) do nothing returning id into v_proj;
          if v_proj is not null then
            insert into quotes (project_id, kind, status, sent_at, client_signed_at, created_at, jobber_id)
            values (v_proj, v_kind, (case when v_status ~ '(approved|converted)' then 'countersigned' when v_status ~ 'archiv' then 'declined'
                                         when v_status ~ '(awaiting|changes)' then 'sent' else 'draft' end)::quote_status,
                    jdate(jv(v, 'sentdate', 'sent', 'sentat')),
                    case when v_status ~ '(approved|converted)' then coalesce(jdate(jv(v, 'approveddate', 'approved')), v_when) end,
                    v_when, v_px || 'quote:' || v_no)
            returning id into v_q;
            insert into quote_lines (quote_id, description, quantity, unit, unit_cost, unit_price, sort)
            values (v_q, 'Jobber quote #' || v_no || ': ' || v_title, 1, 'ls', 0, v_total, 0);
            update leads set project_id = v_proj, status = case when v_status ~ '(approved|converted)' then 'won'::lead_status else status end
             where company_id = co and client_id = v_client and project_id is null;
          else
            -- refresh: only projects that came from Jobber; status only moves forward
            select id into v_proj from projects where jobber_id = v_px || 'quote:' || v_no and imported;
            if v_proj is not null then
              update projects set
                status = case when v_status ~ '(approved|converted)' and status in ('quoting', 'cancelled') then 'sold'::project_status
                              when v_status ~ 'archiv' and status = 'quoting' then 'cancelled'::project_status else status end,
                sold_at = coalesce(sold_at, case when v_status ~ '(approved|converted)' then coalesce(jdate(jv(v, 'approveddate', 'approved', 'converteddate')), v_when) end)
               where id = v_proj;
              update quotes set
                status = case when v_status ~ '(approved|converted)' then 'countersigned'::quote_status
                              when v_status ~ 'archiv' and status <> 'countersigned' then 'declined'::quote_status
                              when v_status ~ '(awaiting|changes)' and status = 'draft' then 'sent'::quote_status else status end,
                sent_at = coalesce(sent_at, jdate(jv(v, 'sentdate', 'sent', 'sentat'))),
                client_signed_at = coalesce(client_signed_at, case when v_status ~ '(approved|converted)' then coalesce(jdate(jv(v, 'approveddate', 'approved')), v_when) end)
               where jobber_id = v_px || 'quote:' || v_no;
              update quote_lines l set unit_price = v_total from quotes q
               where q.jobber_id = v_px || 'quote:' || v_no and l.quote_id = q.id and l.description like 'Jobber quote #%';
              if v_status ~ '(approved|converted)' then
                update leads set status = 'won' where project_id = v_proj and status <> 'won';
              end if;
            end if;
          end if;
        end if;

      -- -------------------------------------------------------- jobs -> dates, PM, completion on the project
      elsif r.kind = 'jobs' then
        v_name := jv(v, 'clientname', 'client', 'name');
        v_title := jv(v, 'title', 'jobtitle');
        v_client := jclient(co, v_name);
        v_no := jv(v, 'quote', 'quotenumber', 'quoteno');
        select p.id into v_proj from projects p
         where p.company_id = co and (p.client_id = v_client or (v_no is not null and p.jobber_id = v_px || 'quote:' || v_no))
         order by (v_no is not null and p.jobber_id = v_px || 'quote:' || v_no) desc, p.imported desc, p.created_at desc limit 1;
        if (jobber_is_co(v_title) or v_title ~* 'design') and v_proj is not null then
          update import_rows set status = 'skipped', message = 'Change order / design job (covered by its quote)' where id = r.id; v_skip := v_skip + 1; continue;
        end if;
        if v_proj is null then
          -- A job made straight in Jobber (no quote): the job becomes the project, its total the sold contract.
          if v_name is null or v_name ~* 'CCL\s*#' or (jobber_is_co(v_title) or v_title ~* 'design') then raise exception 'No project found for job % (%)', jv(v, 'job', 'jobnumber', 'id'), v_name; end if;
          v_no := jv(v, 'job', 'jobnumber', 'id');
          v_when := coalesce(jdate(jv(v, 'createddate', 'created', 'createdat')), jdate(jv(v, 'startdate', 'start', 'startat')), now());
          v_total := coalesce(jmoney(jv(v, 'total', 'jobtotal', 'total$')), 0);
          if v_client is null then
            insert into clients (name, notes, jobber_id) values (v_name, 'From Jobber job #' || v_no, 'client:job:' || v_no)
            on conflict (jobber_id) do update set name = excluded.name returning id into v_client;
          end if;
          insert into projects (company_id, client_id, property_id, name, status, sold_at, created_at, imported, jobber_id)
          values (co, v_client, (select id from properties where client_id = v_client limit 1), coalesce(v_title, 'Job #' || v_no),
                  'sold', v_when, v_when, true, v_px || 'job:' || v_no)
          on conflict (jobber_id) do nothing returning id into v_proj;
          if v_proj is not null then
            insert into quotes (project_id, kind, status, client_signed_at, created_at, jobber_id)
            values (v_proj, 'install', 'countersigned', v_when, v_when, v_px || 'job:' || v_no) returning id into v_q;
            insert into quote_lines (quote_id, description, quantity, unit, unit_cost, unit_price, sort)
            values (v_q, 'Jobber job #' || v_no || ': ' || coalesce(v_title, ''), 1, 'ls', 0, v_total, 0);
          else
            select id into v_proj from projects where jobber_id = v_px || 'job:' || v_no;
            update quote_lines l set unit_price = v_total from quotes q
             where q.jobber_id = v_px || 'job:' || v_no and l.quote_id = q.id and l.description like 'Jobber job #%';
          end if;
        end if;
        if (jobber_is_co(v_title) or v_title ~* 'design') then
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
        -- The Jobber job that lists this invoice points at its quote (or is the project itself): most precise link.
        v_proj := null;
        select p.id into v_proj from import_rows j
          join projects p on p.company_id = co
           and p.jobber_id in (v_px || 'quote:' || coalesce(jv(j.row, 'quote', 'quotenumber', 'quoteno'), '-'), v_px || 'job:' || coalesce(jv(j.row, 'job', 'jobnumber'), '-'))
         where j.company_id = co and j.kind = 'jobs' and j.row ->> 'invoices' ~ ('(^|\D)' || v_no || '(\D|$)')
         order by (p.jobber_id like v_px || 'quote:%') desc, j.created_at desc limit 1;
        if v_proj is null then
          -- An invoice on a change order's job belongs to the job the change order is on.
          select c.project_id into v_proj from import_rows j
            join change_orders c on c.jobber_id = v_px || 'quote:' || coalesce(jv(j.row, 'quote', 'quotenumber', 'quoteno'), '-')
           where j.company_id = co and j.kind = 'jobs' and j.row ->> 'invoices' ~ ('(^|\D)' || v_no || '(\D|$)')
           order by j.created_at desc limit 1;
        end if;
        if v_proj is null then
          v_client := jclient(co, jv(v, 'clientname', 'client', 'name'));
          select p.id into v_proj from projects p where p.company_id = co and p.client_id = v_client
           order by p.imported desc, p.created_at desc limit 1;
        end if;
        if v_proj is null then raise exception 'No project found for invoice #%', v_no; end if;
        v_status := lower(coalesce(jv(v, 'status'), ''));
        select coalesce(max(sort), -1) + 1 into v_n from payment_milestones where project_id = v_proj;
        insert into payment_milestones (project_id, name, amount, sort, is_deposit, status, completed_at, jobber_id)
        values (v_proj, coalesce(jv(v, 'subject', 'title', 'description'), 'Invoice #' || v_no) || ' (Jobber #' || v_no || ')',
                coalesce(jmoney(jv(v, 'total', 'invoicetotal', 'total$', 'amount')), 0), v_n,
                coalesce(jv(v, 'subject', 'title'), '') ~* 'deposit',
                (case when v_status ~ 'paid' then 'paid' when v_status ~ '(draft|upcoming)' then 'upcoming' when v_status ~ 'void' then 'upcoming' else 'invoiced' end)::milestone_status,
                coalesce(jdate(jv(v, 'paiddate', 'receiveddate', 'datepaid')), jdate(jv(v, 'issueddate', 'issued', 'createddate'))),
                v_px || 'invoice:' || v_no)
        on conflict (jobber_id) do update set
          amount = excluded.amount, status = excluded.status, completed_at = coalesce(excluded.completed_at, payment_milestones.completed_at)
          where exists (select 1 from projects p where p.id = payment_milestones.project_id and p.imported);

      -- -------------------------------------------------------- payments -> client payments (no payouts)
      elsif r.kind = 'payments' then
        v_total := jmoney(jv(v, 'amount', 'total', 'paymentamount', 'amount$'));
        if coalesce(v_total, 0) = 0 then raise exception 'No amount'; end if;
        v_no := jv(v, 'invoice', 'invoicenumber', 'invoiceno', 'invoices');
        select m.id, m.project_id into v_ms, v_proj from payment_milestones m where v_no is not null and m.jobber_id = v_px || 'invoice:' || split_part(v_no, ',', 1);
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
                v_when, 'Imported from Jobber', v_px || 'payment:' || coalesce(jv(v, 'paymentid', 'id', 'transactionid'), md5(v::text)))
        on conflict (jobber_id) do update set amount = excluded.amount
          where exists (select 1 from projects p where p.id = client_payments.project_id and p.imported);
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

drop function if exists public.merge_co_project(uuid);
create or replace function public.merge_co_project(p_project uuid, p_parent uuid default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  p projects; v_parent uuid; v_co uuid; v_n int; q record; t record; v_status co_status; v_signed timestamptz;
begin
  if not is_admin() and (public.uid() is not null or session_user = 'authenticator') then raise exception 'Only an admin can merge'; end if;
  select * into p from projects where id = p_project;
  if p.id is null or not p.imported then return null; end if;
  v_parent := coalesce(p_parent, jobber_co_parent(p.company_id, p.client_id, p.created_at, p.id,
    (select sum(round(ll.quantity * ll.unit_price))::bigint from quotes qq join quote_lines ll on ll.quote_id = qq.id
      where qq.project_id = p.id and (not ll.is_option or ll.option_selected))));
  if v_parent is not null and (v_parent = p.id or not exists (select 1 from projects where id = v_parent and company_id = p.company_id)) then
    raise exception 'Pick a job in the same company';
  end if;
  if v_parent is null then v_parent := jobber_placeholder_job(p.company_id, p.client_id, p.created_at); end if;
  perform set_config('app.importing', 'on', true);

  select * into q from quotes where project_id = p.id order by (kind = 'install') desc, created_at desc limit 1;
  v_status := case when q.status in ('client_signed', 'countersigned') or p.sold_at is not null then 'client_signed'
                   when q.status in ('declined', 'superseded') then 'void' else 'sent' end;
  v_signed := case when v_status = 'client_signed' then coalesce(q.client_signed_at, p.sold_at, p.created_at) end;
  select coalesce(max(number), 0) + 1 into v_n from change_orders where project_id = v_parent;
  update projects set jobber_id = null where id = p.id;
  insert into change_orders (project_id, number, title, type, origin, status, client_signed_at, created_at, jobber_id)
  values (v_parent, v_n, p.name, 'client_billed', 'client', v_status, v_signed, p.created_at, p.jobber_id)
  returning id into v_co;
  insert into change_order_lines (change_order_id, price_book_item_id, description, quantity, unit, unit_cost, unit_price, subcontractor_id)
  select v_co, l.price_book_item_id, l.description, l.quantity, l.unit, l.unit_cost, l.unit_price, l.subcontractor_id
    from quote_lines l where l.quote_id = q.id and (not l.is_option or l.option_selected)
   order by l.sort;
  -- change orders already hung on the stray project move with their numbers after this one
  for t in select id from change_orders where project_id = p.id order by created_at loop
    v_n := v_n + 1;
    update change_orders set project_id = v_parent, number = v_n where id = t.id;
  end loop;
  -- everything else follows the job (sub / design contracts only when the parent has none for that sub)
  for t in select conrelid::regclass::text tbl from pg_constraint
            where confrelid = 'public.projects'::regclass and contype = 'f'
              and conrelid::regclass::text not in ('quotes', 'change_orders', 'sub_contracts', 'design_contracts') loop
    execute format('update %s set project_id = $1 where project_id = $2', t.tbl) using v_parent, p.id;
  end loop;
  update sub_contracts s set project_id = v_parent where s.project_id = p.id
     and not exists (select 1 from sub_contracts x where x.project_id = v_parent and x.subcontractor_id = s.subcontractor_id);
  update design_contracts set project_id = v_parent where project_id = p.id
     and not exists (select 1 from design_contracts x where x.project_id = v_parent);
  delete from projects where id = p.id;

  -- keep the parent's change orders numbered in date order
  update change_orders set number = -number where project_id = v_parent;
  update change_orders c set number = x.n from (
    select id, row_number() over (order by created_at, -number) n from change_orders where project_id = v_parent) x
   where c.id = x.id;
  perform set_config('app.importing', 'off', true);
  return v_co;
end $$;
revoke execute on function public.merge_co_project(uuid, uuid) from public, anon;
grant execute on function public.merge_co_project(uuid, uuid) to authenticated;

-- ------------------------------------------------------------------ data (live)
do $$
declare r record; j record; v_proj uuid; v_q uuid; v_total bigint; v_when timestamptz; n int := 0;
begin
  perform set_config('app.importing', 'on', true);
  -- a client's own job made straight in Jobber (no quote) that the old import had folded into the change order project
  for r in select p.* from projects p where p.imported and jobber_is_co(p.name) loop
    for j in select i.* from import_rows i
              where i.company_id = r.company_id and i.kind = 'jobs' and i.status = 'done'
                and jclient(i.company_id, coalesce(i.row ->> 'clientname', i.row ->> 'client')) = r.client_id
                and not jobber_is_co(i.row ->> 'title') and coalesce(i.row ->> 'title', '') !~* 'design'
                and coalesce(i.row ->> 'quote', i.row ->> 'quotenumber', '') = '' loop
      v_when := coalesce(jdate(j.row ->> 'createdat'), r.created_at - interval '1 day');
      v_total := coalesce(jmoney(j.row ->> 'total'), 0);
      insert into projects (company_id, client_id, property_id, name, status, salesperson_id, pm_id, sold_at, created_at,
                            start_date, completed_at, imported, jobber_id)
      values (r.company_id, r.client_id, r.property_id, coalesce(j.row ->> 'title', 'Job'),
              case when coalesce(j.row ->> 'completedat', '') <> '' or j.row ->> 'status' ~* 'archiv' then 'complete' else 'in_progress' end::project_status,
              r.salesperson_id, r.pm_id, v_when, v_when, jdate(j.row ->> 'startat')::date, jdate(j.row ->> 'completedat'), true,
              (select case when slug = 'fivestar' then '' else slug || ':' end from companies where id = r.company_id) || 'job:' || coalesce(j.row ->> 'jobnumber', j.row ->> 'job'))
      on conflict (jobber_id) do nothing returning id into v_proj;
      if v_proj is not null then
        insert into quotes (project_id, kind, status, client_signed_at, created_at, jobber_id)
        values (v_proj, 'install', 'countersigned', v_when, v_when, (select jobber_id from projects where id = v_proj)) returning id into v_q;
        insert into quote_lines (quote_id, description, quantity, unit, unit_cost, unit_price, sort)
        values (v_q, 'Jobber job #' || coalesce(j.row ->> 'jobnumber', j.row ->> 'job') || ': ' || coalesce(j.row ->> 'title', ''), 1, 'ls', 0, v_total, 0);
        n := n + 1;
      end if;
    end loop;
  end loop;
  raise notice 'Made % jobs from Jobber jobs without a quote', n;

  -- every change-order project left: onto its job, or a placeholder job when the job is from before Jobber
  for r in select id from projects where imported and jobber_is_co(name) order by created_at loop
    perform merge_co_project(r.id);
  end loop;

  -- "Actual Plants minus Contract Plants" is the Dawsons' change order (Tim)
  for r in select p.id, p.company_id, p.client_id, p.created_at from projects p where p.imported and p.name = 'Actual Plants minus Contract Plants' loop
    perform merge_co_project(r.id, jobber_co_parent(r.company_id, r.client_id, r.created_at, r.id, 1000000000));
  end loop;
  perform set_config('app.importing', 'off', true);
end $$;
