-- Seed data: the two real companies and the team, plus SAMPLE clients/projects for testing.
-- Sample records are clearly marked; real data comes from the Jobber import later.
-- Staff profile ids are placeholders: real logins are linked when each person is invited.

insert into companies (id, slug, display_name, cslb_license, phone, email, address, brand_color, accent_color, logo_url) values
 ('11111111-0000-0000-0000-000000000001', 'fivestar', 'FiveSTAR Landscape Design', '952274', '916-735-1100', null,
  '8150 Greenback Lane, Bldg #100, Fair Oaks, CA 95628', '#225238', null,
  'https://www.fivestarlandscape.com/wp-content/uploads/sites/8/2016/07/Five_Star_Landscape_Design_Logo-1.png'),
 ('11111111-0000-0000-0000-000000000002', 'capital', 'Capital Landscape', '910353', '(916) 783-5080', 'office@capitallandscape.com',
  '1380 Lead Hill Blvd #106, Roseville, CA 95661', '#346d21', '#ba842c',
  'https://www.capitallandscape.com/wp-content/uploads/sites/9/Capital_Landscape_Roseville_Logo_04-3.webp');

-- Team (initials match the current commission tracker)
insert into profiles (id, full_name, initials, is_contractor) values
 ('22222222-0000-0000-0000-000000000001', 'Tim Bell', 'TB', false),
 ('22222222-0000-0000-0000-000000000002', 'Shamarie Tong', 'ST', false),
 ('22222222-0000-0000-0000-000000000003', 'Andalina', 'AN', false),
 ('22222222-0000-0000-0000-000000000004', 'Bailey', 'BA', false),
 ('22222222-0000-0000-0000-000000000005', 'Mark Chester', 'MC', false),
 ('22222222-0000-0000-0000-000000000006', 'Zachary Bell', 'ZB', true),
 ('22222222-0000-0000-0000-000000000007', 'Ryan Driffill', 'RD', true),
 ('22222222-0000-0000-0000-000000000008', 'Scott Armstrong', 'SA', true),
 ('22222222-0000-0000-0000-000000000009', 'Erik Peri', 'EP', true),
 ('22222222-0000-0000-0000-000000000010', 'Paul Little', 'PL', true),
 ('22222222-0000-0000-0000-000000000011', 'Ed Benner', 'EB', true),
 ('22222222-0000-0000-0000-000000000012', 'Ron Singh', 'RS', true),
 ('22222222-0000-0000-0000-000000000013', 'TJ Gagnier', 'TG', true),
 ('22222222-0000-0000-0000-000000000014', 'Alex Medeiros', 'AM', true),
 ('22222222-0000-0000-0000-000000000015', 'Maddy Garner', 'MG', true),
 ('22222222-0000-0000-0000-000000000016', 'Michael Messina', 'MM', true),
 ('22222222-0000-0000-0000-000000000017', 'Lyle Campbell', 'LC', true),
 ('22222222-0000-0000-0000-000000000018', 'Lynn Bristol', 'LB', true),
 ('22222222-0000-0000-0000-000000000019', 'Clayton Winter', 'CW', true),
 ('22222222-0000-0000-0000-000000000020', 'Shawn Pegg', 'SP', true),
 ('22222222-0000-0000-0000-000000000021', 'Kent Malonson', 'KM', true),
 ('22222222-0000-0000-0000-000000000022', 'Marshall Rullman', 'MR', true);

-- Tim (GM) receives owner hand-offs (assign PM & sub, flagged change orders, late warranty calls).
update profiles set receives_owner_tasks = true where full_name = 'Tim Bell';
-- Zachary's private Bell Landscape payback ledger (only Zach and Tim can open it).
insert into bell_ledgers (profile_id) values ('22222222-0000-0000-0000-000000000006') on conflict do nothing;

-- Roles. Shared staff get both companies.
insert into memberships (profile_id, company_id, role)
select p, c, r::app_role from (values
  ('22222222-0000-0000-0000-000000000001'::uuid, 'admin'),
  ('22222222-0000-0000-0000-000000000002'::uuid, 'admin'),
  ('22222222-0000-0000-0000-000000000003'::uuid, 'receptionist'),
  ('22222222-0000-0000-0000-000000000004'::uuid, 'office_support'),
  ('22222222-0000-0000-0000-000000000005'::uuid, 'owner_overview'),
  ('22222222-0000-0000-0000-000000000005'::uuid, 'salesperson'),
  ('22222222-0000-0000-0000-000000000006'::uuid, 'pm'),
  ('22222222-0000-0000-0000-000000000007'::uuid, 'pm'),
  ('22222222-0000-0000-0000-000000000008'::uuid, 'pm'),
  ('22222222-0000-0000-0000-000000000001'::uuid, 'salesperson'),  -- Tim also sells for both
  ('22222222-0000-0000-0000-000000000010'::uuid, 'designer'),
  ('22222222-0000-0000-0000-000000000014'::uuid, 'designer'),
  ('22222222-0000-0000-0000-000000000015'::uuid, 'designer'),
  ('22222222-0000-0000-0000-000000000016'::uuid, 'designer'),
  ('22222222-0000-0000-0000-000000000017'::uuid, 'designer'),
  ('22222222-0000-0000-0000-000000000018'::uuid, 'designer'),
  ('22222222-0000-0000-0000-000000000019'::uuid, 'designer'),
  ('22222222-0000-0000-0000-000000000020'::uuid, 'designer'),
  ('22222222-0000-0000-0000-000000000021'::uuid, 'designer'),
  ('22222222-0000-0000-0000-000000000022'::uuid, 'designer')
) as t(p, r)
cross join (values ('11111111-0000-0000-0000-000000000001'::uuid), ('11111111-0000-0000-0000-000000000002'::uuid)) as c(c);

-- Salespeople are company-specific (from the HQ dashboard's quote history).
insert into memberships values
 ('22222222-0000-0000-0000-000000000009', '11111111-0000-0000-0000-000000000002', 'salesperson'),  -- Erik Peri: Capital
 ('22222222-0000-0000-0000-000000000011', '11111111-0000-0000-0000-000000000001', 'salesperson'),  -- Ed Benner: FiveSTAR
 ('22222222-0000-0000-0000-000000000012', '11111111-0000-0000-0000-000000000001', 'salesperson'),  -- Ron Singh: FiveSTAR
 ('22222222-0000-0000-0000-000000000013', '11111111-0000-0000-0000-000000000001', 'salesperson');  -- TJ Gagnier: FiveSTAR

insert into commission_settings (profile_id, sales_rate) values
 ('22222222-0000-0000-0000-000000000009', 0.09),  -- Erik Peri 9%
 ('22222222-0000-0000-0000-000000000005', 0);     -- Mark Chester: no sales commission
insert into commission_settings (profile_id, co_tiers) values
 ('22222222-0000-0000-0000-000000000008',
  '[{"maxCostPct":0.52,"inclusive":false,"rate":0.20,"bonusRate":0.05},{"maxCostPct":0.62,"inclusive":true,"rate":0.20,"bonusRate":0}]');
insert into commission_settings (profile_id) values
 ('22222222-0000-0000-0000-000000000006'), ('22222222-0000-0000-0000-000000000007');

-- Subcontractors (from Jobber; license numbers as listed there). Compliance dates to be filled in.
insert into subcontractors (id, company_name, cslb_license, trades) values
 ('33333333-0000-0000-0000-000000000001', 'DSS Landscape', '1042604', '{planting,sod,lighting}'),
 ('33333333-0000-0000-0000-000000000002', 'Goldstar Landscape', '1126312', '{planting,sod}'),
 ('33333333-0000-0000-0000-000000000003', 'Marshall Landscape', '737884', '{drainage,planting}'),
 ('33333333-0000-0000-0000-000000000004', 'Robby Landscape', '651066', '{pavers}'),
 ('33333333-0000-0000-0000-000000000005', 'West Coast Pavingstone', '872170', '{concrete,pavers}');

-- SAMPLE price book items (placeholders until the real price book is imported).
insert into price_book_items (id, name, unit, unit_cost, unit_price, trade, production_per_day) values
 ('44444444-0000-0000-0000-000000000001', 'SAMPLE Paver patio', 'sqft', 1200, 2500, 'pavers', 150),
 ('44444444-0000-0000-0000-000000000002', 'SAMPLE Concrete flatwork', 'sqft', 1000, 2000, 'concrete', 300),
 ('44444444-0000-0000-0000-000000000003', 'SAMPLE Sod install', 'sqft', 150, 325, 'sod', 2000),
 ('44444444-0000-0000-0000-000000000004', 'SAMPLE Low-voltage light fixture', 'unit', 18000, 40000, 'lighting', 10),
 ('44444444-0000-0000-0000-000000000005', 'SAMPLE Demo and haul-off', 'sqft', 100, 250, 'concrete', 1000);

-- SAMPLE client and project
insert into clients (id, name, email, phone) values
 ('55555555-0000-0000-0000-000000000001', 'SAMPLE Jane Homeowner', 'sample@example.com', '555-0100');
insert into properties (id, client_id, street, city, postal_code) values
 ('66666666-0000-0000-0000-000000000001', '55555555-0000-0000-0000-000000000001', '123 Sample St', 'Folsom', '95630');

insert into projects (id, company_id, client_id, property_id, name, status, salesperson_id, pm_id, sold_at) values
 ('77777777-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', '55555555-0000-0000-0000-000000000001',
  '66666666-0000-0000-0000-000000000001', 'SAMPLE Backyard', 'in_progress',
  '22222222-0000-0000-0000-000000000013', '22222222-0000-0000-0000-000000000006', now());

insert into quotes (id, project_id, status, deposit_amount, countersigned_at) values
 ('88888888-0000-0000-0000-000000000001', '77777777-0000-0000-0000-000000000001', 'countersigned', 100000, now());

insert into quote_sections (id, quote_id, name, sort) values
 ('99999999-0000-0000-0000-000000000001', '88888888-0000-0000-0000-000000000001', 'Hardscape', 1),
 ('99999999-0000-0000-0000-000000000002', '88888888-0000-0000-0000-000000000001', 'Softscape', 2);

insert into quote_lines (id, quote_id, section_id, price_book_item_id, description, quantity, unit, unit_cost, unit_price, trade, subcontractor_id) values
 ('aaaaaaaa-0000-0000-0000-000000000001', '88888888-0000-0000-0000-000000000001', '99999999-0000-0000-0000-000000000001',
  '44444444-0000-0000-0000-000000000001', 'Paver patio', 450, 'sqft', 1200, 2500, 'pavers', '33333333-0000-0000-0000-000000000005'),
 ('aaaaaaaa-0000-0000-0000-000000000002', '88888888-0000-0000-0000-000000000001', '99999999-0000-0000-0000-000000000001',
  '44444444-0000-0000-0000-000000000002', 'Concrete walkway', 300, 'sqft', 1000, 2000, 'concrete', '33333333-0000-0000-0000-000000000005'),
 ('aaaaaaaa-0000-0000-0000-000000000003', '88888888-0000-0000-0000-000000000001', '99999999-0000-0000-0000-000000000002',
  '44444444-0000-0000-0000-000000000003', 'Sod', 1200, 'sqft', 150, 325, 'sod', '33333333-0000-0000-0000-000000000001');

insert into payment_milestones (id, project_id, name, amount, sort, is_deposit) values
 ('bbbbbbbb-0000-0000-0000-000000000001', '77777777-0000-0000-0000-000000000001', 'Deposit', 100000, 0, true),
 ('bbbbbbbb-0000-0000-0000-000000000002', '77777777-0000-0000-0000-000000000001', 'Concrete Pour', 1450000, 1, false),
 ('bbbbbbbb-0000-0000-0000-000000000003', '77777777-0000-0000-0000-000000000001', 'Completion', 215000, 2, false);

insert into sub_contracts (id, project_id, subcontractor_id, status, signed_at) values
 ('cccccccc-0000-0000-0000-000000000001', '77777777-0000-0000-0000-000000000001', '33333333-0000-0000-0000-000000000005', 'signed', now()),
 ('cccccccc-0000-0000-0000-000000000002', '77777777-0000-0000-0000-000000000001', '33333333-0000-0000-0000-000000000001', 'sent', null);

insert into sub_contract_lines (sub_contract_id, quote_line_id, description, quantity, unit, unit_cost) values
 ('cccccccc-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000001', 'Paver patio', 450, 'sqft', 1200),
 ('cccccccc-0000-0000-0000-000000000001', 'aaaaaaaa-0000-0000-0000-000000000002', 'Concrete walkway', 300, 'sqft', 1000),
 ('cccccccc-0000-0000-0000-000000000002', 'aaaaaaaa-0000-0000-0000-000000000003', 'Sod', 1200, 'sqft', 150);

insert into sub_milestones (id, sub_contract_id, client_milestone_id, name, amount) values
 ('dddddddd-0000-0000-0000-000000000001', 'cccccccc-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', 'Concrete Pour', 840000),
 ('dddddddd-0000-0000-0000-000000000002', 'cccccccc-0000-0000-0000-000000000002', 'bbbbbbbb-0000-0000-0000-000000000003', 'Completion', 180000);

-- SAMPLE change order: client adds 4 light fixtures (sold by the PM)
insert into change_orders (id, project_id, number, title, origin, status, sold_by, approved_by, approved_at, client_signed_at) values
 ('eeeeeeee-0000-0000-0000-000000000001', '77777777-0000-0000-0000-000000000001', 1, 'Add landscape lighting', 'pm',
  'client_signed', '22222222-0000-0000-0000-000000000006', '22222222-0000-0000-0000-000000000006', now(), now());
insert into change_order_lines (change_order_id, price_book_item_id, description, quantity, unit, unit_cost, unit_price, subcontractor_id) values
 ('eeeeeeee-0000-0000-0000-000000000001', '44444444-0000-0000-0000-000000000004', 'Light fixture', 4, 'unit', 18000, 40000,
  '33333333-0000-0000-0000-000000000001');

insert into client_payments (project_id, milestone_id, amount, method) values
 ('77777777-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000001', 100000, 'card'),
 ('77777777-0000-0000-0000-000000000001', 'bbbbbbbb-0000-0000-0000-000000000002', 1450000, 'ach');
