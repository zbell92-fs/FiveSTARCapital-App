-- Portal files (portal plan Phase A, the parts that needed a server function):
-- - PM-picked photos on the client portal: project_photos.client_visible (staff tick "Show to client"). The public page
--   asks the Edge Function "portal-files" (supabase/functions/portal-files), which checks the portal token with
--   portal_shared_photos() and returns short-lived signed URLs. Clients never get storage access.
-- - Subs upload compliance papers (insurance certificates, license, W-9) from their page: the Edge Function checks the
--   sub link (sub_portal_whoami), stores the file in the private bucket "sub-documents" (<sub_id>/<file>) and records it
--   with sub_portal_record_upload() -> sub_documents row + a task for the office to check it and update the dates.
-- The two service functions are callable only by the service role (granted in 20261207003300, live only).

alter table project_photos add column if not exists client_visible boolean not null default false;

create or replace function public.set_photo_shared(p_photo uuid, p_shared boolean) returns void
language plpgsql security definer set search_path = public as $$
declare v_project uuid;
begin
  select project_id into v_project from project_photos where id = p_photo;
  if v_project is null or not (is_staff() and can_edit_project(v_project)) then raise exception 'You can''t change this photo'; end if;
  update project_photos set client_visible = coalesce(p_shared, false) where id = p_photo;
end $$;
revoke execute on function public.set_photo_shared(uuid, boolean) from public, anon;
grant execute on function public.set_photo_shared(uuid, boolean) to authenticated;

-- Client portal: the photos the PM chose to show (newest first).
create or replace function public.portal_shared_photos(p_token uuid)
returns table (storage_path text, caption text, phase text, taken_at timestamptz)
language sql stable security definer set search_path = public as $$
  select ph.storage_path, ph.caption, ph.phase, ph.taken_at
    from project_photos ph
   where ph.project_id = portal_project(p_token) and ph.client_visible
   order by ph.taken_at desc limit 60
$$;
revoke execute on function public.portal_shared_photos(uuid) from public, anon, authenticated;

create table if not exists sub_documents (
  id               uuid primary key default gen_random_uuid(),
  subcontractor_id uuid not null references subcontractors(id) on delete cascade,
  company_id       uuid references companies(id),
  kind             text not null check (kind in ('insurance_gl', 'insurance_wc', 'license', 'city_license', 'w9', 'other')),
  storage_path     text not null,
  file_name        text,
  uploaded_at      timestamptz not null default now(),
  reviewed_at      timestamptz,
  reviewed_by      uuid references profiles(id)
);
create index if not exists sub_documents_sub on sub_documents (subcontractor_id, uploaded_at desc);
alter table sub_documents enable row level security;
drop policy if exists sub_documents_read on sub_documents;
create policy sub_documents_read on sub_documents for select using ((select is_office()));
grant select on sub_documents to authenticated;

create or replace function public.sub_portal_whoami(p_token uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select subcontractor_id from sub_portal_links where token = p_token and revoked_at is null and expires_at > now()
$$;
revoke execute on function public.sub_portal_whoami(uuid) from public, anon, authenticated;

create or replace function public.sub_portal_record_upload(p_token uuid, p_kind text, p_path text, p_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare l sub_portal_links; v_id uuid; v_sub text; v_who uuid;
begin
  l := sub_portal_link(p_token);
  if l.token is null then raise exception 'This link is not active.'; end if;
  if p_path not like l.subcontractor_id::text || '/%' then raise exception 'Wrong file location'; end if;
  if (select count(*) from sub_documents where subcontractor_id = l.subcontractor_id and uploaded_at > now() - interval '1 day') >= 20 then
    raise exception 'Too many files today. Please call the office.';
  end if;
  insert into sub_documents (subcontractor_id, company_id, kind, storage_path, file_name)
  values (l.subcontractor_id, l.company_id, coalesce(nullif(p_kind, ''), 'other'), p_path, left(p_name, 200)) returning id into v_id;
  insert into sub_portal_requests (token, subcontractor_id, kind, body) values (p_token, l.subcontractor_id, 'upload', p_kind);
  select company_name into v_sub from subcontractors where id = l.subcontractor_id;
  for v_who in select * from office_task_recipients() loop
    insert into tasks (company_id, title, notes, assignee_id, due_date, source, source_key)
    values (l.company_id,
            format('%s uploaded a %s: check it and update their dates (Subcontractors page)', v_sub,
                   case p_kind when 'insurance_gl' then 'general liability certificate' when 'insurance_wc' then 'workers'' comp certificate'
                               when 'license' then 'CSLB license' when 'city_license' then 'city business license' when 'w9' then 'W-9' else 'document' end),
            p_name, v_who, current_date + 1, 'sub_upload', format('subupload:%s:%s', v_id, v_who))
    on conflict (source_key) do nothing;
  end loop;
  return v_id;
end $$;
revoke execute on function public.sub_portal_record_upload(uuid, text, text, text) from public, anon, authenticated;

-- Office: mark an uploaded paper as checked.
create or replace function public.review_sub_document(p_doc uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_office() then raise exception 'Only the office can check sub papers'; end if;
  update sub_documents set reviewed_at = now(), reviewed_by = public.uid() where id = p_doc;
end $$;
revoke execute on function public.review_sub_document(uuid) from public, anon;
grant execute on function public.review_sub_document(uuid) to authenticated;

-- The portal page shows the Photos section only when there are some.
create or replace function public.portal_photo_count(p_project uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from project_photos where project_id = p_project and client_visible
$$;
revoke execute on function public.portal_photo_count(uuid) from public, anon, authenticated;

create or replace function public.get_client_portal(p_token uuid, p_preview boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v jsonb; l portal_links; v_prev timestamptz;
begin
  select * into l from portal_links where token = p_token;
  v_prev := l.last_opened_at;
  v := get_client_portal_base(p_token);
  if v ? 'error' then return v; end if;
  if p_preview and is_staff() and can_see_project(l.project_id) then
    update portal_links set last_opened_at = v_prev where token = p_token;   -- staff preview isn't the client opening it
  end if;
  return v || coalesce(company_terms_json(v->>'company_slug'), '{}') || jsonb_build_object(
    'label', l.label, 'read_only', l.read_only, 'preview', p_preview and is_staff(),
    'photo_count', portal_photo_count(l.project_id),
    'completion_sign_token', (select sr.token from sign_requests sr where sr.document_type = 'completion' and sr.document_id = l.project_id
                                and sr.signed_at is null and sr.expires_at > now() order by sr.created_at desc limit 1),
    'invoiced', (select coalesce(sum(m.amount), 0) from payment_milestones m where m.project_id = l.project_id
                  and (m.status in ('invoiced', 'paid') or (select coalesce(sum(cp.amount), 0) from client_payments cp where cp.milestone_id = m.id) >= m.amount))
              + (select coalesce(sum(round(cl.quantity * cl.unit_price)), 0) from change_orders co join change_order_lines cl on cl.change_order_id = co.id
                  where co.project_id = l.project_id and co.type = 'client_billed' and co.status = 'client_signed'),
    'pending_cos_total', (select coalesce(sum(round(cl.quantity * cl.unit_price)), 0) from change_orders co join change_order_lines cl on cl.change_order_id = co.id
                  where co.project_id = l.project_id and co.type = 'client_billed' and co.status = 'sent'));
end $$;
revoke execute on function public.get_client_portal(uuid, boolean) from public;
grant execute on function public.get_client_portal(uuid, boolean) to anon, authenticated;
