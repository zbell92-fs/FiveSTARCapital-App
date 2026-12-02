-- Client portal: a private link per project (/portal/<token>), no login, like signing links.
-- The client sees PRICE only (never cost, subs' names or payouts): contract, change orders (and links to sign
-- pending ones), payment schedule, payments, balance, schedule, punch list and warranty dates.
-- They can send a message, add a punch item or ask for warranty service; each becomes a task for the right person.

create table portal_links (
  token          uuid primary key default gen_random_uuid(),
  project_id     uuid not null references projects(id) on delete cascade,
  created_by     uuid references profiles(id) on update cascade,
  created_at     timestamptz not null default now(),
  expires_at     timestamptz not null default now() + interval '2 years',
  revoked_at     timestamptz,
  last_opened_at timestamptz
);
create index on portal_links (project_id);
alter table portal_links enable row level security;
create policy portal_links_read on portal_links for select using (is_staff() and can_see_project(project_id));
grant select on portal_links to authenticated;

create table portal_requests (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects(id) on delete cascade,
  token       uuid references portal_links(token) on delete set null,
  kind        text not null check (kind in ('message', 'punch', 'warranty')),
  body        text not null check (length(trim(body)) between 1 and 2000),
  category    text check (category in ('softscape', 'hardscape', 'underground')),
  created_at  timestamptz not null default now()
);
create index on portal_requests (project_id, created_at desc);
alter table portal_requests enable row level security;
create policy portal_requests_read on portal_requests for select using (is_staff() and can_see_project(project_id));
grant select on portal_requests to authenticated;

-- Staff: get (or make) the project's portal link.
create or replace function public.create_portal_link(p_project uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_token uuid;
begin
  if not (is_staff() and can_edit_project(p_project)) then raise exception 'You can''t share this project''s portal'; end if;
  select token into v_token from portal_links
   where project_id = p_project and revoked_at is null and expires_at > now()
   order by created_at desc limit 1;
  if v_token is null then
    insert into portal_links (project_id, created_by) values (p_project, public.uid()) returning token into v_token;
  end if;
  return v_token;
end $$;

-- Staff: turn off every link for the project (e.g. sent to the wrong person). A new one can be made after.
create or replace function public.revoke_portal_links(p_project uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (is_staff() and can_edit_project(p_project)) then raise exception 'You can''t change this project''s portal'; end if;
  update portal_links set revoked_at = now() where project_id = p_project and revoked_at is null;
end $$;

revoke execute on function public.create_portal_link(uuid) from public, anon;
revoke execute on function public.revoke_portal_links(uuid) from public, anon;
grant execute on function public.create_portal_link(uuid) to authenticated;
grant execute on function public.revoke_portal_links(uuid) to authenticated;

create or replace function public.portal_project(p_token uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select project_id from portal_links where token = p_token and revoked_at is null and expires_at > now();
$$;
revoke execute on function public.portal_project(uuid) from public, anon, authenticated;

-- What the client sees.
create or replace function public.get_client_portal(p_token uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_project uuid; r record; v_contract bigint; v_cos bigint; v_paid bigint;
begin
  v_project := portal_project(p_token);
  if v_project is null then return jsonb_build_object('error', 'This link is not active. Please call the office for a new one.'); end if;
  update portal_links set last_opened_at = now() where token = p_token;

  select p.*, c.name as client_name, pp.street, pp.city,
         cm.display_name as company, cm.slug as company_slug, cm.cslb_license, cm.phone as company_phone,
         pm.full_name as pm_name, pm.phone as pm_phone, sp.full_name as sales_name
    into r
    from projects p join clients c on c.id = p.client_id left join properties pp on pp.id = p.property_id
    join companies cm on cm.id = p.company_id
    left join profiles pm on pm.id = p.pm_id left join profiles sp on sp.id = p.salesperson_id
   where p.id = v_project;

  select coalesce(sum(round(ql.quantity * ql.unit_price)), 0) into v_contract
    from quotes q join quote_lines ql on ql.quote_id = q.id
   where q.project_id = v_project and q.kind = 'install' and q.status = 'countersigned' and (not ql.is_option or ql.option_selected);
  select coalesce(sum(round(l.quantity * l.unit_price)), 0) into v_cos
    from change_orders co join change_order_lines l on l.change_order_id = co.id
   where co.project_id = v_project and co.type = 'client_billed' and co.status = 'client_signed';
  select coalesce(sum(amount), 0) into v_paid from client_payments where project_id = v_project and design_contract_id is null;

  return jsonb_build_object(
    'company', r.company, 'company_slug', r.company_slug, 'cslb_license', r.cslb_license, 'company_phone', r.company_phone,
    'client', r.client_name, 'project', r.name, 'status', r.status,
    'address', concat_ws(', ', r.street, r.city),
    'pm', r.pm_name, 'pm_phone', r.pm_phone, 'salesperson', r.sales_name,
    'job_walk_at', r.job_walk_at, 'start_date', r.start_date, 'completed_at', r.completed_at,
    'contract', v_contract, 'change_orders_total', v_cos, 'paid', v_paid, 'balance', v_contract + v_cos - v_paid,
    'scope', coalesce((
      select jsonb_agg(jsonb_build_object('section', coalesce(qs.name, 'Work'), 'description', ql.description,
               'quantity', ql.quantity, 'unit', ql.unit, 'total', round(ql.quantity * ql.unit_price)) order by qs.sort, ql.sort)
        from quotes q join quote_lines ql on ql.quote_id = q.id left join quote_sections qs on qs.id = ql.section_id
       where q.project_id = v_project and q.kind = 'install' and q.status = 'countersigned' and (not ql.is_option or ql.option_selected)), '[]'),
    'change_orders', coalesce((
      select jsonb_agg(jsonb_build_object('number', co.number, 'title', co.title, 'reason', co.reason, 'status', co.status,
               'signed_at', co.client_signed_at,
               'total', (select coalesce(sum(round(l.quantity * l.unit_price)), 0) from change_order_lines l where l.change_order_id = co.id),
               'sign_token', (select sr.token from sign_requests sr where sr.document_type = 'change_order' and sr.document_id = co.id
                                and sr.signed_at is null and sr.expires_at > now() order by sr.created_at desc limit 1))
             order by co.number)
        from change_orders co
       where co.project_id = v_project and co.type = 'client_billed' and co.status in ('sent', 'client_signed')), '[]'),
    'milestones', coalesce((
      select jsonb_agg(jsonb_build_object('name', m.name, 'amount', m.amount, 'is_deposit', m.is_deposit,
               'status', case when m.status = 'paid' or (select coalesce(sum(cp.amount), 0) from client_payments cp where cp.milestone_id = m.id) >= m.amount
                              then 'paid' else m.status::text end) order by m.sort)
        from payment_milestones m where m.project_id = v_project), '[]'),
    'payments', coalesce((
      select jsonb_agg(jsonb_build_object('amount', cp.amount, 'method', cp.method, 'received_at', cp.received_at) order by cp.received_at)
        from client_payments cp where cp.project_id = v_project and cp.design_contract_id is null), '[]'),
    'schedule', coalesce((
      select jsonb_agg(jsonb_build_object('name', s.name, 'start_date', s.start_date, 'end_date', s.end_date, 'done', s.done_at is not null)
             order by s.start_date, s.sort)
        from schedule_items s where s.project_id = v_project), '[]'),
    'punch', coalesce((
      select jsonb_agg(jsonb_build_object('description', pi.description, 'done', pi.done_at is not null, 'by_client', pi.added_by_client))
        from punch_items pi where pi.project_id = v_project), '[]'),
    'warranty', case when r.completed_at is null then null else jsonb_build_object(
      'softscape_until', (r.completed_at + interval '90 days')::date,
      'hardscape_until', (r.completed_at + interval '1 year')::date) end,
    'requests', coalesce((
      select jsonb_agg(jsonb_build_object('kind', pr.kind, 'body', pr.body, 'created_at', pr.created_at) order by pr.created_at desc)
        from (select * from portal_requests where project_id = v_project order by created_at desc limit 20) pr), '[]')
  );
end $$;

-- Client sends a message, adds a punch item, or asks for warranty service.
-- Goes to the PM; warranty after 90 days (or no PM) goes to the owner hand-off recipients (Tim).
create or replace function public.portal_request(p_token uuid, p_kind text, p_body text, p_category text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_project uuid; p record; v_who uuid; v_title text; v_req uuid;
begin
  v_project := portal_project(p_token);
  if v_project is null then raise exception 'This link is not active. Please call the office.'; end if;
  if p_kind not in ('message', 'punch', 'warranty') then raise exception 'Unknown request'; end if;
  if length(trim(coalesce(p_body, ''))) = 0 then raise exception 'Please write a few words first.'; end if;
  if length(p_body) > 2000 then raise exception 'Please keep it under 2,000 characters.'; end if;
  if (select count(*) from portal_requests where token = p_token and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Too many requests today. Please call the office.';
  end if;
  if p_kind = 'warranty' and coalesce(p_category, '') not in ('softscape', 'hardscape', 'underground') then
    raise exception 'Pick what the warranty request is about.';
  end if;

  select pr.*, c.name as client into p from projects pr join clients c on c.id = pr.client_id where pr.id = v_project;
  insert into portal_requests (project_id, token, kind, body, category)
  values (v_project, p_token, p_kind, trim(p_body), case when p_kind = 'warranty' then p_category end) returning id into v_req;

  if p_kind = 'punch' then
    insert into punch_items (project_id, description, added_by_client) values (v_project, trim(p_body), true);
  elsif p_kind = 'warranty' then
    insert into warranty_tickets (project_id, description, category) values (v_project, trim(p_body), p_category);
  end if;

  v_title := format('%s (%s %s): %s',
    case p_kind when 'message' then 'Client message' when 'punch' then 'Client punch item' else 'Warranty request' end,
    p.client, p.name, left(trim(p_body), 140));

  if p.pm_id is not null and not (p_kind = 'warranty' and p.completed_at is not null and now() > p.completed_at + interval '90 days') then
    insert into tasks (company_id, project_id, title, assignee_id, due_date, source, source_key)
    values (p.company_id, v_project, v_title, p.pm_id, current_date + 1, 'portal', format('portal:%s:%s', v_req, p.pm_id));
  else
    for v_who in select * from owner_task_recipients(p.company_id) loop
      insert into tasks (company_id, project_id, title, assignee_id, due_date, source, source_key)
      values (p.company_id, v_project, v_title, v_who, current_date + 1, 'portal', format('portal:%s:%s', v_req, v_who));
    end loop;
  end if;
  return jsonb_build_object('ok', true);
end $$;

grant execute on function public.get_client_portal(uuid) to anon, authenticated;
grant execute on function public.portal_request(uuid, text, text, text) to anon, authenticated;
