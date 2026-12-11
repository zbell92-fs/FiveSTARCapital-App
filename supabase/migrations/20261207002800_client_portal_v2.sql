-- Client portal, round 2 (portal plan Phase A, reports/CRM interfaces and portal design.md):
-- - Per-person labelled links ("Jane", "Bob (read only)"): each its own token, revocable on its own. A read-only link
--   can look but can't send requests (spouse, property manager, lender).
-- - "Your turn" and the money strip need: open completion sign-off token, invoiced-so-far, pending CO total.
-- - Staff "Preview as client": get_client_portal(token, true) from a signed-in staff member who can see the project
--   doesn't count as the client opening it.
-- Spanish is in the app (portal page toggle); contract wording stays English.

alter table portal_links add column if not exists label text;
alter table portal_links add column if not exists read_only boolean not null default false;

-- Staff: a new labelled link for one person (the plain create_portal_link still returns the shared default link).
create or replace function public.create_named_portal_link(p_project uuid, p_label text, p_read_only boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_token uuid;
begin
  if not (is_staff() and can_edit_project(p_project)) then raise exception 'You can''t share this project''s portal'; end if;
  if length(trim(coalesce(p_label, ''))) = 0 then raise exception 'Who is this link for?'; end if;
  insert into portal_links (project_id, created_by, label, read_only)
  values (p_project, public.uid(), left(trim(p_label), 60), coalesce(p_read_only, false)) returning token into v_token;
  return v_token;
end $$;

create or replace function public.revoke_portal_link(p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
declare v_project uuid;
begin
  select project_id into v_project from portal_links where token = p_token;
  if v_project is null or not (is_staff() and can_edit_project(v_project)) then raise exception 'You can''t change this project''s portal'; end if;
  update portal_links set revoked_at = now() where token = p_token and revoked_at is null;
end $$;
revoke execute on function public.create_named_portal_link(uuid, text, boolean) from public, anon;
revoke execute on function public.revoke_portal_link(uuid) from public, anon;
grant execute on function public.create_named_portal_link(uuid, text, boolean) to authenticated;
grant execute on function public.revoke_portal_link(uuid) to authenticated;

-- Read-only links can't send anything.
create or replace function public.portal_request_read_only_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from portal_links where token = new.token and read_only) then
    raise exception 'This link is for viewing only. Please call the office or use your own link.';
  end if;
  return new;
end $$;
revoke execute on function public.portal_request_read_only_guard() from public, anon, authenticated;
drop trigger if exists portal_requests_read_only on portal_requests;
create trigger portal_requests_read_only before insert on portal_requests for each row execute function public.portal_request_read_only_guard();

-- The portal payload (same as before) plus link info, completion sign-off, invoiced-so-far and pending CO total.
drop function if exists public.get_client_portal(uuid);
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
