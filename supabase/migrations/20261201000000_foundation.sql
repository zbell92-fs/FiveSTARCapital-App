-- FiveStarCapital App: foundation schema (Supabase / Postgres 15+)
-- Money is stored in whole cents (bigint). Every business record belongs to one company.

create extension if not exists pgcrypto;

-- =========================================================== Companies & people

create table companies (
  id            uuid primary key default gen_random_uuid(),
  slug          text unique not null,            -- 'fivestar', 'capital'
  display_name  text not null,
  cslb_license  text not null,
  phone         text,
  email         text,
  address       text,
  brand_color   text,
  accent_color  text,
  logo_url      text,
  google_review_url text,
  created_at    timestamptz not null default now()
);

create type app_role as enum (
  'admin',            -- Tim (GM), Shamarie (Office Manager)
  'owner_overview',   -- Mark: read-only dashboard across both companies
  'office_support',   -- Bailey: office + sees costs
  'receptionist',     -- Andalina
  'salesperson',
  'pm',
  'designer',
  'subcontractor',
  'client'
);

-- One row per login (id = Supabase auth user id).
create table profiles (
  id            uuid primary key,                -- references auth.users(id) in Supabase
  full_name     text not null,
  email         text unique,
  phone         text,
  initials      text,
  is_contractor boolean not null default true,   -- 1099: no hour tracking
  active        boolean not null default true,
  created_at    timestamptz not null default now()
);

-- What a person can do, per company. Salespeople get only their own company;
-- shared staff get a row for each company. A person can hold several roles.
create table memberships (
  profile_id uuid not null references profiles(id) on delete cascade,
  company_id uuid not null references companies(id) on delete cascade,
  role       app_role not null,
  primary key (profile_id, company_id, role)
);

-- Commission settings per person (editable by admins; no code change needed).
create table commission_settings (
  profile_id         uuid primary key references profiles(id) on delete cascade,
  sales_rate         numeric(6,4) not null default 0.08,
  sales_dock_pct     numeric(6,4) not null default 0,       -- set by Tim/Shamarie
  co_tiers           jsonb not null default
    '[{"maxCostPct":0.52,"inclusive":false,"rate":0.10,"bonusRate":0.05},
      {"maxCostPct":0.61,"inclusive":true,"rate":0.10,"bonusRate":0}]',
  pm_split           jsonb not null default '{"start":0.0175,"final":0.0175,"closing":0.01}',
  updated_at         timestamptz not null default now()
);

-- =========================================================== Clients & subs (shared by both companies)

create table clients (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  email       text,
  phone       text,
  alt_phone   text,
  notes       text,
  portal_profile_id uuid references profiles(id),
  jobber_id   text unique,                       -- for the import
  created_at  timestamptz not null default now()
);

create table properties (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references clients(id) on delete cascade,
  street      text not null,
  city        text,
  state       text default 'CA',
  postal_code text,
  hoa_name    text,
  jobber_id   text unique
);

create table subcontractors (
  id               uuid primary key default gen_random_uuid(),
  company_name     text not null,
  contact_name     text,
  email            text,
  phone            text,
  cslb_license     text,
  trades           text[] not null default '{}',
  license_expires  date,
  insurance_gl_expires date,
  insurance_wc_expires date,
  w9_on_file       boolean not null default false,
  portal_profile_id uuid references profiles(id),
  active           boolean not null default true,
  created_at       timestamptz not null default now()
);

-- A sub can't be assigned while any compliance document is expired.
create view subcontractor_compliance as
select s.id, s.company_name,
       (coalesce(s.license_expires, 'infinity') >= current_date
        and coalesce(s.insurance_gl_expires, 'infinity') >= current_date
        and coalesce(s.insurance_wc_expires, 'infinity') >= current_date) as compliant,
       least(s.license_expires, s.insurance_gl_expires, s.insurance_wc_expires) as next_expiry
from subcontractors s;

-- =========================================================== Price book

create table price_book_items (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  description   text,
  unit          text not null,                   -- sqft, lnft, unit, hour, yard
  unit_cost     bigint not null,                 -- what the sub is paid (cents)
  unit_price    bigint not null,                 -- what the client pays (cents)
  trade         text,
  production_per_day numeric,                    -- for auto-timelines (units per crew-day)
  active        boolean not null default true,
  jobber_id     text unique
);

-- =========================================================== Leads

create type lead_status as enum ('new','consult_booked','quoted','won','lost');

create table leads (
  id            uuid primary key default gen_random_uuid(),
  company_id    uuid not null references companies(id),
  client_id     uuid references clients(id),
  property_id   uuid references properties(id),
  source        text not null,                   -- Google, Facebook, magazine, referral, ...
  channel       text,                            -- phone line, website form, email inbox
  services_wanted text,
  budget        bigint,
  status        lead_status not null default 'new',
  salesperson_id uuid references profiles(id),
  consult_at    timestamptz,
  created_at    timestamptz not null default now()
);

-- =========================================================== Projects (the umbrella)

create type project_status as enum
  ('quoting','sold','job_walk','scheduled','in_progress','punch_list','complete','warranty','cancelled');

create table projects (
  id             uuid primary key default gen_random_uuid(),
  company_id     uuid not null references companies(id),
  number         serial,
  client_id      uuid not null references clients(id),
  property_id    uuid references properties(id),
  lead_id        uuid references leads(id),
  name           text not null,                  -- "Backyard", "Front Yard"
  status         project_status not null default 'quoting',
  salesperson_id uuid references profiles(id),
  pm_id          uuid references profiles(id),
  sold_at        timestamptz,
  job_walk_at    timestamptz,
  start_date     date,
  completed_at   timestamptz,
  jobber_id      text unique,
  created_at     timestamptz not null default now()
);

create type quote_status as enum ('draft','sent','client_signed','countersigned','declined','superseded');

create table quotes (
  id               uuid primary key default gen_random_uuid(),
  project_id       uuid not null references projects(id) on delete cascade,
  version          int not null default 1,
  status           quote_status not null default 'draft',
  kind             text not null default 'install' check (kind in ('install','design')),
  deposit_amount   bigint,
  sent_at          timestamptz,
  client_signed_at timestamptz,
  countersigned_at timestamptz,
  countersigned_by uuid references profiles(id),
  created_at       timestamptz not null default now()
);

create table quote_sections (
  id        uuid primary key default gen_random_uuid(),
  quote_id  uuid not null references quotes(id) on delete cascade,
  name      text not null,                       -- Front Yard, Hardscape, Lighting
  sort      int not null default 0
);

create table quote_lines (
  id               uuid primary key default gen_random_uuid(),
  quote_id         uuid not null references quotes(id) on delete cascade,
  section_id       uuid references quote_sections(id) on delete set null,
  price_book_item_id uuid references price_book_items(id),
  description      text not null,
  quantity         numeric not null,
  unit             text not null,
  unit_cost        bigint not null,
  unit_price       bigint not null,
  trade            text,
  is_option        boolean not null default false,
  option_selected  boolean not null default false,
  subcontractor_id uuid references subcontractors(id),   -- who does this work
  sort             int not null default 0
);

create table quote_exclusions (
  quote_id uuid not null references quotes(id) on delete cascade,
  text     text not null
);

-- Client payment schedule (deposit + milestones).
create type milestone_status as enum ('upcoming','ready','invoiced','paid');

create table payment_milestones (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references projects(id) on delete cascade,
  name         text not null,                    -- Deposit, Demo, Concrete Pour, Completion
  amount       bigint not null,
  sort         int not null,
  is_deposit   boolean not null default false,
  status       milestone_status not null default 'upcoming',
  completed_at timestamptz,
  completed_by uuid references profiles(id)
);

create table milestone_lines (                   -- which work is paid at which milestone
  milestone_id uuid not null references payment_milestones(id) on delete cascade,
  quote_line_id uuid not null references quote_lines(id) on delete cascade,
  primary key (milestone_id, quote_line_id)
);

-- =========================================================== Subcontracts

create type signature_status as enum ('draft','sent','signed','void');

create table sub_contracts (
  id               uuid primary key default gen_random_uuid(),
  project_id       uuid not null references projects(id) on delete cascade,
  subcontractor_id uuid not null references subcontractors(id),
  status           signature_status not null default 'draft',
  sent_at          timestamptz,
  signed_at        timestamptz,
  created_at       timestamptz not null default now(),
  unique (project_id, subcontractor_id)
);

create table sub_contract_lines (
  id              uuid primary key default gen_random_uuid(),
  sub_contract_id uuid not null references sub_contracts(id) on delete cascade,
  quote_line_id   uuid references quote_lines(id),
  description     text not null,
  quantity        numeric not null,
  unit            text not null,
  unit_cost       bigint not null
);

create table sub_milestones (
  id              uuid primary key default gen_random_uuid(),
  sub_contract_id uuid not null references sub_contracts(id) on delete cascade,
  client_milestone_id uuid references payment_milestones(id),
  name            text not null,
  amount          bigint not null,
  overridden      boolean not null default false
);

-- =========================================================== Change orders

create type co_type as enum ('client_billed','internal');
create type co_origin as enum ('client','sub','pm');
create type co_status as enum ('draft','approved','sent','client_signed','void');

create table change_orders (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references projects(id) on delete cascade,
  number        int not null,
  title         text not null,
  reason        text,
  type          co_type not null default 'client_billed',
  origin        co_origin not null,
  status        co_status not null default 'draft',
  sold_by       uuid references profiles(id),      -- earns the commission (usually the PM)
  approved_by   uuid references profiles(id),      -- the PM
  approved_at   timestamptz,
  client_signed_at timestamptz,
  owner_flagged boolean not null default false,    -- over 61% cost or absorbed
  owner_reviewed_at timestamptz,
  credit_applies_to uuid references payment_milestones(id), -- for deduct credits
  created_at    timestamptz not null default now(),
  unique (project_id, number)
);

create table change_order_lines (
  id               uuid primary key default gen_random_uuid(),
  change_order_id  uuid not null references change_orders(id) on delete cascade,
  price_book_item_id uuid references price_book_items(id),
  description      text not null,
  quantity         numeric not null,             -- negative = deduct
  unit             text not null,
  unit_cost        bigint not null,
  unit_price       bigint not null,              -- 0 for internal change orders
  subcontractor_id uuid references subcontractors(id)
);

-- A sub's signature on their part of a change order (no signature = no payment).
create table change_order_sub_signoffs (
  change_order_id  uuid not null references change_orders(id) on delete cascade,
  subcontractor_id uuid not null references subcontractors(id),
  status           signature_status not null default 'sent',
  signed_at        timestamptz,
  primary key (change_order_id, subcontractor_id)
);

-- =========================================================== Money in and out

create table client_payments (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references projects(id),
  milestone_id uuid references payment_milestones(id),
  change_order_id uuid references change_orders(id),
  amount       bigint not null,
  method       text not null check (method in ('check','ach','card','financing_wells_fargo','financing_regions','other')),
  received_at  timestamptz not null default now(),
  stripe_payment_id text,
  notes        text
);

create type payout_kind as enum ('sub_payment','sales_commission','pm_commission','co_commission','co_bonus','design_payout','planting_plan','clawback');
create type payout_status as enum ('pending_trigger','awaiting_pm','awaiting_office','approved','paid','void');

-- Every dollar going out: sub payments and contractor commissions.
-- Flow: PM okays -> Shamarie final approval -> paid (check signed by Tim, or ACH).
create table payouts (
  id              uuid primary key default gen_random_uuid(),
  company_id      uuid not null references companies(id),
  project_id      uuid references projects(id),
  kind            payout_kind not null,
  payee_profile_id uuid references profiles(id),
  payee_sub_id    uuid references subcontractors(id),
  sub_milestone_id uuid references sub_milestones(id),
  change_order_id uuid references change_orders(id),
  trigger         text,                          -- e.g. first_non_deposit_payment
  amount          bigint not null,               -- negative for clawbacks
  status          payout_status not null default 'pending_trigger',
  pm_okayed_by    uuid references profiles(id),
  pm_okayed_at    timestamptz,
  approved_by     uuid references profiles(id),
  approved_at     timestamptz,
  paid_at         timestamptz,
  paid_method     text check (paid_method in ('check','ach')),
  check_number    text,
  note            text,                          -- required for clawbacks
  created_at      timestamptz not null default now(),
  check (num_nonnulls(payee_profile_id, payee_sub_id) = 1),
  check (kind <> 'clawback' or (note is not null and length(note) > 0))
);

-- Hard stop: a sub payment can't be approved unless the sub signed their contract.
create function enforce_signed_before_payout() returns trigger language plpgsql as $$
begin
  if new.kind = 'sub_payment' and new.status in ('approved','paid') then
    if not exists (
      select 1 from sub_milestones sm
      join sub_contracts sc on sc.id = sm.sub_contract_id
      where sm.id = new.sub_milestone_id and sc.status = 'signed'
    ) then
      raise exception 'Subcontract not signed: payment cannot be approved';
    end if;
  end if;
  return new;
end $$;

create trigger payouts_signed_check before insert or update on payouts
  for each row execute function enforce_signed_before_payout();

-- =========================================================== Project ledger

create view change_order_totals as
select co.id as change_order_id, co.project_id, co.type, co.status,
       coalesce(sum(round(l.quantity * l.unit_price)), 0)::bigint as price,
       coalesce(sum(round(l.quantity * l.unit_cost)), 0)::bigint as cost
from change_orders co
left join change_order_lines l on l.change_order_id = co.id
group by co.id;

create view project_client_ledger as
select p.id as project_id,
       coalesce((select sum(round(ql.quantity * ql.unit_price)) from quotes q
                 join quote_lines ql on ql.quote_id = q.id
                 where q.project_id = p.id and q.kind = 'install' and q.status = 'countersigned'
                   and (not ql.is_option or ql.option_selected)), 0)::bigint as original,
       coalesce((select sum(price) from change_order_totals t
                 where t.project_id = p.id and t.type = 'client_billed' and t.status = 'client_signed'), 0)::bigint as change_orders,
       coalesce((select sum(amount) from client_payments cp where cp.project_id = p.id), 0)::bigint as paid
from projects p;

create view project_sub_ledger as
select sc.project_id, sc.subcontractor_id,
       coalesce((select sum(round(l.quantity * l.unit_cost)) from sub_contract_lines l
                 where l.sub_contract_id = sc.id), 0)::bigint as original,
       coalesce((select sum(round(l.quantity * l.unit_cost)) from change_order_lines l
                 join change_orders co on co.id = l.change_order_id
                 where co.project_id = sc.project_id and l.subcontractor_id = sc.subcontractor_id
                   and co.status in ('client_signed','approved')), 0)::bigint as change_orders,
       coalesce((select sum(amount) from payouts po
                 where po.project_id = sc.project_id and po.payee_sub_id = sc.subcontractor_id
                   and po.status = 'paid'), 0)::bigint as paid
from sub_contracts sc;

-- =========================================================== Field, permits, completion

create table permits (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects(id) on delete cascade,
  kind        text not null check (kind in ('hoa','city','county','other')),
  handled_by  text not null default 'company' check (handled_by in ('company','client','sub')),
  status      text not null default 'not_started' check (status in ('not_started','submitted','approved','rejected')),
  fee_amount  bigint,
  fee_billed  boolean not null default false,
  submitted_at date,
  approved_at  date
);

create table inspections (
  id         uuid primary key default gen_random_uuid(),
  permit_id  uuid not null references permits(id) on delete cascade,
  name       text not null,
  scheduled_for date,
  result     text check (result in ('passed','failed')),
  updated_by uuid references profiles(id)
);

create table project_photos (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects(id) on delete cascade,
  storage_path text not null,
  phase       text,
  caption     text,
  uploaded_by uuid references profiles(id),
  taken_at    timestamptz not null default now()
);

create table daily_logs (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects(id) on delete cascade,
  author_id   uuid references profiles(id),
  subcontractor_id uuid references subcontractors(id),
  log_date    date not null default current_date,
  work_done   text not null,
  issues      text
);

create table issues (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects(id) on delete cascade,
  raised_by   uuid references profiles(id),
  description text not null,
  status      text not null default 'open' check (status in ('open','change_order','resolved')),
  change_order_id uuid references change_orders(id),
  created_at  timestamptz not null default now()
);

create table punch_items (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects(id) on delete cascade,
  description text not null,
  added_by    uuid references profiles(id),
  added_by_client boolean not null default false,
  subcontractor_id uuid references subcontractors(id),
  done_at     timestamptz
);

create table receipts (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects(id) on delete cascade,
  vendor      text,
  amount      bigint not null,
  storage_path text,
  uploaded_by uuid references profiles(id),
  created_at  timestamptz not null default now()
);

-- Signed documents (contracts, change orders, sign-off sheets) with an audit trail.
create table signatures (
  id            uuid primary key default gen_random_uuid(),
  document_type text not null check (document_type in ('quote','design_contract','sub_contract','change_order','materials_signoff','completion_signoff','lien_release')),
  document_id   uuid not null,
  signer_name   text not null,
  signer_role   text not null,                   -- client, company, subcontractor
  signer_profile_id uuid references profiles(id),
  signed_at     timestamptz not null default now(),
  ip_address    inet,
  user_agent    text,
  pdf_path      text
);

create table warranty_tickets (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references projects(id),
  description text not null,
  category    text not null check (category in ('softscape','hardscape','underground')),
  subcontractor_id uuid references subcontractors(id),
  status      text not null default 'open' check (status in ('open','scheduled','resolved','denied')),
  created_at  timestamptz not null default now()
);

-- Warranty: 90 days softscape, 1 year hardscape/underground.
-- Within 90 days of completion the PM owns it; after that, the GM (Tim).
create view warranty_routing as
select w.id, w.project_id, w.category,
       p.completed_at,
       (p.completed_at + case when w.category = 'softscape' then interval '90 days' else interval '1 year' end) >= w.created_at
         as within_warranty,
       case when w.created_at <= p.completed_at + interval '90 days' then 'pm' else 'gm' end as routed_to
from warranty_tickets w join projects p on p.id = w.project_id;

-- =========================================================== Activity log

create table activity_log (
  id          bigserial primary key,
  company_id  uuid references companies(id),
  project_id  uuid references projects(id),
  actor_id    uuid references profiles(id),
  action      text not null,
  details     jsonb,
  created_at  timestamptz not null default now()
);

create index on projects (company_id, status);
create index on quote_lines (quote_id);
create index on change_orders (project_id);
create index on payouts (status);
create index on leads (company_id, status);
