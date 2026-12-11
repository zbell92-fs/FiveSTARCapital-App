-- Sub portal: a private, revocable link per sub PER COMPANY (/sub/<token>, no login), branded as that company.
-- Portal plan Phase A (reports/CRM interfaces and portal design.md), defaults Tim accepted:
-- - Subs see the job address, access notes and the PM (name + phone), never the client's name, phone or price.
-- - Each job: dates ("expected by" = end of their schedule items), scope at COST, change orders touching them,
--   what still needs their signature (links straight to /sign), punch and warranty items assigned to them.
-- - Payments: status in plain words, check/ACH + date, gross - taken out = net, and WHY it is held.
-- - Compliance banner (license / GL / workers' comp / city license / W-9). They can't upload yet (needs an Edge
--   Function): "I have a new certificate" sends the office a task and tells them where to email it.
-- - Sub marks a punch / warranty item done -> task for the PM to check and close it (PM confirms = done_at / resolved).
-- - Language per sub (subcontractors.language, 20261207002600) drives their pages; they can switch it themselves.
-- Anon-callable additions: get_sub_portal, sub_portal_action.

alter table properties add column if not exists access_notes text;   -- gate code, dogs, parking: shown to subs
alter table punch_items add column if not exists sub_done_at timestamptz;
alter table warranty_tickets add column if not exists sub_done_at timestamptz;

create table if not exists sub_portal_links (
  token            uuid primary key default gen_random_uuid(),
  subcontractor_id uuid not null references subcontractors(id) on delete cascade,
  company_id       uuid not null references companies(id),
  created_by       uuid references profiles(id) on update cascade,
  created_at       timestamptz not null default now(),
  expires_at       timestamptz not null default now() + interval '2 years',
  revoked_at       timestamptz,
  last_opened_at   timestamptz
);
create index if not exists sub_portal_links_sub on sub_portal_links (subcontractor_id, company_id);
alter table sub_portal_links enable row level security;
drop policy if exists sub_portal_links_read on sub_portal_links;
create policy sub_portal_links_read on sub_portal_links for select using (is_staff() and is_office());
grant select on sub_portal_links to authenticated;

create table if not exists sub_portal_requests (
  id               uuid primary key default gen_random_uuid(),
  token            uuid references sub_portal_links(token) on delete set null,
  subcontractor_id uuid not null references subcontractors(id) on delete cascade,
  project_id       uuid references projects(id) on delete cascade,
  kind             text not null,
  body             text,
  created_at       timestamptz not null default now()
);
create index if not exists sub_portal_requests_token on sub_portal_requests (token, created_at desc);
alter table sub_portal_requests enable row level security;
drop policy if exists sub_portal_requests_read on sub_portal_requests;
create policy sub_portal_requests_read on sub_portal_requests for select using (is_staff() and (is_office() or (project_id is not null and can_see_project(project_id))));
grant select on sub_portal_requests to authenticated;

-- Who may hand a sub their link: the office, or a PM who runs a job in that company the sub is on.
create or replace function public.can_share_sub_portal(p_sub uuid, p_company uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_staff() and (is_office() or exists (
    select 1 from projects p join sub_contracts sc on sc.project_id = p.id
     where p.company_id = p_company and sc.subcontractor_id = p_sub and p.pm_id = public.uid()));
$$;
revoke execute on function public.can_share_sub_portal(uuid, uuid) from public, anon;
grant execute on function public.can_share_sub_portal(uuid, uuid) to authenticated;

create or replace function public.create_sub_portal_link(p_sub uuid, p_company uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_token uuid;
begin
  if not can_share_sub_portal(p_sub, p_company) then raise exception 'You can''t share this sub''s page'; end if;
  select token into v_token from sub_portal_links
   where subcontractor_id = p_sub and company_id = p_company and revoked_at is null and expires_at > now()
   order by created_at desc limit 1;
  if v_token is null then
    insert into sub_portal_links (subcontractor_id, company_id, created_by) values (p_sub, p_company, public.uid()) returning token into v_token;
  end if;
  return v_token;
end $$;

create or replace function public.revoke_sub_portal_links(p_sub uuid, p_company uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not can_share_sub_portal(p_sub, p_company) then raise exception 'You can''t change this sub''s page'; end if;
  update sub_portal_links set revoked_at = now() where subcontractor_id = p_sub and company_id = p_company and revoked_at is null;
end $$;

-- Staff: when the sub last opened it (for the share box).
create or replace function public.sub_portal_status(p_sub uuid, p_company uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when can_share_sub_portal(p_sub, p_company) then (
    select jsonb_build_object('active', count(*) > 0, 'last_opened_at', max(last_opened_at))
      from sub_portal_links where subcontractor_id = p_sub and company_id = p_company and revoked_at is null and expires_at > now()) end;
$$;
revoke execute on function public.create_sub_portal_link(uuid, uuid) from public, anon;
revoke execute on function public.revoke_sub_portal_links(uuid, uuid) from public, anon;
revoke execute on function public.sub_portal_status(uuid, uuid) from public, anon;
grant execute on function public.create_sub_portal_link(uuid, uuid) to authenticated;
grant execute on function public.revoke_sub_portal_links(uuid, uuid) to authenticated;
grant execute on function public.sub_portal_status(uuid, uuid) to authenticated;

-- An open signing token for something the sub still has to sign (made on demand; reused while open).
create or replace function public.sub_sign_token(p_type text, p_doc uuid, p_project uuid, p_sub uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  select token into v from sign_requests
   where document_type = p_type and document_id = p_doc and signed_at is null and expires_at > now()
     and (p_type <> 'co_signoff' or subcontractor_id = p_sub)
   order by created_at desc limit 1;
  if v is null then
    insert into sign_requests (document_type, document_id, project_id, signer_role, subcontractor_id)
    values (p_type, p_doc, p_project, 'subcontractor', case when p_type = 'co_signoff' then p_sub end) returning token into v;
  end if;
  return v;
end $$;
revoke execute on function public.sub_sign_token(text, uuid, uuid, uuid) from public, anon, authenticated;

-- Why a sub payment is waiting, in plain words (empty = nothing in the way).
create or replace function public.sub_payout_holds(p_payout uuid) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare po record; s record; v text[] := '{}'; v_cos text;
begin
  select * into po from payouts where id = p_payout;
  if po.kind <> 'sub_payment' or po.status in ('paid', 'void') then return v; end if;
  select * into s from subcontractors where id = po.payee_sub_id;
  if not exists (select 1 from sub_contracts where project_id = po.project_id and subcontractor_id = po.payee_sub_id and status = 'signed') then
    v := v || 'Your subcontract for this job isn''t signed yet'::text;
  end if;
  select string_agg('change order ' || u.number, ', ') into v_cos from unsigned_co_signoffs(po.project_id, po.payee_sub_id) u;
  if v_cos is not null then v := v || format('You haven''t signed off on %s', v_cos); end if;
  if s.insurance_wc_expires is null then v := v || 'No workers'' comp certificate on file'::text;
  elsif s.insurance_wc_expires < current_date then v := v || format('Workers'' comp expired %s', to_char(s.insurance_wc_expires, 'Mon DD, YYYY')); end if;
  if s.insurance_gl_expires < current_date then v := v || format('General liability insurance expired %s', to_char(s.insurance_gl_expires, 'Mon DD, YYYY')); end if;
  if s.license_expires < current_date then v := v || format('CSLB license expired %s', to_char(s.license_expires, 'Mon DD, YYYY')); end if;
  return v;
end $$;
revoke execute on function public.sub_payout_holds(uuid) from public, anon, authenticated;

create or replace function public.sub_portal_link(p_token uuid) returns sub_portal_links
language sql stable security definer set search_path = public as $$
  select * from sub_portal_links where token = p_token and revoked_at is null and expires_at > now();
$$;
revoke execute on function public.sub_portal_link(uuid) from public, anon, authenticated;

-- What the sub sees.
create or replace function public.get_sub_portal(p_token uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l sub_portal_links; s record; cm record; v_jobs jsonb; v_pay jsonb; v_comp jsonb; v_papers jsonb;
begin
  l := sub_portal_link(p_token);
  if l.token is null then return jsonb_build_object('error', 'This link is not active. Please call the office for a new one.'); end if;
  update sub_portal_links set last_opened_at = now() where token = p_token;
  select * into s from subcontractors where id = l.subcontractor_id;
  select * into cm from companies where id = l.company_id;

  -- Compliance: each item with its state (ok / soon = within 30 days / expired / missing), blocking ones hold payment.
  v_comp := jsonb_build_array(
    jsonb_build_object('item', 'CSLB license', 'date', s.license_expires, 'blocking', true,
      'state', case when s.license_expires is null then 'unknown' when s.license_expires < current_date then 'expired' when s.license_expires < current_date + 30 then 'soon' else 'ok' end),
    jsonb_build_object('item', 'General liability insurance', 'date', s.insurance_gl_expires, 'blocking', true,
      'state', case when s.insurance_gl_expires is null then 'unknown' when s.insurance_gl_expires < current_date then 'expired' when s.insurance_gl_expires < current_date + 30 then 'soon' else 'ok' end),
    jsonb_build_object('item', 'Workers'' comp', 'date', s.insurance_wc_expires, 'blocking', true,
      'state', case when s.insurance_wc_expires is null then 'missing' when s.insurance_wc_expires < current_date then 'expired' when s.insurance_wc_expires < current_date + 30 then 'soon' else 'ok' end),
    jsonb_build_object('item', 'City business license', 'date', s.city_license_expires, 'blocking', false,
      'state', case when not s.city_license_on_file then 'missing' when s.city_license_expires < current_date then 'expired' when s.city_license_expires < current_date + 30 then 'soon' else 'ok' end),
    jsonb_build_object('item', 'W-9', 'date', null, 'blocking', false, 'state', case when s.w9_on_file then 'ok' else 'missing' end));

  select coalesce(jsonb_agg(j order by (j->>'done')::boolean, j->>'start' nulls last, j->>'address'), '[]') into v_jobs from (
    select jsonb_build_object(
      'project_id', p.id,
      'address', concat_ws(', ', pp.street, pp.city), 'street', pp.street, 'city', pp.city, 'postal_code', pp.postal_code,
      'access_notes', pp.access_notes,
      'pm', pm.full_name, 'pm_phone', pm.phone,
      'done', p.completed_at is not null or p.status in ('complete', 'cancelled'),
      'completed_at', p.completed_at,
      'start', (select min(si.start_date) from schedule_items si where si.project_id = p.id and si.subcontractor_id = s.id),
      'expected_by', (select max(si.end_date) from schedule_items si where si.project_id = p.id and si.subcontractor_id = s.id),
      'schedule', coalesce((select jsonb_agg(jsonb_build_object('id', si.id, 'name', si.name, 'start', si.start_date, 'end', si.end_date,
                     'confirmed', si.sub_confirmed_at is not null, 'done', si.done_at is not null) order by si.start_date, si.sort)
                   from schedule_items si where si.project_id = p.id and si.subcontractor_id = s.id), '[]'),
      'contract', (select jsonb_build_object('status', sc.status, 'signed_at', sc.signed_at,
                     'sign_token', case when sc.status = 'signed' then (select token from sign_requests where document_type = 'sub_contract' and document_id = sc.id and signed_at is not null order by signed_at desc limit 1)
                                        when sc.status = 'void' then null else sub_sign_token('sub_contract', sc.id, p.id, s.id) end,
                     'lines', coalesce((select jsonb_agg(jsonb_build_object('description', x.description, 'quantity', x.quantity, 'unit', x.unit,
                                 'unit_cost', x.unit_cost, 'total', round(x.quantity * x.unit_cost)) order by x.description)
                               from sub_contract_lines x where x.sub_contract_id = sc.id), '[]'),
                     'total', (select coalesce(sum(round(x.quantity * x.unit_cost)), 0) from sub_contract_lines x where x.sub_contract_id = sc.id))
                   from sub_contracts sc where sc.project_id = p.id and sc.subcontractor_id = s.id),
      'change_orders', coalesce((select jsonb_agg(jsonb_build_object('number', c.number, 'title', c.title,
                     'signed', so.status = 'signed', 'signed_at', so.signed_at,
                     'sign_token', case when so.status = 'signed'
                                        then (select token from sign_requests where document_type = 'co_signoff' and document_id = c.id and subcontractor_id = s.id and signed_at is not null order by signed_at desc limit 1)
                                        when c.status in ('approved', 'sent', 'client_signed') then sub_sign_token('co_signoff', c.id, p.id, s.id) end,
                     'total', (select coalesce(sum(round(x.quantity * x.unit_cost)), 0) from change_order_lines x where x.change_order_id = c.id and x.subcontractor_id = s.id))
                     order by c.number)
                   from change_orders c join change_order_sub_signoffs so on so.change_order_id = c.id and so.subcontractor_id = s.id
                  where c.project_id = p.id and c.status <> 'void' and c.status <> 'draft'), '[]'),
      'punch', coalesce((select jsonb_agg(jsonb_build_object('id', pu.id, 'description', pu.description, 'done', pu.done_at is not null,
                     'sub_done', pu.sub_done_at is not null) order by pu.done_at nulls first, pu.description)
                   from punch_items pu where pu.project_id = p.id and pu.subcontractor_id = s.id and (pu.done_at is null or pu.done_at > now() - interval '30 days')), '[]'),
      'warranty', coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'description', w.description, 'category', w.category, 'status', w.status,
                     'sub_done', w.sub_done_at is not null, 'created_at', w.created_at) order by w.created_at desc)
                   from warranty_tickets w where w.project_id = p.id and w.subcontractor_id = s.id and (w.status in ('open', 'scheduled') or w.created_at > now() - interval '60 days')), '[]')
    ) j
    from projects p
    left join properties pp on pp.id = p.property_id
    left join profiles pm on pm.id = p.pm_id
   where p.company_id = l.company_id
     and (exists (select 1 from sub_contracts sc where sc.project_id = p.id and sc.subcontractor_id = s.id and sc.status <> 'void')
       or exists (select 1 from change_order_sub_signoffs so join change_orders c on c.id = so.change_order_id where c.project_id = p.id and so.subcontractor_id = s.id and c.status <> 'void'))
     and (p.completed_at is null or p.completed_at > now() - interval '18 months')
  ) x;

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', po.id, 'kind', po.kind, 'address', concat_ws(', ', pp.street, pp.city),
      'what', case po.kind when 'sub_payment' then coalesce(sm.name, case when po.change_order_id is not null then 'Change order ' || c.number end, 'Payment')
                           when 'advance' then 'Advance' when 'backcharge' then 'Back-charge' else initcap(po.kind::text) end,
      'gross', coalesce(po.gross_amount, po.amount), 'taken_out', po.recovered_amount, 'net', po.amount,
      'status', po.status, 'due_by', po.due_by, 'paid_at', po.paid_at, 'method', po.paid_method, 'check_number', po.check_number,
      'note', case when po.kind in ('backcharge', 'advance') or po.recovered_amount > 0 then po.note end,
      'holds', to_jsonb(sub_payout_holds(po.id)))
      order by (po.status = 'paid'), coalesce(po.paid_at, po.created_at) desc), '[]') into v_pay
    from payouts po
    left join projects p on p.id = po.project_id left join properties pp on pp.id = p.property_id
    left join sub_milestones sm on sm.id = po.sub_milestone_id left join change_orders c on c.id = po.change_order_id
   where po.payee_sub_id = s.id and po.company_id = l.company_id and po.status <> 'void'
     and po.kind in ('sub_payment', 'advance', 'backcharge')
     and (po.status <> 'paid' or po.paid_at > now() - interval '1 year');

  return jsonb_build_object(
    'company', cm.display_name, 'company_slug', cm.slug, 'company_phone', cm.phone, 'company_email', cm.send_from_email,
    'cslb_license', cm.cslb_license,
    'sub', s.company_name, 'contact', s.contact_name, 'language', s.language,
    'compliance', v_comp, 'jobs', v_jobs, 'payments', v_pay);
end $$;
revoke execute on function public.get_sub_portal(uuid) from public;
grant execute on function public.get_sub_portal(uuid) to anon, authenticated;

-- What the sub can do: confirm dates, say a punch / warranty item is done, send a message, say they have new papers,
-- change their language. Each one that needs a person becomes a task (PM for a job, else the office).
create or replace function public.sub_portal_action(p_token uuid, p_action text, p_id uuid default null, p_body text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l sub_portal_links; s record; v_project uuid; v_title text; v_req uuid; v_pm uuid; v_who uuid; v_addr text;
begin
  l := sub_portal_link(p_token);
  if l.token is null then raise exception 'This link is not active. Please call the office.'; end if;
  if p_action not in ('confirm_dates', 'punch_done', 'warranty_done', 'message', 'papers', 'language') then raise exception 'Unknown request'; end if;
  if (select count(*) from sub_portal_requests where token = p_token and created_at > now() - interval '1 day') >= 30 then
    raise exception 'Too many requests today. Please call the office.';
  end if;
  if length(coalesce(p_body, '')) > 2000 then raise exception 'Please keep it under 2,000 characters.'; end if;
  select * into s from subcontractors where id = l.subcontractor_id;

  if p_action = 'language' then
    if p_body not in ('en', 'es') then raise exception 'Unknown language'; end if;
    update subcontractors set language = p_body where id = s.id;
    return jsonb_build_object('ok', true);
  end if;

  if p_action = 'confirm_dates' then
    update schedule_items si set sub_confirmed_at = coalesce(si.sub_confirmed_at, now())
      from projects p where si.id = p_id and p.id = si.project_id and si.subcontractor_id = s.id and p.company_id = l.company_id
      returning si.project_id into v_project;
    if v_project is null then raise exception 'That date isn''t yours to confirm.'; end if;
    insert into sub_portal_requests (token, subcontractor_id, project_id, kind) values (p_token, s.id, v_project, p_action);
    return jsonb_build_object('ok', true);
  elsif p_action = 'punch_done' then
    update punch_items pu set sub_done_at = now()
      from projects p where pu.id = p_id and p.id = pu.project_id and pu.subcontractor_id = s.id and p.company_id = l.company_id
       and pu.done_at is null and pu.sub_done_at is null
      returning pu.project_id, 'punch item: ' || left(pu.description, 120) into v_project, v_title;
  elsif p_action = 'warranty_done' then
    update warranty_tickets w set sub_done_at = now()
      from projects p where w.id = p_id and p.id = w.project_id and w.subcontractor_id = s.id and p.company_id = l.company_id
       and w.status in ('open', 'scheduled') and w.sub_done_at is null
      returning w.project_id, 'warranty item: ' || left(w.description, 120) into v_project, v_title;
  elsif p_action = 'message' then
    if length(trim(coalesce(p_body, ''))) = 0 then raise exception 'Please write a few words first.'; end if;
    if p_id is not null then
      select p.id into v_project from projects p where p.id = p_id and p.company_id = l.company_id
         and (exists (select 1 from sub_contracts sc where sc.project_id = p.id and sc.subcontractor_id = s.id)
           or exists (select 1 from change_order_sub_signoffs so join change_orders c on c.id = so.change_order_id where c.project_id = p.id and so.subcontractor_id = s.id));
      if v_project is null then raise exception 'That job isn''t yours.'; end if;
    end if;
  end if;
  if p_action in ('punch_done', 'warranty_done') and v_project is null then raise exception 'That item isn''t open or isn''t yours.'; end if;

  insert into sub_portal_requests (token, subcontractor_id, project_id, kind, body)
  values (p_token, s.id, v_project, p_action, nullif(trim(coalesce(p_body, '')), '')) returning id into v_req;

  select p.pm_id, concat_ws(', ', pp.street, pp.city) into v_pm, v_addr
    from projects p left join properties pp on pp.id = p.property_id where p.id = v_project;
  v_title := case p_action
    when 'punch_done' then format('%s says this %s is done: check it and close it (%s)', s.company_name, v_title, v_addr)
    when 'warranty_done' then format('%s says this %s is done: check it and close it (%s)', s.company_name, v_title, v_addr)
    when 'papers' then format('%s has new compliance papers (insurance / license / W-9): get a copy and update their dates', s.company_name)
    else format('Message from %s%s: %s', s.company_name, case when v_addr is not null then ' (' || v_addr || ')' else '' end, left(trim(p_body), 160)) end;

  if v_pm is not null and p_action <> 'papers' then
    insert into tasks (company_id, project_id, title, notes, assignee_id, due_date, source, source_key)
    values (l.company_id, v_project, v_title, nullif(trim(coalesce(p_body, '')), ''), v_pm, current_date + 1, 'sub_portal', format('subportal:%s:%s', v_req, v_pm));
  else
    for v_who in select * from front_office_recipients(l.company_id) union select * from office_task_recipients() where p_action = 'papers' loop
      insert into tasks (company_id, project_id, title, notes, assignee_id, due_date, source, source_key)
      values (l.company_id, v_project, v_title, nullif(trim(coalesce(p_body, '')), ''), v_who, current_date + 1, 'sub_portal', format('subportal:%s:%s', v_req, v_who))
      on conflict (source_key) do nothing;
    end loop;
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.sub_portal_action(uuid, text, uuid, text) from public;
grant execute on function public.sub_portal_action(uuid, text, uuid, text) to anon, authenticated;

-- Staff: the job's access notes (gate code, dogs, parking) that subs see on their page.
create or replace function public.set_access_notes(p_project uuid, p_notes text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (is_staff() and can_edit_project(p_project)) then raise exception 'You can''t change this job'; end if;
  update properties set access_notes = nullif(trim(coalesce(p_notes, '')), '')
   where id = (select property_id from projects where id = p_project);
end $$;
revoke execute on function public.set_access_notes(uuid, text) from public, anon;
grant execute on function public.set_access_notes(uuid, text) to authenticated;

create or replace function public.get_access_notes(p_project uuid) returns text
language sql stable security definer set search_path = public as $$
  select pp.access_notes from projects p join properties pp on pp.id = p.property_id where p.id = p_project and is_staff() and can_see_project(p_project);
$$;
revoke execute on function public.get_access_notes(uuid) from public, anon;
grant execute on function public.get_access_notes(uuid) to authenticated;
