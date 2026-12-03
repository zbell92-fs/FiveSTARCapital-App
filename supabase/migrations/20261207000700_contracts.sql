-- California home improvement contract, generated from data (docs/contract-compliance.md).
-- 1. legal_texts: the fixed notice wording (Mechanics Lien Warning, CSLB notice, right to cancel, Notice of Cancellation,
--    payment notices, change order note, SB 517 subcontractor disclaimer, insurance). Versioned; never edited per quote.
--    Each version is "not verified" until an admin confirms it word for word against the official statute / CSLB text.
-- 2. Company contract info (legal name, address, cancellation email per AB 1327, classifications, insurance).
-- 3. Home improvement salesperson (HIS) registrations, per person per company.
-- 4. Quote contract fields (approximate start/completion dates, subcontractors used, incorporated documents), milestone
--    phase descriptions, change order payment/schedule effect.
-- 5. contract_document(quote) builds the whole contract; contract_readiness(quote) lists what is missing; mark_quote_sold
--    refuses while anything blocking is missing.
-- 6. The client can review and e-sign the install contract: create_sign_request('quote', id) -> /sign/<token>.

-- ---------------------------------------------------------------- 1. Legal texts
create table if not exists legal_texts (
  id          uuid primary key default gen_random_uuid(),
  key         text not null,
  lang        text not null default 'en' check (lang in ('en', 'es')),
  version     int  not null,
  title       text not null,
  body        text not null check (length(trim(body)) > 0),
  source      text,
  verified_at timestamptz,
  verified_by uuid references profiles(id) on update cascade,
  created_by  uuid references profiles(id) on update cascade,
  created_at  timestamptz not null default now(),
  unique (key, lang, version)
);
alter table legal_texts enable row level security;
drop policy if exists legal_texts_read on legal_texts;
create policy legal_texts_read on legal_texts for select using (is_staff());
grant select on legal_texts to authenticated;

-- Latest version of a text (Spanish falls back to English).
create or replace function public.legal_text(p_key text, p_lang text default 'en') returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('key', t.key, 'title', t.title, 'body', t.body, 'version', t.version, 'lang', t.lang,
                            'verified', t.verified_at is not null)
    from legal_texts t where t.key = p_key and t.lang in (coalesce(p_lang, 'en'), 'en')
   order by (t.lang = coalesce(p_lang, 'en')) desc, t.version desc limit 1
$$;
revoke execute on function public.legal_text(text, text) from public, anon;

-- Admins save a new version (or mark the current one verified when the body is unchanged).
create or replace function public.save_legal_text(p_key text, p_lang text, p_title text, p_body text, p_verified boolean, p_source text default null)
returns int language plpgsql security definer set search_path = public as $$
declare cur record; v int;
begin
  if not is_admin() then raise exception 'Only an admin can change contract wording'; end if;
  select * into cur from legal_texts where key = p_key and lang = p_lang order by version desc limit 1;
  if found and cur.body = p_body and cur.title = p_title then
    update legal_texts set verified_at = case when p_verified then coalesce(verified_at, now()) end,
                           verified_by = case when p_verified then coalesce(verified_by, public.uid()) end,
                           source = coalesce(p_source, source)
     where id = cur.id;
    return cur.version;
  end if;
  v := coalesce(cur.version, 0) + 1;
  insert into legal_texts (key, lang, version, title, body, source, verified_at, verified_by, created_by)
  values (p_key, p_lang, v, p_title, p_body, p_source, case when p_verified then now() end, case when p_verified then public.uid() end, public.uid());
  return v;
end $$;
revoke execute on function public.save_legal_text(text, text, text, text, boolean, text) from public, anon;
grant execute on function public.save_legal_text(text, text, text, text, boolean, text) to authenticated;

-- Starting wording: reconstructed from research, NOT verified (see docs/contract-compliance.md). {placeholders} are filled in.
insert into legal_texts (key, lang, version, title, body, source) values
('down_payment_notice', 'en', 1, 'Down Payment',
 'THE DOWN PAYMENT MAY NOT EXCEED $1,000 OR 10 PERCENT OF THE CONTRACT PRICE, WHICHEVER IS LESS.', 'B&P 7159; reconstructed, verify'),
('progress_payment_notice', 'en', 1, 'Schedule of Progress Payments',
 'The schedule of progress payments must specifically describe each phase of work, including the type and amount of work or services scheduled to be supplied in each phase, along with the amount of each proposed progress payment. IT IS AGAINST THE LAW FOR A CONTRACTOR TO COLLECT PAYMENT FOR WORK NOT YET COMPLETED, OR FOR MATERIALS NOT YET DELIVERED. HOWEVER, A CONTRACTOR MAY REQUIRE A DOWN PAYMENT.', 'B&P 7159; reconstructed, verify'),
('change_order_note', 'en', 1, 'Note About Extra Work and Change Orders',
 'Extra Work and Change Orders become part of the contract once the order is prepared in writing and signed by the parties prior to the commencement of work covered by the new change order. The order must describe the scope of the extra work or change, the cost to be added or subtracted from the contract, and the effect the order will have on the schedule of progress payments.', 'B&P 7159; reconstructed, verify'),
('subcontractor_disclaimer', 'en', 1, 'Use of Subcontractors',
 'One or more subcontractors will be used on this project. Upon request, {company} will provide you with a list of the subcontractors, including each subcontractor''s name, contact information, license number, and classification. {company}, as the prime contractor, remains responsible for completing the project according to this contract.', 'SB 517 (2025); wording NOT from the chaptered statute, verify'),
('insurance_cgl', 'en', 1, 'Commercial General Liability Insurance',
 '{company} carries commercial general liability insurance written by {insurer}. You may call {insurer} at {insurer_phone} to check the contractor''s insurance coverage.', 'B&P 7159 / 7071.19; reconstructed, verify'),
('insurance_wc', 'en', 1, 'Workers'' Compensation Insurance',
 '{company} carries workers'' compensation insurance for all employees.', 'B&P 7159; reconstructed, verify'),
('mechanics_lien_warning', 'en', 1, 'Mechanics Lien Warning',
 E'Anyone who helps improve your property, but who is not paid, may record what is called a mechanics lien on your property. A mechanics lien is a claim, like a mortgage or home equity loan, made against your property and recorded with the county recorder.\n\nEven if you pay your contractor in full, unpaid subcontractors, suppliers, and laborers who helped to improve your property may record mechanics liens and sue you in court to foreclose the lien. If a court finds the lien is valid, you could be forced to pay twice or have a court officer sell your home to pay the lien. Liens can also affect your credit.\n\nTo preserve their right to record a lien, each subcontractor and material supplier must provide you with a document called a "Preliminary Notice." This notice is not a lien. The purpose of the notice is to let you know that the person who sends you the notice has the right to record a lien on your property if he or she is not paid.\n\nBE CAREFUL. The Preliminary Notice can be sent up to 20 days after the subcontractor starts work or the supplier provides material. This can be a big problem if you pay your contractor before you have received the Preliminary Notices.\n\nYou will not get Preliminary Notices from your prime contractor or from laborers who work on your project. The law assumes that you already know they are improving your property.\n\nPROTECT YOURSELF FROM LIENS. You can protect yourself from liens by getting a list from your contractor of all the subcontractors and material suppliers that work on your project. Find out from your contractor when these subcontractors started work and when these suppliers delivered goods or materials. Then wait 20 days, paying attention to the Preliminary Notices you receive.\n\nPAY WITH JOINT CHECKS. One way to protect yourself is to pay with a joint check. When your contractor tells you it is time to pay for the work of a subcontractor or supplier who has provided you with a Preliminary Notice, write a joint check payable to both the contractor and the subcontractor or material supplier.\n\nFor other ways to prevent liens, visit CSLB''s Internet Web site at www.cslb.ca.gov or call CSLB at 800-321-CSLB (2752).\n\nREMEMBER, IF YOU DO NOTHING, YOU RISK HAVING A LIEN PLACED ON YOUR HOME. This can mean that you may have to pay twice, or face the forced sale of your home to pay what you owe.',
 'B&P 7159; first sentence matched, rest reconstructed, verify'),
('cslb_notice', 'en', 1, 'Information about the Contractors State License Board (CSLB)',
 E'CSLB is the state consumer protection agency that licenses and regulates construction contractors.\n\nContact CSLB for information about the licensed contractor you are considering, including information about disclosable complaints, disciplinary actions and civil judgments that are reported to CSLB.\n\nUse only licensed contractors. If you file a complaint against a licensed contractor within the legal deadline (usually four years), CSLB has authority to investigate the complaint. If you use an unlicensed contractor, CSLB may not be able to help you resolve your complaint. Your only remedy may be in civil court, and you may be liable for damages arising out of any injuries to the unlicensed contractor or the unlicensed contractor''s employees.\n\nFor more information:\nVisit CSLB''s Internet Web site at www.cslb.ca.gov\nCall CSLB at 800-321-CSLB (2752)\nWrite CSLB at P.O. Box 26000, Sacramento, CA 95826.',
 'B&P 7159; reconstructed, verify'),
('right_to_cancel', 'en', 1, '{days_word}-Day Right to Cancel',
 E'You, the buyer, have the right to cancel this contract within {days_word_lower} business days. You may cancel by e-mailing, mailing, faxing, or delivering a written notice to the contractor at the contractor''s place of business by midnight of the {nth} business day after you received a signed and dated copy of the contract that includes this notice. Include your name, your address, and the date you received the signed copy of the contract and this notice.\n\nIf you cancel, the contractor must return to you anything you paid within 10 days of receiving the notice of cancellation. For your part, you must make available to the contractor at your residence, in substantially as good condition as you received them, goods delivered to you under this contract or sale. Or, you may, if you wish, comply with the contractor''s instructions on how to return the goods at the contractor''s expense and risk. If you do make the goods available to the contractor and the contractor does not pick them up within 20 days of the date of your notice of cancellation, you may keep them without any further obligation. If you fail to make the goods available to the contractor, or if you agree to return the goods to the contractor and fail to do so, then you remain liable for performance of all obligations under the contract.',
 'B&P 7159, Civil Code 1689.6, AB 1327 email; reconstructed, verify'),
('notice_of_cancellation', 'en', 1, 'Notice of Cancellation',
 E'{transaction_date}\n\nYou may cancel this transaction, without any penalty or obligation, within {days_word_lower} business days from the above date.\n\nIf you cancel, any property traded in, any payments made by you under the contract or sale, and any negotiable instrument executed by you will be returned within 10 days following receipt by the seller of your cancellation notice, and any security interest arising out of the transaction will be canceled.\n\nIf you cancel, you must make available to the seller at your residence, in substantially as good condition as when received, any goods delivered to you under this contract or sale, or you may, if you wish, comply with the instructions of the seller regarding the return shipment of the goods at the seller''s expense and risk.\n\nIf you do make the goods available to the seller and the seller does not pick them up within 20 days of the date of your notice of cancellation, you may retain or dispose of the goods without any further obligation. If you fail to make the goods available to the seller, or if you agree to return the goods to the seller and fail to do so, then you remain liable for performance of all obligations under the contract.\n\nTo cancel this transaction, mail or deliver a signed and dated copy of this cancellation notice, or any other written notice, or send an email to {company_legal}, at {company_address}, {cancel_email}, not later than midnight of {cancel_by}.\n\nI hereby cancel this transaction.\n\n(Date) ____________________    (Buyer''s signature) ____________________',
 'Civil Code 1689.7(c), AB 1327 email; reconstructed, verify')
on conflict (key, lang, version) do nothing;

-- ---------------------------------------------------------------- 2. Company contract info
alter table companies add column if not exists legal_name text;
alter table companies add column if not exists cancel_email text;
alter table companies add column if not exists license_classes text;       -- e.g. "C-27 Landscaping"
alter table companies add column if not exists cgl_insurer text;
alter table companies add column if not exists cgl_phone text;
alter table companies add column if not exists has_employees boolean not null default false;

create or replace function public.set_company_contract_info(p_company uuid, p jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from memberships m where m.profile_id = public.uid() and m.company_id = p_company and m.role = 'admin') then
    raise exception 'Only an admin can change company settings';
  end if;
  if coalesce(p->>'cancel_email', '') <> '' and p->>'cancel_email' !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Cancellation email doesn''t look right'; end if;
  update companies set
    legal_name = coalesce(nullif(trim(p->>'legal_name'), ''), legal_name),
    address = coalesce(nullif(trim(p->>'address'), ''), address),
    cancel_email = coalesce(nullif(lower(trim(p->>'cancel_email')), ''), cancel_email),
    license_classes = coalesce(nullif(trim(p->>'license_classes'), ''), license_classes),
    cgl_insurer = coalesce(nullif(trim(p->>'cgl_insurer'), ''), cgl_insurer),
    cgl_phone = coalesce(nullif(trim(p->>'cgl_phone'), ''), cgl_phone),
    has_employees = coalesce((p->>'has_employees')::boolean, has_employees)
  where id = p_company;
end $$;
revoke execute on function public.set_company_contract_info(uuid, jsonb) from public, anon;
grant execute on function public.set_company_contract_info(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------- 3. HIS registrations
create table if not exists his_registrations (
  profile_id uuid not null references profiles(id) on update cascade on delete cascade,
  company_id uuid not null references companies(id) on delete cascade,
  number     text,                  -- CSLB home improvement salesperson registration number
  expires_on date,
  exempt     boolean not null default false,  -- officer / RMO / qualifier listed on the license
  primary key (profile_id, company_id),
  check (exempt or number is not null)
);
alter table his_registrations enable row level security;
drop policy if exists his_read on his_registrations;
create policy his_read on his_registrations for select using (is_staff());
grant select on his_registrations to authenticated;

create or replace function public.set_his_registration(p_profile uuid, p_company uuid, p_number text, p_expires date, p_exempt boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Only an admin can change HIS registrations'; end if;
  if not coalesce(p_exempt, false) and nullif(trim(p_number), '') is null then
    delete from his_registrations where profile_id = p_profile and company_id = p_company; return;
  end if;
  insert into his_registrations (profile_id, company_id, number, expires_on, exempt)
  values (p_profile, p_company, nullif(trim(p_number), ''), p_expires, coalesce(p_exempt, false))
  on conflict (profile_id, company_id) do update set number = excluded.number, expires_on = excluded.expires_on, exempt = excluded.exempt;
end $$;
revoke execute on function public.set_his_registration(uuid, uuid, text, date, boolean) from public, anon;
grant execute on function public.set_his_registration(uuid, uuid, text, date, boolean) to authenticated;

-- ---------------------------------------------------------------- 4. Contract fields
alter table quotes add column if not exists approx_start date;
alter table quotes add column if not exists approx_completion date;
alter table quotes add column if not exists uses_subcontractors boolean not null default true;
alter table quotes add column if not exists incorporated_docs text;   -- design plan, HOA approval, ... (one per line)
alter table quotes add column if not exists contract_snapshot jsonb;  -- the exact contract (wording versions included) at signing
alter table payment_milestones add column if not exists description text;  -- the phase of work this payment covers
alter table change_orders add column if not exists payment_effect text;   -- effect on the schedule of progress payments
alter table change_orders add column if not exists schedule_effect text;  -- effect on the completion date

-- Business days after a date (Mon-Fri; state holidays are not counted out, so this is conservative only on weekends).
create or replace function public.add_business_days(p_from date, p_days int) returns date
language plpgsql immutable as $$
declare d date := p_from; n int := 0;
begin
  while n < p_days loop
    d := d + 1;
    if extract(isodow from d) < 6 then n := n + 1; end if;
  end loop;
  return d;
end $$;

-- ---------------------------------------------------------------- 5. The contract
create or replace function public.fill_legal(p_text text, p_vars jsonb) returns text
language plpgsql immutable as $$
declare k text; v text; r text := p_text;
begin
  for k, v in select * from jsonb_each_text(p_vars) loop r := replace(r, '{' || k || '}', coalesce(v, '')); end loop;
  return r;
end $$;

create or replace function public.contract_document(p_quote uuid, p_lang text default 'en') returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare q record; p record; c record; cm record; pp record; sp record; his record;
  v_total bigint; v_signed date; v_days int; v_cancel_by date; vars jsonb; notices jsonb := '[]'; k text;
begin
  select * into q from quotes where id = p_quote;
  if not found then return null; end if;
  select * into p from projects where id = q.project_id;
  select * into c from clients where id = p.client_id;
  select * into cm from companies where id = p.company_id;
  select * into pp from properties where id = p.property_id;
  select * into sp from profiles where id = p.salesperson_id;
  select * into his from his_registrations where profile_id = p.salesperson_id and company_id = p.company_id;

  select coalesce(sum(round(quantity * unit_price)), 0)::bigint into v_total
    from quote_lines where quote_id = p_quote and (not is_option or option_selected);
  v_signed := coalesce(q.client_signed_at, now())::date;
  v_days := case when q.client_is_65_plus then 5 else 3 end;
  v_cancel_by := add_business_days(v_signed, v_days);
  vars := jsonb_build_object(
    'company', cm.display_name, 'company_legal', coalesce(cm.legal_name, cm.display_name), 'company_address', coalesce(cm.address, ''),
    'cancel_email', coalesce(cm.cancel_email, cm.email, ''), 'insurer', coalesce(cm.cgl_insurer, '[insurer]'), 'insurer_phone', coalesce(cm.cgl_phone, '[phone]'),
    'days_word', case when v_days = 5 then 'Five' else 'Three' end, 'days_word_lower', case when v_days = 5 then 'five' else 'three' end,
    'nth', case when v_days = 5 then 'fifth' else 'third' end,
    'transaction_date', to_char(v_signed, 'FMMonth FMDD, YYYY'), 'cancel_by', to_char(v_cancel_by, 'FMMonth FMDD, YYYY'));

  foreach k in array array['down_payment_notice', 'progress_payment_notice', 'change_order_note', 'subcontractor_disclaimer',
                           'insurance_cgl', 'insurance_wc', 'mechanics_lien_warning', 'cslb_notice', 'right_to_cancel', 'notice_of_cancellation'] loop
    if k = 'subcontractor_disclaimer' and not q.uses_subcontractors then continue; end if;
    if k = 'insurance_wc' and not cm.has_employees then
      notices := notices || jsonb_build_object('key', k, 'title', 'Workers'' Compensation Insurance', 'verified', false,
                   'body', format('%s has no employees and is exempt from workers'' compensation requirements.', cm.display_name));
      continue;
    end if;
    notices := notices || (select jsonb_build_object('key', t->>'key', 'title', fill_legal(t->>'title', vars), 'body', fill_legal(t->>'body', vars),
                                   'version', t->'version', 'verified', t->'verified')
                             from legal_text(k, p_lang) t);
  end loop;

  return jsonb_build_object(
    'quote_id', q.id, 'kind', q.kind, 'status', q.status, 'version', q.version,
    'company', jsonb_build_object('name', cm.display_name, 'legal_name', coalesce(cm.legal_name, cm.display_name), 'address', cm.address,
       'phone', cm.phone, 'email', cm.email, 'cancel_email', coalesce(cm.cancel_email, cm.email), 'license', cm.cslb_license,
       'classes', cm.license_classes, 'slug', cm.slug),
    'buyer', jsonb_build_object('name', c.name, 'phone', c.phone, 'email', c.email),
    'site', concat_ws(', ', pp.street, pp.city, nullif(concat_ws(' ', pp.state, pp.postal_code), '')),
    'salesperson', jsonb_build_object('name', sp.full_name, 'his', case when his.exempt then 'Company officer' else his.number end),
    'signed_on', q.client_signed_at, 'cancel_days', v_days, 'cancel_by', case when q.client_signed_at is not null then v_cancel_by end,
    'approx_start', q.approx_start, 'approx_completion', q.approx_completion,
    'contract_price', v_total,
    'down_payment', (select amount from payment_milestones where project_id = p.id and is_deposit order by sort limit 1),
    'payments', coalesce((select jsonb_agg(jsonb_build_object('name', m.name, 'amount', m.amount, 'deposit', m.is_deposit,
                   'description', coalesce(m.description,
                      (select string_agg(l.description, '; ' order by l.sort) from quote_lines l
                        where l.quote_id = p_quote and l.milestone_id = m.id and (not l.is_option or l.option_selected))))
                   order by m.sort) from payment_milestones m where m.project_id = p.id), '[]'),
    'sections', coalesce((select jsonb_agg(sec order by sec->>'sort') from (
        select jsonb_build_object('name', coalesce(s.name, 'Project'), 'sort', lpad(coalesce(s.sort, 0)::text, 6, '0'),
          'total', sum(round(l.quantity * l.unit_price)),
          'lines', jsonb_agg(jsonb_build_object('description', l.description, 'quantity', l.quantity, 'unit', l.unit,
                     'total', round(l.quantity * l.unit_price), 'option', l.is_option) order by l.sort)) as sec
          from quote_lines l left join quote_sections s on s.id = l.section_id
         where l.quote_id = p_quote and (not l.is_option or l.option_selected)
         group by s.id, s.name, s.sort) x), '[]'),
    'exclusions', coalesce((select jsonb_agg(e.text) from quote_exclusions e where e.quote_id = p_quote), '[]'),
    'incorporated_docs', coalesce(q.incorporated_docs, ''),
    'uses_subcontractors', q.uses_subcontractors,
    'terms', cm.contract_terms, 'warranty_url', cm.warranty_url,
    'notices', notices,
    'all_verified', not exists (select 1 from jsonb_array_elements(notices) n where not coalesce((n->>'verified')::boolean, false))
  );
end $$;
revoke execute on function public.contract_document(uuid, text) from public, anon;

-- Staff wrapper (the app's contract preview).
create or replace function public.quote_contract(p_quote uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not exists (select 1 from quotes q where q.id = p_quote and is_staff() and can_see_project(q.project_id)) then
    raise exception 'Not allowed';
  end if;
  return coalesce((select contract_snapshot from quotes where id = p_quote), contract_document(p_quote));
end $$;
revoke execute on function public.quote_contract(uuid) from public, anon;
grant execute on function public.quote_contract(uuid) to authenticated;

-- What stands between this quote and a lawful signed contract.
create or replace function public.contract_readiness(p_quote uuid) returns table (key text, label text, ok boolean, blocking boolean)
language plpgsql stable security definer set search_path = public as $$
declare q record; p record; cm record; his record; v_total bigint;
begin
  select * into q from quotes where id = p_quote;
  if not found or not (is_staff() and can_see_project(q.project_id)) then return; end if;
  select * into p from projects where id = q.project_id;
  select * into cm from companies where id = p.company_id;
  select * into his from his_registrations where profile_id = p.salesperson_id and company_id = p.company_id;
  select coalesce(sum(round(quantity * unit_price)), 0)::bigint into v_total from quote_lines where quote_id = p_quote and (not is_option or option_selected);
  return query values
    ('dates', 'Approximate start and completion dates are set', q.approx_start is not null and q.approx_completion is not null and q.approx_completion >= q.approx_start, true),
    ('his', 'Salesperson has a home improvement salesperson (HIS) registration for ' || cm.display_name,
       p.salesperson_id is not null and his.profile_id is not null and (his.exempt or his.expires_on is null or his.expires_on >= current_date), true),
    ('company', 'Company address, cancellation email and license number are filled in (Team page)',
       cm.address is not null and coalesce(cm.cancel_email, cm.email) is not null and cm.cslb_license is not null, true),
    ('insurance', 'Liability insurance company and phone are filled in (Team page)', cm.cgl_insurer is not null and cm.cgl_phone is not null, true),
    ('deposit', 'Down payment is within the CSLB limit (10%, max $1,000)',
       not exists (select 1 from payment_milestones m where m.project_id = p.id and m.is_deposit and m.amount > least(round(v_total * 0.10), 100000)), true),
    ('schedule', 'Payment schedule adds up to the contract price', (select coalesce(sum(amount), 0) from payment_milestones where project_id = p.id) = v_total, true),
    ('phases', 'Every progress payment describes its phase of work',
       not exists (select 1 from payment_milestones m where m.project_id = p.id and not m.is_deposit and nullif(trim(m.description), '') is null
                     and not exists (select 1 from quote_lines l where l.quote_id = p_quote and l.milestone_id = m.id)), false),
    ('wording', 'Contract notices have been checked word for word against the statute (Team page)',
       not exists (select 1 from (select distinct on (lt.key) lt.key, lt.verified_at from legal_texts lt where lt.lang = 'en' order by lt.key, lt.version desc) t where t.verified_at is null), false);
end $$;
revoke execute on function public.contract_readiness(uuid) from public, anon;
grant execute on function public.contract_readiness(uuid) to authenticated;

-- mark_quote_sold refuses while a blocking item is missing (install quotes only; checked before the existing sale logic).
create or replace function public.guard_quote_sold() returns trigger
language plpgsql security definer set search_path = public as $$
declare v text;
begin
  if new.status = 'countersigned' and old.status is distinct from 'countersigned' and new.kind = 'install'
     and current_setting('app.importing', true) is distinct from 'on' then
    select string_agg(r.label, '; ') into v from contract_readiness(new.id) r where r.blocking and not r.ok;
    if v is not null then raise exception 'Before this can be sold: %', v; end if;
    if new.contract_snapshot is null then
      new.contract_snapshot := jsonb_set(contract_document(new.id), '{signed_on}', to_jsonb(coalesce(new.client_signed_at, now())));
    end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_quote_sold on quotes;
create trigger guard_quote_sold before update of status on quotes for each row execute function public.guard_quote_sold();

-- ---------------------------------------------------------------- 6. Client e-sign for the install contract
alter table sign_requests drop constraint if exists sign_requests_document_type_check;
alter table sign_requests add constraint sign_requests_document_type_check check (document_type in ('sub_contract', 'change_order', 'completion', 'quote'));

create or replace function public.create_sign_request(p_type text, p_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_project uuid; v_role text; v_token uuid; v_missing text;
begin
  if p_type = 'sub_contract' then
    select project_id into v_project from sub_contracts where id = p_id and status <> 'signed';
    v_role := 'subcontractor';
  elsif p_type = 'change_order' then
    select project_id into v_project from change_orders
     where id = p_id and type = 'client_billed' and status in ('approved', 'sent');
    v_role := 'client';
  elsif p_type = 'completion' then
    select id into v_project from projects where id = p_id and completed_at is null and status not in ('quoting', 'cancelled');
    v_role := 'client';
  elsif p_type = 'quote' then
    select project_id into v_project from quotes where id = p_id and kind = 'install' and status in ('draft', 'sent');
    v_role := 'client';
    if v_project is not null then
      select string_agg(r.label, '; ') into v_missing from contract_readiness(p_id) r where r.blocking and not r.ok;
      if v_missing is not null then raise exception 'Before the client can sign: %', v_missing; end if;
    end if;
  else
    raise exception 'Unknown document type %', p_type;
  end if;
  if v_project is null then raise exception 'This can''t be sent for signature (already signed or completed, still a draft, or internal)'; end if;
  if not (is_staff() and can_edit_project(v_project)) then raise exception 'You can''t send this for signature'; end if;

  select token into v_token from sign_requests
   where document_type = p_type and document_id = p_id and signed_at is null and expires_at > now()
   order by created_at desc limit 1;
  if v_token is null then
    insert into sign_requests (document_type, document_id, project_id, signer_role, created_by)
    values (p_type, p_id, v_project, v_role, public.uid()) returning token into v_token;
  end if;
  if p_type = 'change_order' then update change_orders set status = 'sent' where id = p_id and status = 'approved'; end if;
  if p_type = 'sub_contract' then update sub_contracts set status = 'sent', sent_at = coalesce(sent_at, now()) where id = p_id and status = 'draft'; end if;
  if p_type = 'quote' then update quotes set status = 'sent', sent_at = coalesce(sent_at, now()) where id = p_id and status = 'draft'; end if;
  return v_token;
end $$;
revoke execute on function public.create_sign_request(text, uuid) from public, anon;
grant execute on function public.create_sign_request(text, uuid) to authenticated;

-- Signing page data: install contracts come entirely from contract_document; change orders get the CO note,
-- SB 517 disclaimer and payment/schedule effect; everything else is unchanged.
create or replace function public.get_sign_request(p_token uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare sr record; v jsonb; co record; vars jsonb;
begin
  select s.*, p.company_id into sr from sign_requests s join projects p on p.id = s.project_id where s.token = p_token;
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

-- sign_document: a signed install contract becomes client_signed (the salesperson countersigns with "mark sold").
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

  begin
    v_ip := split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1)::inet;
  exception when others then v_ip := null;
  end;

  update sign_requests set signed_at = now(), signer_name = trim(p_name) where token = p_token;
  insert into signatures (document_type, document_id, signer_name, signer_role, signed_at, ip_address, user_agent)
  values (case when r.document_type = 'completion' then 'completion_signoff' else r.document_type end, r.document_id, trim(p_name), r.signer_role, now(), v_ip, left(p_user_agent, 400));

  if r.document_type = 'sub_contract' then
    update sub_contracts set status = 'signed', signed_at = now() where id = r.document_id;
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
