-- Each company's contract wording and warranty link (from their Jobber quotes), editable by admins,
-- shown to clients on the portal and the signing pages. Wrappers add them to the existing public functions.

alter table companies add column if not exists contract_terms text;
alter table companies add column if not exists design_terms text;
alter table companies add column if not exists warranty_url text;

update companies set contract_terms = $t$The schedule of progress payments must clearly outline each phase of work, detailing the type and amount of work or services to be provided in each phase, as well as the corresponding amount for each proposed progress payment. It is important to note that it is unlawful for a contractor to collect payment for work that has not yet been completed or for materials that have not yet been delivered.

A. Client to approve Landscape design, job chalking and all job materials.
B. FiveSTAR to help client coordinate any necessary permits and engineering costs direct to a licensed plumber and/or electrician
C. Client to pay all necessary trenching, gas and electrical work, client to pay cost direct.
D. Homeowner is responsible for all weed control, sprinkler adjustments, fertilizing and maintenance.$t$
 where slug = 'fivestar' and contract_terms is null;
update companies set design_terms = $t$*Additional design modifications, site visits and/or consultation with client or client's contractor available at $150.00 per hour (two hour minimum). Payable at time of service.
*Rebate fee if construction agreement signed.$t$
 where design_terms is null;

create or replace function public.set_company_terms(p_company uuid, p_contract text, p_design text, p_warranty_url text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from memberships m where m.profile_id = public.uid() and m.company_id = p_company and m.role = 'admin') then
    raise exception 'Only an admin can change contract wording';
  end if;
  if nullif(trim(p_warranty_url), '') is not null and p_warranty_url !~* '^https?://' then raise exception 'The warranty link should start with https://'; end if;
  update companies set contract_terms = nullif(trim(p_contract), ''), design_terms = nullif(trim(p_design), ''),
                       warranty_url = nullif(trim(p_warranty_url), '') where id = p_company;
end $$;
revoke execute on function public.set_company_terms(uuid, text, text, text) from public, anon;
grant execute on function public.set_company_terms(uuid, text, text, text) to authenticated;

create or replace function public.company_terms_json(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('contract_terms', contract_terms, 'design_terms', design_terms, 'warranty_url', warranty_url)
    from companies where slug = p_slug
$$;
revoke execute on function public.company_terms_json(text) from public, anon, authenticated;

do $$ begin
  if not exists (select 1 from pg_proc where proname = 'get_client_portal_base') then
    alter function public.get_client_portal(uuid) rename to get_client_portal_base;
  end if;
  if not exists (select 1 from pg_proc where proname = 'get_sign_request_base') then
    alter function public.get_sign_request(uuid) rename to get_sign_request_base;
  end if;
end $$;
revoke execute on function public.get_client_portal_base(uuid) from public, anon, authenticated;
revoke execute on function public.get_sign_request_base(uuid) from public, anon, authenticated;

create or replace function public.get_client_portal(p_token uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v jsonb := get_client_portal_base(p_token);
begin
  if v ? 'error' then return v; end if;
  return v || coalesce(company_terms_json(v->>'company_slug'), '{}');
end $$;
create or replace function public.get_sign_request(p_token uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v jsonb := get_sign_request_base(p_token);
begin
  if v ? 'error' then return v; end if;
  return v || jsonb_build_object('warranty_url', (company_terms_json(v->>'company_slug'))->>'warranty_url');
end $$;
revoke execute on function public.get_client_portal(uuid) from public;
revoke execute on function public.get_sign_request(uuid) from public;
grant execute on function public.get_client_portal(uuid) to anon, authenticated;
grant execute on function public.get_sign_request(uuid) to anon, authenticated;
