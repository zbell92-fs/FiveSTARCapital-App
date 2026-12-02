-- Signing by link, no login needed:
--   staff create a signing link for a sub contract (sub signs) or a change order (client signs);
--   the person opens /sign/<token>, sees only what they're allowed to see, types their name and signs.
-- The only things an anonymous visitor can do are these two token-gated functions.

create table sign_requests (
  token         uuid primary key default gen_random_uuid(),
  document_type text not null check (document_type in ('sub_contract', 'change_order')),
  document_id   uuid not null,
  project_id    uuid not null references projects(id) on delete cascade,
  signer_role   text not null check (signer_role in ('subcontractor', 'client')),
  created_by    uuid references profiles(id) on update cascade,
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null default now() + interval '30 days',
  signed_at     timestamptz,
  signer_name   text
);
create index on sign_requests (document_type, document_id);
alter table sign_requests enable row level security;
create policy sign_requests_read on sign_requests for select using (is_staff() and can_see_project(project_id));
grant select on sign_requests to authenticated;

-- Staff create (or reuse) the open link for a document.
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
  else
    raise exception 'Unknown document type %', p_type;
  end if;
  if v_project is null then raise exception 'This document can''t be sent for signature (already signed, still a draft, or internal)'; end if;
  if not (is_staff() and can_edit_project(v_project)) then raise exception 'You can''t send this for signature'; end if;

  select token into v_token from sign_requests
   where document_type = p_type and document_id = p_id and signed_at is null and expires_at > now()
   order by created_at desc limit 1;
  if v_token is null then
    insert into sign_requests (document_type, document_id, project_id, signer_role, created_by)
    values (p_type, p_id, v_project, v_role, auth.uid()) returning token into v_token;
  end if;
  if p_type = 'change_order' then update change_orders set status = 'sent' where id = p_id and status = 'approved'; end if;
  if p_type = 'sub_contract' then update sub_contracts set status = 'sent', sent_at = coalesce(sent_at, now()) where id = p_id and status = 'draft'; end if;
  return v_token;
end $$;

-- What the signer sees. Subs: their lines at COST and their milestones. Clients: change order at PRICE.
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

-- Sign it: records the signature with an audit trail and updates the document.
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
  values (r.document_type, r.document_id, trim(p_name), r.signer_role, now(), v_ip, left(p_user_agent, 400));

  if r.document_type = 'sub_contract' then
    update sub_contracts set status = 'signed', signed_at = now() where id = r.document_id;
  else
    update change_orders set status = 'client_signed', client_signed_at = now() where id = r.document_id;
  end if;
  return jsonb_build_object('ok', true, 'signed_at', now());
end $$;

revoke execute on function public.create_sign_request(text, uuid) from public, anon;
grant execute on function public.create_sign_request(text, uuid) to authenticated;
revoke execute on function public.get_sign_request(uuid) from public;
revoke execute on function public.sign_document(uuid, text, boolean, text) from public;
grant execute on function public.get_sign_request(uuid) to anon, authenticated;
grant execute on function public.sign_document(uuid, text, boolean, text) to anon, authenticated;
