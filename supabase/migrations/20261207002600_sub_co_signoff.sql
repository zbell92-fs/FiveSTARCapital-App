-- Sub sign-off on change orders (Tim's rule: every change order touching a sub's scope needs that sub's sign-off).
-- Portal plan, Phase A item 1 (reports/CRM interfaces and portal design.md).
-- - change_order_sub_signoffs rows follow the CO's lines: a sub with lines on a CO gets a row; editing that sub's lines
--   resets it to unsigned; removing all their lines removes the row.
-- - create_co_signoff_request(co, sub) -> /sign/<token> showing ONLY that sub's lines at COST (never client price).
-- - Signing marks the sign-off signed. A sub payment can't be approved while a live CO touching that sub on the
--   job is unsigned by them (payout_checklist line + enforce_signed_before_payout).
-- - subcontractors.language ('en' / 'es') is the sub's page language (sign pages, sub portal).

alter table subcontractors add column if not exists language text not null default 'en' check (language in ('en', 'es'));

alter table sign_requests add column if not exists subcontractor_id uuid references subcontractors(id);
alter table sign_requests drop constraint if exists sign_requests_document_type_check;
alter table sign_requests add constraint sign_requests_document_type_check
  check (document_type in ('sub_contract', 'change_order', 'completion', 'quote', 'co_signoff'));
alter table signatures drop constraint if exists signatures_document_type_check;
alter table signatures add constraint signatures_document_type_check
  check (document_type in ('quote','design_contract','sub_contract','change_order','materials_signoff','completion_signoff','lien_release','co_signoff'));

-- Keep sign-off rows in step with the lines.
create or replace function public.sync_co_signoffs() returns trigger
language plpgsql security definer set search_path = public as $$
declare k record;
begin
  if current_setting('app.importing', true) = 'on' then return null; end if;
  for k in
    select distinct x.co, x.sub from (
      select new.change_order_id co, new.subcontractor_id sub where tg_op in ('INSERT', 'UPDATE')
      union all select old.change_order_id, old.subcontractor_id where tg_op in ('UPDATE', 'DELETE')) x
     where x.sub is not null
  loop
    if exists (select 1 from change_order_lines where change_order_id = k.co and subcontractor_id = k.sub) then
      insert into change_order_sub_signoffs (change_order_id, subcontractor_id, status, signed_at)
      values (k.co, k.sub, 'sent', null)
      on conflict (change_order_id, subcontractor_id) do update set status = 'sent', signed_at = null;
    else
      delete from change_order_sub_signoffs where change_order_id = k.co and subcontractor_id = k.sub;
    end if;
  end loop;
  return null;
end $$;
revoke execute on function public.sync_co_signoffs() from public, anon, authenticated;
drop trigger if exists co_lines_signoffs on change_order_lines;
create trigger co_lines_signoffs after insert or update or delete on change_order_lines
  for each row execute function public.sync_co_signoffs();

-- Rows for change orders that already have sub lines (app-made jobs only; imported COs have no subs on their lines).
insert into change_order_sub_signoffs (change_order_id, subcontractor_id, status)
select distinct l.change_order_id, l.subcontractor_id, 'sent'::signature_status
  from change_order_lines l join change_orders c on c.id = l.change_order_id
 where l.subcontractor_id is not null and c.status <> 'void'
on conflict do nothing;

-- Unsigned sub sign-offs on live change orders for one job + sub.
create or replace function public.unsigned_co_signoffs(p_project uuid, p_sub uuid) returns table (change_order_id uuid, number int, title text)
language sql stable security definer set search_path = public as $$
  select c.id, c.number, c.title from change_order_sub_signoffs so join change_orders c on c.id = so.change_order_id
   where c.project_id = p_project and so.subcontractor_id = p_sub and so.status <> 'signed'
     and c.status in ('approved', 'sent', 'client_signed')
   order by c.number
$$;
revoke execute on function public.unsigned_co_signoffs(uuid, uuid) from public, anon;
grant execute on function public.unsigned_co_signoffs(uuid, uuid) to authenticated;

create or replace function public.create_co_signoff_request(p_co uuid, p_sub uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_project uuid; v_token uuid;
begin
  select c.project_id into v_project from change_orders c
    join change_order_sub_signoffs so on so.change_order_id = c.id and so.subcontractor_id = p_sub
   where c.id = p_co and c.status <> 'void' and so.status <> 'signed';
  if v_project is null then raise exception 'Nothing for this sub to sign on this change order (already signed, void, or none of their work)'; end if;
  if not (is_staff() and can_edit_project(v_project)) then raise exception 'You can''t send this for signature'; end if;
  select token into v_token from sign_requests
   where document_type = 'co_signoff' and document_id = p_co and subcontractor_id = p_sub and signed_at is null and expires_at > now()
   order by created_at desc limit 1;
  if v_token is null then
    insert into sign_requests (document_type, document_id, project_id, signer_role, created_by, subcontractor_id)
    values ('co_signoff', p_co, v_project, 'subcontractor', public.uid(), p_sub) returning token into v_token;
  end if;
  return v_token;
end $$;
revoke execute on function public.create_co_signoff_request(uuid, uuid) from public, anon;
grant execute on function public.create_co_signoff_request(uuid, uuid) to authenticated;

-- A sign-off link whose lines changed after it was made must not be signed: the reset sets the row back to 'sent' but
-- the old link still points at it, so the sign page always shows the CURRENT lines (it reads them live), which is what
-- the sub signs.

-- Signing page data (adds 'co_signoff'; quote / others unchanged from 20261207000700).
create or replace function public.get_sign_request(p_token uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare sr record; v jsonb; co record; vars jsonb;
begin
  select s.*, p.company_id into sr from sign_requests s join projects p on p.id = s.project_id where s.token = p_token;
  if found and sr.document_type = 'co_signoff' then
    if sr.signed_at is null and sr.expires_at < now() then return jsonb_build_object('error', 'This signing link has expired. Ask the office for a new one.'); end if;
    select c.*, p.name project_name, pp.street, pp.city, cm.display_name company, cm.cslb_license, cm.phone company_phone, cm.slug company_slug,
           s.company_name sub_name, s.language sub_language
      into co
      from change_orders c join projects p on p.id = c.project_id left join properties pp on pp.id = p.property_id
      join companies cm on cm.id = p.company_id join subcontractors s on s.id = sr.subcontractor_id
     where c.id = sr.document_id;
    return jsonb_build_object('type', 'co_signoff', 'signed_at', sr.signed_at, 'signer_name', sr.signer_name,
      'company', co.company, 'company_slug', co.company_slug, 'cslb_license', co.cslb_license, 'company_phone', co.company_phone,
      'project', co.project_name, 'address', concat_ws(', ', co.street, co.city),
      'number', co.number, 'title', co.title, 'reason', co.reason, 'subcontractor', co.sub_name, 'language', co.sub_language,
      'lines', coalesce((select jsonb_agg(jsonb_build_object('description', l.description, 'quantity', l.quantity, 'unit', l.unit,
                 'unit_cost', l.unit_cost, 'total', round(l.quantity * l.unit_cost)) order by l.description)
               from change_order_lines l where l.change_order_id = co.id and l.subcontractor_id = sr.subcontractor_id), '[]'),
      'total', (select coalesce(sum(round(l.quantity * l.unit_cost)), 0) from change_order_lines l
                where l.change_order_id = co.id and l.subcontractor_id = sr.subcontractor_id));
  end if;
  if found and sr.document_type = 'quote' then
    if sr.signed_at is null and sr.expires_at < now() then return jsonb_build_object('error', 'This signing link has expired. Ask the office for a new one.'); end if;
    v := coalesce((select contract_snapshot from quotes where id = sr.document_id), contract_document(sr.document_id, 'en'));
    return jsonb_build_object('type', 'quote', 'signed_at', sr.signed_at, 'signer_name', sr.signer_name,
      'company', v#>>'{company,name}', 'company_slug', v#>>'{company,slug}', 'cslb_license', v#>>'{company,license}',
      'company_phone', v#>>'{company,phone}', 'client', v#>>'{buyer,name}', 'address', v->>'site', 'title', 'Home improvement contract',
      'contract', v, 'warranty_url', v->>'warranty_url');
  end if;
  v := get_sign_request_base(p_token);
  if v ? 'error' then return v; end if;
  v := v || jsonb_build_object('warranty_url', (company_terms_json(v->>'company_slug'))->>'warranty_url');
  if sr.document_type = 'sub_contract' then
    v := v || jsonb_build_object('language', (select s.language from sub_contracts sc join subcontractors s on s.id = sc.subcontractor_id where sc.id = sr.document_id));
  end if;
  if sr.document_type = 'change_order' then
    select * into co from change_orders where id = sr.document_id;
    vars := jsonb_build_object('company', v->>'company');
    v := v || jsonb_build_object('payment_effect', co.payment_effect, 'schedule_effect', co.schedule_effect,
      'notices', jsonb_build_array(
        (select jsonb_build_object('title', t->>'title', 'body', fill_legal(t->>'body', vars)) from legal_text('change_order_note') t),
        (select jsonb_build_object('title', t->>'title', 'body', fill_legal(t->>'body', vars)) from legal_text('subcontractor_disclaimer') t)));
  end if;
  return v;
end $$;
revoke execute on function public.get_sign_request(uuid) from public;
grant execute on function public.get_sign_request(uuid) to anon, authenticated;

-- sign_document (adds 'co_signoff'; everything else unchanged from 20261207000700).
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
  if r.document_type = 'quote' and not exists (select 1 from quotes where id = r.document_id and status in ('draft', 'sent')) then
    raise exception 'This quote has changed or is no longer open. Ask your salesperson for a new link.';
  end if;
  if r.document_type = 'co_signoff' and not exists (
       select 1 from change_order_sub_signoffs so join change_orders c on c.id = so.change_order_id
        where so.change_order_id = r.document_id and so.subcontractor_id = r.subcontractor_id and c.status <> 'void') then
    raise exception 'This change order no longer includes your work, or was cancelled. Ask the PM.';
  end if;

  begin
    v_ip := split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1)::inet;
  exception when others then v_ip := null;
  end;

  update sign_requests set signed_at = now(), signer_name = trim(p_name) where token = p_token;
  insert into signatures (document_type, document_id, signer_name, signer_role, signed_at, ip_address, user_agent)
  values (case when r.document_type = 'completion' then 'completion_signoff' else r.document_type end, r.document_id, trim(p_name), r.signer_role, now(), v_ip, left(p_user_agent, 400));

  if r.document_type = 'sub_contract' then
    update sub_contracts set status = 'signed', signed_at = now() where id = r.document_id;
  elsif r.document_type = 'co_signoff' then
    update change_order_sub_signoffs set status = 'signed', signed_at = now()
     where change_order_id = r.document_id and subcontractor_id = r.subcontractor_id;
  elsif r.document_type = 'completion' then
    update projects set completed_at = now(), status = 'complete' where id = r.document_id and completed_at is null;
  elsif r.document_type = 'quote' then
    update quotes set status = 'client_signed', client_signed_at = now() where id = r.document_id;
    update quotes set contract_snapshot = contract_document(r.document_id) where id = r.document_id;
    insert into tasks (company_id, project_id, title, assignee_id, due_date, source, source_key)
    select p.company_id, p.id, format('%s signed the contract: countersign (mark sold) after checking it', c.name),
           coalesce(p.salesperson_id, (select o from owner_task_recipients(p.company_id) o limit 1)), current_date, 'contract_signed', format('contract_signed:%s', r.document_id)
      from projects p join clients c on c.id = p.client_id where p.id = r.project_id
    on conflict (source_key) do nothing;
  else
    update change_orders set status = 'client_signed', client_signed_at = now() where id = r.document_id;
  end if;
  return jsonb_build_object('ok', true, 'signed_at', now());
end $$;
revoke execute on function public.sign_document(uuid, text, boolean, text) from public;
grant execute on function public.sign_document(uuid, text, boolean, text) to anon, authenticated;

-- payout_checklist: adds "Change orders signed by the sub" (blocking). Rest unchanged from 20261206000100.
create or replace function public.payout_checklist(p_payout uuid)
returns table (check_name text, ok boolean, blocking boolean, detail text)
language plpgsql stable security definer set search_path = public as $$
declare po record; s record; c record; v_signed boolean; v_cos text;
begin
  select * into po from payouts where id = p_payout;
  if po.kind <> 'sub_payment' then return; end if;
  if not (is_staff() and can_see_project(po.project_id)) then return; end if;
  select * into s from subcontractors where id = po.payee_sub_id;
  select * into c from companies where id = po.company_id;
  select exists (select 1 from sub_contracts where project_id = po.project_id and subcontractor_id = po.payee_sub_id and status = 'signed') into v_signed;
  select string_agg('CO ' || u.number, ', ') into v_cos from unsigned_co_signoffs(po.project_id, po.payee_sub_id) u;

  return query select 'Subcontract signed'::text, v_signed, true, case when v_signed then 'Signed' else 'Not signed: send the signing link' end;
  return query select 'Change orders signed by the sub', v_cos is null, true,
    case when v_cos is null then 'Nothing waiting' else format('Waiting on the sub to sign %s: send the sign-off link', v_cos) end;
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

-- Payment guard: adds the change-order sign-off rule. Rest unchanged from 20261206000100.
create or replace function public.enforce_signed_before_payout() returns trigger
language plpgsql set search_path = public as $$
declare s record; c record; v_cos text;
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
    select string_agg('CO ' || u.number, ', ') into v_cos from unsigned_co_signoffs(new.project_id, new.payee_sub_id) u;
    if v_cos is not null then raise exception 'The sub hasn''t signed off on %: payment on hold', v_cos; end if;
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
