-- Database checks run against a migrated + seeded database. Any failure raises an error.
\set ON_ERROR_STOP 1

-- Workers' comp is required before any sub payment: give the sample subs a certificate date.
update subcontractors set insurance_wc_expires = current_date + 365;

-- 1. Client ledger: original 11,250 + 2,840 + 3,900 = 17,990? (pavers 450x25 + concrete 300x20 + sod 1200x3.25)
do $$ declare r record; begin
  select * into r from project_client_ledger where project_id = '77777777-0000-0000-0000-000000000001';
  assert r.original = 2115000, format('client original %s', r.original);   -- 11,250 + 6,000 + 3,900
  assert r.change_orders = 160000, format('client COs %s', r.change_orders); -- 4 x $400
  assert r.paid = 1550000, format('client paid %s', r.paid);
end $$;

-- 2. Sub ledger: DSS gets the sod at cost plus the lighting change order at cost.
do $$ declare r record; begin
  select * into r from project_sub_ledger where subcontractor_id = '33333333-0000-0000-0000-000000000001';
  assert r.original = 180000, format('DSS original %s', r.original);
  assert r.change_orders = 72000, format('DSS COs %s', r.change_orders);
end $$;

-- 3. Hard stop: an unsigned sub (DSS) cannot have a payment approved.
do $$ begin
  begin
    insert into payouts (company_id, project_id, kind, payee_sub_id, sub_milestone_id, amount, status)
    values ('11111111-0000-0000-0000-000000000001', '77777777-0000-0000-0000-000000000001', 'sub_payment',
            '33333333-0000-0000-0000-000000000001', 'dddddddd-0000-0000-0000-000000000002', 180000, 'approved');
    raise exception 'unsigned sub payout was allowed';
  exception when raise_exception then
    if sqlerrm not like 'Subcontract not signed%' then raise; end if;
  end;
end $$;

-- 4. A signed sub (West Coast Pavingstone) can be approved.
insert into payouts (company_id, project_id, kind, payee_sub_id, sub_milestone_id, amount, status)
values ('11111111-0000-0000-0000-000000000001', '77777777-0000-0000-0000-000000000001', 'sub_payment',
        '33333333-0000-0000-0000-000000000005', 'dddddddd-0000-0000-0000-000000000001', 840000, 'approved');

-- 5. Clawbacks need a note.
do $$ begin
  begin
    insert into payouts (company_id, kind, payee_profile_id, amount, status)
    values ('11111111-0000-0000-0000-000000000001', 'clawback', '22222222-0000-0000-0000-000000000013', -10000, 'approved');
    raise exception 'clawback without note was allowed';
  exception when check_violation then null;
  end;
end $$;

-- 6. Row-level security, acting as different people.
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;

set role authenticated;
-- Receptionist (Andalina) sees the project
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000003';
do $$ begin assert (select count(*) from projects) = 1, 'receptionist should see project'; end $$;
-- Designer (Paul) is not on the project and has no office role: sees nothing
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000010';
do $$ begin assert (select count(*) from projects) = 0, 'designer should not see project'; end $$;
-- Designer cannot see anyone's payouts
do $$ begin assert (select count(*) from payouts) = 0, 'designer should not see payouts'; end $$;
-- TJ (FiveSTAR salesperson on this job) sees it
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000013';
do $$ begin assert (select count(*) from projects) = 1, 'salesperson should see own project'; end $$;
-- Erik (Capital salesperson, not on this FiveSTAR job) does not
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000009';
do $$ begin assert (select count(*) from projects) = 0, 'other-company salesperson should not see project'; end $$;
-- Erik cannot read commission settings of others
do $$ begin assert (select count(*) from commission_settings) = 1, 'salesperson sees only own settings'; end $$;
-- Tim (admin) sees all payouts
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000001';
do $$ begin assert (select count(*) from payouts) >= 1, 'admin should see payouts'; end $$;
reset role;

-- 7. Warranty routing: 90 days softscape, 1 year hardscape; PM first 90 days then GM.
update projects set completed_at = now() - interval '120 days' where id = '77777777-0000-0000-0000-000000000001';
insert into warranty_tickets (project_id, description, category) values
 ('77777777-0000-0000-0000-000000000001', 'Dead plants', 'softscape'),
 ('77777777-0000-0000-0000-000000000001', 'Paver settling', 'hardscape');
do $$ begin
  assert (select within_warranty from warranty_routing where category = 'softscape') = false, 'softscape should be expired';
  assert (select within_warranty from warranty_routing where category = 'hardscape') = true, 'hardscape should be covered';
  assert (select bool_and(routed_to = 'gm') from warranty_routing), 'after 90 days should route to GM';
end $$;



-- 8. Anonymous visitors can't read anything.
grant usage on schema public to anon;
set role anon;
do $$ begin
  begin
    perform count(*) from clients;
    raise exception 'anon could read clients';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- 9. Every table has row-level security switched on.
do $$ begin
  assert not exists (select 1 from pg_tables where schemaname = 'public' and not rowsecurity),
    'a table is missing row-level security';
end $$;

-- 10. A subcontractor portal user only sees their own contract.
insert into profiles (id, full_name) values ('22222222-0000-0000-0000-000000000099', 'DSS portal login');
insert into memberships values ('22222222-0000-0000-0000-000000000099', '11111111-0000-0000-0000-000000000001', 'subcontractor');
update subcontractors set portal_profile_id = '22222222-0000-0000-0000-000000000099' where id = '33333333-0000-0000-0000-000000000001';
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000099';
do $$ begin
  assert (select count(*) from sub_contract_lines) = 1, 'sub should see only their own contract lines';
  assert (select count(*) from clients) = 0, 'sub should not see the client list';
  assert (select count(*) from price_book_items) = 0, 'sub should not see the price book';
  assert (select count(*) from projects) = 1, 'sub should see the project they work on';
  assert (select count(*) from quote_lines) = 0, 'sub must not see quote lines (client prices)';
  assert (select count(*) from change_order_lines) = 0, 'sub must not see change order lines (client prices)';
  assert (select count(*) from payment_milestones) = 0, 'sub must not see client payment schedule';
end $$;
reset role;
\echo 'ALL DATABASE AND SECURITY CHECKS PASSED'

-- 11. Logins link to team profiles by email; strangers are refused.
update profiles set email = 'tim@example.com' where id = '22222222-0000-0000-0000-000000000001';
insert into auth.users (id, email) values ('aaaaaaaa-1111-1111-1111-111111111111', 'TIM@example.com');
do $$ begin
  assert exists (select 1 from profiles where id = 'aaaaaaaa-1111-1111-1111-111111111111' and full_name = 'Tim Bell'), 'login not linked';
  assert (select count(*) from memberships where profile_id = 'aaaaaaaa-1111-1111-1111-111111111111') = 4, 'memberships did not follow the login';
  begin
    insert into auth.users (id, email) values (gen_random_uuid(), 'stranger@example.com');
    raise exception 'stranger signup was allowed';
  exception when raise_exception then
    if sqlerrm not like 'This email is not on%' then raise; end if;
  end;
end $$;
\echo 'LOGIN CHECKS PASSED'

-- 12. Saving change orders: the assigned PM can; a designer not on the job can't.
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000006'; -- Zachary (PM on the sample job)
insert into change_orders (id, project_id, number, title, origin, status, sold_by, approved_by, approved_at, owner_flagged)
values ('eeeeeeee-0000-0000-0000-000000000002', '77777777-0000-0000-0000-000000000001', 2, 'Extra plants', 'client',
        'approved', '22222222-0000-0000-0000-000000000006', '22222222-0000-0000-0000-000000000006', now(), true);
insert into change_order_lines (change_order_id, description, quantity, unit, unit_cost, unit_price, subcontractor_id)
values ('eeeeeeee-0000-0000-0000-000000000002', 'Plants', 10, 'unit', 14000, 15820, '33333333-0000-0000-0000-000000000001');
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000010'; -- Paul (designer, not on the job)
do $$ begin
  begin
    insert into change_orders (project_id, number, title, origin) values ('77777777-0000-0000-0000-000000000001', 3, 'Sneaky', 'pm');
    raise exception 'designer saved a change order';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;
do $$ begin
  -- approved change order raises DSS's side of the ledger right away
  assert (select change_orders from project_sub_ledger where subcontractor_id = '33333333-0000-0000-0000-000000000001') = 72000 + 140000,
    'approved CO should increase the sub ledger';
end $$;
\echo 'CHANGE ORDER CHECKS PASSED'

-- 13. Tasks: flagged change orders create review tasks for admins; people only see their own tasks.
do $$ begin
  assert (select count(*) from tasks where source = 'co_flagged') = 1,   -- CO 2 above was flagged; only Tim (GM) gets it
    format('expected 1 review task, got %s', (select count(*) from tasks where source = 'co_flagged'));
  assert not exists (select 1 from tasks where source = 'co_flagged' and assignee_id = '22222222-0000-0000-0000-000000000002'),
    'Shamarie should not get owner hand-offs';
end $$;
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000006'; -- Zachary assigns Bailey a task
insert into tasks (title, assignee_id, created_by, due_date) values
  ('Call client about plant list', '22222222-0000-0000-0000-000000000004', '22222222-0000-0000-0000-000000000006', current_date);
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000003'; -- Andalina sees none of these
do $$ begin assert (select count(*) from tasks where source = 'manual') = 0, 'receptionist should not see others'' tasks'; end $$;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000004'; -- Bailey sees hers and can tick it off
do $$ begin assert (select count(*) from tasks where source = 'manual') = 1, 'assignee should see their task'; end $$;
update tasks set status = 'done', done_at = now() where title = 'Call client about plant list';
do $$ begin assert (select status from tasks where title = 'Call client about plant list') = 'done', 'assignee could not complete task'; end $$;
reset role;
-- Reviewing the flagged change order closes its review tasks.
update change_orders set owner_reviewed_at = now() where id = 'eeeeeeee-0000-0000-0000-000000000002';
do $$ begin
  assert (select count(*) from tasks where source = 'co_flagged' and status = 'open') = 0, 'review tasks should close';
end $$;
\echo 'TASK CHECKS PASSED'

-- 14. Office staff can see the team list and create a project with a new client.
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000003'; -- Andalina (receptionist)
do $$ begin assert (select count(*) from memberships where role = 'salesperson') >= 5, 'receptionist should see salespeople'; end $$;
insert into clients (id, name) values ('55555555-0000-0000-0000-000000000099', 'Test New Client');
insert into projects (company_id, client_id, name, status, salesperson_id)
values ('11111111-0000-0000-0000-000000000002', '55555555-0000-0000-0000-000000000099', 'Backyard', 'quoting', '22222222-0000-0000-0000-000000000009');
do $$ begin assert (select count(*) from projects where client_id = '55555555-0000-0000-0000-000000000099') = 1, 'receptionist should see the project she created'; end $$;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000099'; -- DSS portal login
do $$ begin assert (select count(*) from memberships) = 1, 'sub should only see their own membership'; end $$;
reset role;
\echo 'NEW PROJECT CHECKS PASSED'

-- 15. Quote -> sold: validations, countersignature, sub contracts at cost, milestones, job walk task.
-- Contract prerequisites (company info, HIS registrations) that the readiness check requires.
update companies set address = '123 Main St, Sacramento, CA 95814', cancel_email = 'office@example.com', cgl_insurer = 'Test Insurance Co', cgl_phone = '800-555-0100';
insert into his_registrations (profile_id, company_id, number) values
  ('22222222-0000-0000-0000-000000000009', '11111111-0000-0000-0000-000000000002', 'HIS 100001'),
  ('22222222-0000-0000-0000-000000000013', '11111111-0000-0000-0000-000000000001', 'HIS 100002');
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000009'; -- Erik, salesperson on the Capital test project
do $$
declare pid uuid; qid uuid; m1 uuid; m2 uuid;
begin
  select id into pid from projects where client_id = '55555555-0000-0000-0000-000000000099';
  insert into quotes (project_id) values (pid) returning id into qid;
  insert into payment_milestones (project_id, name, amount, sort, is_deposit) values (pid, 'Deposit', 92500, 0, true);
  insert into payment_milestones (project_id, name, amount, sort) values (pid, 'Concrete Pour', 500000, 1) returning id into m1;
  insert into payment_milestones (project_id, name, amount, sort) values (pid, 'Completion', 225000, 2) returning id into m2;
  -- 300 sqft concrete @ $20 (cost $10) paid at Concrete Pour; 1000 sqft sod @ $3.25 (cost $1.50) at Completion
  insert into quote_lines (quote_id, description, quantity, unit, unit_cost, unit_price, trade, milestone_id)
  values (qid, 'Concrete', 300, 'sqft', 1000, 2000, 'concrete', m1),
         (qid, 'Sod', 1000, 'sqft', 150, 325, 'sod', null),
         (qid, 'Lighting option (not chosen)', 4, 'unit', 18000, 40000, 'lighting', null);
  update quote_lines set is_option = true where quote_id = qid and description like 'Lighting%';

  -- refused: lines without a sub
  begin perform mark_quote_sold(qid); raise exception 'sold without subs';
  exception when raise_exception then if sqlerrm not like '%no sub assigned%' then raise; end if; end;
  update quote_lines set subcontractor_id = '33333333-0000-0000-0000-000000000005' where quote_id = qid and description = 'Concrete';
  update quote_lines set subcontractor_id = '33333333-0000-0000-0000-000000000002' where quote_id = qid and description = 'Sod';

  -- refused: schedule doesn't add up (contract = 6,000 + 3,250 = 9,250; schedule = 8,175)
  begin perform mark_quote_sold(qid); raise exception 'sold with bad schedule';
  exception when raise_exception then if sqlerrm not like 'Payment schedule adds up%' then raise; end if; end;
  update payment_milestones set amount = 332500 where id = m2;

  -- refused: no approximate start / completion dates (CA contract requirement)
  begin perform mark_quote_sold(qid); raise exception 'sold without dates';
  exception when raise_exception then if sqlerrm not like 'Before this can be sold:%start and completion%' then raise; end if; end;
  update quotes set approx_start = current_date + 14, approx_completion = current_date + 30 where id = qid;

  perform mark_quote_sold(qid);
  assert (select status from quotes where id = qid) = 'countersigned', 'quote not countersigned';
  assert (select status from projects where id = pid) = 'sold', 'project not sold';
  assert (select count(*) from sub_contracts where project_id = pid) = 2, 'expected 2 sub contracts';
  assert (select sum(round(quantity * unit_cost)) from sub_contract_lines l join sub_contracts sc on sc.id = l.sub_contract_id
          where sc.project_id = pid) = 450000, 'sub contracts should total cost $4,500 (no unchosen option)';
  assert (select amount from sub_milestones sm join sub_contracts sc on sc.id = sm.sub_contract_id
          where sc.project_id = pid and sc.subcontractor_id = '33333333-0000-0000-0000-000000000005') = 300000,
    'concrete sub should be paid $3,000 at Concrete Pour';
  assert (select name from sub_milestones sm join sub_contracts sc on sc.id = sm.sub_contract_id
          where sc.project_id = pid and sc.subcontractor_id = '33333333-0000-0000-0000-000000000002') = 'Completion',
    'sod with no milestone should be paid at Completion';
  assert exists (select 1 from tasks where source = 'job_walk' and project_id = pid), 'job walk task missing';
end $$;
reset role;
-- client ledger view picks up the sold quote
do $$ begin
  assert (select original from project_client_ledger l join projects p on p.id = l.project_id
          where p.client_id = '55555555-0000-0000-0000-000000000099') = 925000, 'ledger should show $9,250 contract';
end $$;
\echo 'QUOTE SOLD CHECKS PASSED'

-- 16. Signing links: subs see cost only, clients see price only; signing updates the document.
grant execute on function get_sign_request(uuid), sign_document(uuid, text, boolean, text) to anon;
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000009'; -- Erik creates a link for the Goldstar sub contract
create temp table t_tok (kind text, token uuid);
grant all on t_tok to anon, authenticated;
insert into t_tok select 'sub', create_sign_request('sub_contract', sc.id)
  from sub_contracts sc join projects p on p.id = sc.project_id
 where p.client_id = '55555555-0000-0000-0000-000000000099' and sc.subcontractor_id = '33333333-0000-0000-0000-000000000002';
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000006'; -- Zachary: a client-billed CO on the sample job
insert into change_orders (id, project_id, number, title, origin, status, sold_by, approved_by, approved_at)
values ('eeeeeeee-0000-0000-0000-000000000003', '77777777-0000-0000-0000-000000000001', 3, 'Wall cap', 'pm', 'approved',
        '22222222-0000-0000-0000-000000000006', '22222222-0000-0000-0000-000000000006', now());
insert into change_order_lines (change_order_id, description, quantity, unit, unit_cost, unit_price, subcontractor_id)
values ('eeeeeeee-0000-0000-0000-000000000003', 'Wall cap', 40, 'lnft', 1500, 3500, '33333333-0000-0000-0000-000000000005');
insert into t_tok values ('co', create_sign_request('change_order', 'eeeeeeee-0000-0000-0000-000000000003'));
reset role;
set role anon;
do $$ declare v jsonb; tok uuid; begin
  -- anonymous visitors can't read the table directly
  begin perform count(*) from sign_requests; raise exception 'anon read sign_requests';
  exception when insufficient_privilege then null; end;

  select token into tok from t_tok where kind = 'sub';
  v := get_sign_request(tok);
  assert v->>'subcontractor' = 'Goldstar Landscape', 'sub name missing';
  assert (v->>'total')::bigint = 150000, format('sub total should be cost $1,500, got %s', v->>'total');
  assert v::text not like '%unit_price%', 'sub must never see client prices';
  perform sign_document(tok, 'Gary Goldstar', true, 'test-agent');
  begin perform sign_document(tok, 'Gary Goldstar', true); raise exception 'signed twice';
  exception when raise_exception then if sqlerrm not like 'This was already signed%' then raise; end if; end;

  select token into tok from t_tok where kind = 'co';
  v := get_sign_request(tok);
  assert (v->>'total')::bigint = 140000, 'client CO total should be price $1,400';
  assert v::text not like '%unit_cost%', 'client must never see costs';
  begin perform sign_document(tok, 'Jane', false); raise exception 'signed without agreeing';
  exception when raise_exception then if sqlerrm not like 'Please tick%' then raise; end if; end;
  perform sign_document(tok, 'Jane Homeowner', true);

  assert (get_sign_request('00000000-0000-0000-0000-000000000000')->>'error') is not null, 'bad token should error';
end $$;
reset role;
do $$ begin
  assert (select status from sub_contracts sc where sc.subcontractor_id = '33333333-0000-0000-0000-000000000002'
          and sc.project_id = (select id from projects where client_id = '55555555-0000-0000-0000-000000000099')) = 'signed', 'sub contract not signed';
  assert (select status from change_orders where id = 'eeeeeeee-0000-0000-0000-000000000003') = 'client_signed', 'CO not client signed';
  assert (select count(*) from signatures where signer_name in ('Gary Goldstar', 'Jane Homeowner')) = 2, 'audit rows missing';
end $$;
-- expired links are refused
update sign_requests set expires_at = now() - interval '1 day', signed_at = null where signer_name = 'Gary Goldstar';
set role anon;
do $$ begin
  assert (get_sign_request((select token from t_tok where kind = 'sub'))->>'error') like '%expired%', 'expired link should be refused';
end $$;
reset role;
\echo 'SIGNING CHECKS PASSED'

-- 17. Scheduling and field: job walk closes the task and asks for a PM; warranty and issues route to the right person.
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000009'; -- Erik books the job walk on the Capital test job
update projects set job_walk_at = now() + interval '3 days' where client_id = '55555555-0000-0000-0000-000000000099';
reset role;
do $$ declare pid uuid; begin
  select id into pid from projects where client_id = '55555555-0000-0000-0000-000000000099';
  assert (select status from tasks where source = 'job_walk' and project_id = pid) = 'done', 'job walk task should close';
  assert (select status from projects where id = pid) = 'job_walk', 'project should move to job walk';
  assert (select count(*) from tasks where source = 'assign_pm' and project_id = pid and status = 'open') = 1, 'only Tim should get the assign-PM task';
  update projects set pm_id = '22222222-0000-0000-0000-000000000007' where id = pid; -- Ryan assigned
  assert (select count(*) from tasks where source = 'assign_pm' and project_id = pid and status = 'open') = 0, 'assign-PM task should close';
end $$;
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000007'; -- Ryan (PM) schedules a phase and logs an issue
insert into schedule_items (project_id, name, trade, start_date, end_date)
select id, 'Concrete', 'concrete', current_date, current_date + 1 from projects where client_id = '55555555-0000-0000-0000-000000000099';
reset role;
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000099'; -- DSS portal login: can see the sample job's schedule? (no items there) and flag an issue on its own job
insert into issues (project_id, description) values ('77777777-0000-0000-0000-000000000001', 'Buried concrete found under the lawn area');
reset role;
do $$ begin
  assert exists (select 1 from tasks where source = 'issue' and assignee_id = '22222222-0000-0000-0000-000000000006'), 'issue should become a task for the PM';
end $$;
-- warranty after 90 days goes to admins; within 90 days to the PM
update projects set completed_at = now() - interval '10 days' where id = '77777777-0000-0000-0000-000000000001';
insert into warranty_tickets (project_id, description, category) values ('77777777-0000-0000-0000-000000000001', 'Sprinkler head broken', 'underground');
do $$ begin
  assert exists (select 1 from tasks where source = 'warranty' and assignee_id = '22222222-0000-0000-0000-000000000006' and title like '%Sprinkler%'), 'recent warranty should go to PM';
end $$;
\echo 'SCHEDULE AND FIELD CHECKS PASSED'

-- 18. Money: payments settle milestones and queue sub payments and commissions by the rules.
do $$
declare pid uuid; m_dep uuid; m1 uuid; m2 uuid; wcp_po uuid; gs_po uuid;
begin
  select id into pid from projects where client_id = '55555555-0000-0000-0000-000000000099';  -- Capital: Erik sells (9%), Ryan PM
  select id into m_dep from payment_milestones where project_id = pid and is_deposit;
  select id into m1 from payment_milestones where project_id = pid and name = 'Concrete Pour';
  select id into m2 from payment_milestones where project_id = pid and name = 'Completion';

  insert into client_payments (project_id, milestone_id, amount, method) values (pid, m_dep, 92500, 'card');
  assert (select count(*) from payouts where project_id = pid) = 0, 'deposit should not pay anyone';

  insert into client_payments (project_id, milestone_id, amount, method) values (pid, m1, 200000, 'check');
  assert (select status from payment_milestones where id = m1) <> 'paid', 'partial payment should not settle milestone';
  insert into client_payments (project_id, milestone_id, amount, method) values (pid, m1, 300000, 'ach');
  assert (select status from payment_milestones where id = m1) = 'paid', 'milestone should be paid';
  -- contract $9,250: Erik 9% = $832.50 -> half $416.25; Ryan 1.75% = $161.88
  assert (select amount from payouts where source_key = format('sales1:%s', pid)) = 41625, 'sales first half wrong';
  assert (select amount from payouts where source_key = format('pm1:%s', pid)) = 16188, 'PM start wrong';
  select id into wcp_po from payouts where project_id = pid and kind = 'sub_payment' and payee_sub_id = '33333333-0000-0000-0000-000000000005';
  assert (select amount from payouts where id = wcp_po) = 300000 and (select status from payouts where id = wcp_po) = 'awaiting_pm', 'concrete sub payout wrong';

  insert into client_payments (project_id, milestone_id, amount, method) values (pid, m2, 332500, 'financing_wells_fargo');
  assert (select amount from payouts where source_key = format('sales3:%s', pid)) = 41625, 'sales second half wrong';
  assert (select amount from payouts where source_key = format('pm2:%s', pid)) = 16188, 'PM final wrong';
  select id into gs_po from payouts where project_id = pid and payee_sub_id = '33333333-0000-0000-0000-000000000002';
  assert (select amount from payouts where id = gs_po) = 150000, 'sod sub payout wrong';

  -- recording the same payment flow again never double-queues
  insert into client_payments (project_id, milestone_id, amount, method) values (pid, m2, 1, 'check');
  assert (select count(*) from payouts where project_id = pid and kind = 'sales_commission') = 2, 'commission queued twice';
end $$;

set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000006'; -- Zachary is not the PM on the Capital job
do $$ begin
  begin perform okay_payout((select id from payouts where kind = 'sub_payment' and payee_sub_id = '33333333-0000-0000-0000-000000000002'
                              and project_id = (select id from projects where client_id = '55555555-0000-0000-0000-000000000099')));
    raise exception 'wrong PM okayed a payment';
  exception when raise_exception then if sqlerrm not like 'Only the job%' then raise; end if; end;
end $$;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000007'; -- Ryan (the PM) okays both sub payments
select okay_payout(id) from payouts where kind = 'sub_payment' and status = 'awaiting_pm'
   and project_id = (select id from projects where client_id = '55555555-0000-0000-0000-000000000099');
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000004'; -- Bailey can't give final approval
do $$ begin
  begin perform approve_payout((select id from payouts where kind = 'sales_commission' limit 1)); raise exception 'non-admin approved';
  exception when raise_exception then if sqlerrm not like 'Only the office%' then raise; end if; end;
end $$;
reset role;
-- Shamarie's id was not changed by the login test; act as her (admin)
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000002';
do $$ declare pid uuid; begin
  select id into pid from projects where client_id = '55555555-0000-0000-0000-000000000099';
  -- Goldstar signed -> can be approved and paid
  perform approve_payout((select id from payouts where project_id = pid and payee_sub_id = '33333333-0000-0000-0000-000000000002'));
  perform mark_payout_paid((select id from payouts where project_id = pid and payee_sub_id = '33333333-0000-0000-0000-000000000002'), 'ach');
  -- West Coast Pavingstone hasn't signed on this job -> blocked
  begin perform approve_payout((select id from payouts where project_id = pid and payee_sub_id = '33333333-0000-0000-0000-000000000005'));
    raise exception 'unsigned sub approved';
  exception when raise_exception then if sqlerrm not like 'Subcontract not signed%' then raise; end if; end;
  begin perform create_clawback('22222222-0000-0000-0000-000000000009', pid, 10000, '  '); raise exception 'clawback without note';
  exception when raise_exception then if sqlerrm not like 'A clawback needs a note%' then raise; end if; end;
  perform create_clawback('22222222-0000-0000-0000-000000000009', pid, 10000, 'Client refund on plant warranty');
end $$;
reset role;

-- Change order paid up front: seller's 10% now, 5% bonus at month end, sub's added cost queued.
insert into client_payments (project_id, change_order_id, amount, method)
values ('77777777-0000-0000-0000-000000000001', 'eeeeeeee-0000-0000-0000-000000000003', 140000, 'card');
do $$ begin
  assert (select amount from payouts where source_key = 'co:eeeeeeee-0000-0000-0000-000000000003') = 14000, 'CO commission wrong';
  assert (select status from payouts where source_key = 'cobonus:eeeeeeee-0000-0000-0000-000000000003') = 'pending_trigger', 'bonus should wait';
  assert (select amount from payouts where source_key = 'cosub:eeeeeeee-0000-0000-0000-000000000003:33333333-0000-0000-0000-000000000005') = 60000, 'CO sub payout wrong';
end $$;
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000002';
do $$ begin assert release_month_end_bonuses() >= 1, 'bonus not released'; end $$;
reset role;
-- Completion sign-off pays the PM's closing 1% ($92.50)
update projects set completed_at = now() where client_id = '55555555-0000-0000-0000-000000000099';
do $$ begin
  assert (select amount from payouts p join projects pr on pr.id = p.project_id
          where p.source_key = format('pm3:%s', pr.id) and pr.client_id = '55555555-0000-0000-0000-000000000099') = 9250, 'PM closing wrong';
end $$;
\echo 'MONEY CHECKS PASSED'

-- 19. Admin adds a new team member before they have a login; non-admins can't.
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000002'; -- Shamarie (admin)
insert into profiles (full_name, email) values ('New Salesperson', 'new.sales@example.com');
insert into memberships select id, '11111111-0000-0000-0000-000000000001', 'salesperson' from profiles where email = 'new.sales@example.com';
update subcontractors set insurance_gl_expires = current_date + 10 where company_name = 'Robby Landscape';
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000004'; -- Bailey (not admin)
do $$ begin
  begin insert into profiles (full_name, email) values ('Sneaky', 'sneaky@example.com'); raise exception 'non-admin added a person';
  exception when insufficient_privilege then null; end;
  assert (select count(*) from subcontractor_compliance_alerts where company_name = 'Robby Landscape') = 1, 'expiring insurance should alert';
end $$;
reset role;
insert into auth.users (id, email) values ('aaaaaaaa-2222-2222-2222-222222222222', 'new.sales@example.com');
do $$ begin
  assert exists (select 1 from memberships where profile_id = 'aaaaaaaa-2222-2222-2222-222222222222' and role = 'salesperson'), 'new person login should link';
end $$;
\echo 'ADMIN CHECKS PASSED'

-- 20. Leads: round robin, consultation task, quote sent -> follow-ups, sold -> won and follow-ups closed.
do $$ declare first uuid; second uuid; begin
  first := suggest_salesperson('11111111-0000-0000-0000-000000000001');
  assert first is not null and first not in (select id from profiles where full_name in ('Tim Bell', 'Mark Chester')), 'round robin should skip Tim and Mark';
  insert into leads (company_id, client_name, source, salesperson_id, consult_at, status)
  values ('11111111-0000-0000-0000-000000000001', 'Lead One', 'Google', first, now() + interval '2 days', 'consult_booked');
  second := suggest_salesperson('11111111-0000-0000-0000-000000000001');
  assert second <> first, 'round robin should move to the next salesperson';
  assert exists (select 1 from tasks where source = 'consult' and assignee_id = first and title like '%Lead One%'), 'consultation task missing';
end $$;
-- quote sent on the sample project -> 3 follow-ups for TJ; sold -> closed
do $$ declare qid uuid; pid uuid; begin
  insert into clients (id, name) values ('55555555-0000-0000-0000-000000000077', 'Follow Up Client');
  insert into projects (company_id, client_id, name, salesperson_id, pm_id)
  values ('11111111-0000-0000-0000-000000000001', '55555555-0000-0000-0000-000000000077', 'Backyard', '22222222-0000-0000-0000-000000000013', '22222222-0000-0000-0000-000000000006')
  returning id into pid;
  insert into leads (company_id, client_name, source, salesperson_id, project_id, status) values ('11111111-0000-0000-0000-000000000001', 'Follow Up Client', 'Referral', '22222222-0000-0000-0000-000000000013', pid, 'consult_booked');
  insert into quotes (project_id) values (pid) returning id into qid;
  insert into payment_milestones (project_id, name, amount, sort, is_deposit) values (pid, 'Deposit', 20000, 0, true), (pid, 'Completion', 180000, 1, false);
  insert into quote_lines (quote_id, description, quantity, unit, unit_cost, unit_price, subcontractor_id)
  values (qid, 'Sod', 1000, 'sqft', 100, 200, '33333333-0000-0000-0000-000000000001');
  update quotes set status = 'sent' where id = qid;
  assert (select count(*) from tasks where source = 'quote_followup' and project_id = pid and status = 'open') = 3, 'expected 3 follow-ups';
  assert (select status from leads where project_id = pid) = 'quoted', 'lead should be quoted';
  update quotes set approx_start = current_date + 14, approx_completion = current_date + 30 where id = qid;
  perform mark_quote_sold(qid);
  assert (select count(*) from tasks where source = 'quote_followup' and project_id = pid and status = 'open') = 0, 'follow-ups should close when sold';
  assert (select status from leads where project_id = pid) = 'won', 'lead should be won';
  assert (select won_value from lead_source_stats where source = 'Referral' and company_id = '11111111-0000-0000-0000-000000000001') = 200000, 'source stats won value';
end $$;
\echo 'LEAD CHECKS PASSED'

-- 21. Design contract: $3,000 design -> stages $300/$1,500/$1,200; designer $900+$900, salesperson $300+$300.
do $$ declare dc uuid; pid uuid; begin
  select id into pid from projects where client_id = '55555555-0000-0000-0000-000000000077';  -- FiveSTAR, TJ sells
  insert into design_contracts (project_id, designer_id, price) values (pid, '22222222-0000-0000-0000-000000000014', 300000) returning id into dc;
  insert into client_payments (project_id, design_contract_id, design_stage, amount, method) values (pid, dc, 'deposit', 30000, 'card');
  assert not exists (select 1 from payouts where source_key like format('design:%s:%%', dc)), 'deposit pays no one';
  insert into client_payments (project_id, design_contract_id, design_stage, amount, method) values (pid, dc, 'concept', 150000, 'card');
  assert (select amount from payouts where source_key = format('design:%s:concept', dc)) = 90000, 'designer concept half wrong';
  assert (select amount from payouts where source_key = format('designsales:%s:concept', dc)) = 30000, 'sales concept half wrong';
  insert into client_payments (project_id, design_contract_id, design_stage, amount, method) values (pid, dc, 'final', 120000, 'check');
  assert (select amount from payouts where source_key = format('design:%s:final', dc)) = 90000, 'designer final half wrong';
  assert (select status from design_contracts where id = dc) = 'complete', 'design should complete';
  insert into client_payments (project_id, design_contract_id, design_stage, amount, method) values (pid, dc, 'additional', 50000, 'card');
  assert exists (select 1 from payouts where kind = 'design_payout' and trigger = 'additional_design' and amount = 30000), 'additional design 60% wrong';
  perform planting_plan_delivered(pid, '22222222-0000-0000-0000-000000000014');
  perform planting_plan_delivered(pid, '22222222-0000-0000-0000-000000000014');
  assert (select count(*) from payouts where source_key = format('plant:%s', pid) and amount = 35000) = 1, 'planting plan $350 once';
end $$;
\echo 'DESIGN CHECKS PASSED'

-- 22. View as: an admin sees exactly what the target sees; non-admins can't; stop restores admin access.
do $$ begin
  assert not exists (select 1 from pg_policies where schemaname = 'public' and (coalesce(qual,'') || coalesce(with_check,'')) like '%auth.uid()%'),
    'every policy should use public.uid()';
end $$;
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000004'; -- Bailey (not admin) can't
do $$ begin
  begin perform start_view_as('22222222-0000-0000-0000-000000000003'); raise exception 'non-admin viewed as';
  exception when raise_exception then if sqlerrm not like 'Only admins%' then raise; end if; end;
end $$;
set request.jwt.claim.sub = 'aaaaaaaa-1111-1111-1111-111111111111'; -- Tim's login (linked earlier)
create temp table t_counts (who text, projects int, tasks int, payouts int);
grant all on t_counts to authenticated;
insert into t_counts select 'tim', (select count(*) from projects), (select count(*) from tasks), (select count(*) from payouts);
select start_view_as('22222222-0000-0000-0000-000000000010');  -- Paul, a designer on no jobs
insert into t_counts select 'as_paul', (select count(*) from projects), (select count(*) from tasks), (select count(*) from payouts);
do $$ begin
  assert effective_uid() = '22222222-0000-0000-0000-000000000010', 'effective user should be Paul';
  assert not is_admin(), 'viewing as Paul should drop admin rights';
  begin perform approve_payout((select id from payouts limit 1)); raise exception 'approved while viewing as a designer';
  exception when raise_exception then if sqlerrm not like 'Only the office%' then raise; end if; end;
end $$;
select stop_view_as();
insert into t_counts select 'back', (select count(*) from projects), (select count(*) from tasks), (select count(*) from payouts);
do $$ declare a t_counts; b t_counts; c t_counts; begin
  select * into a from t_counts where who = 'tim'; select * into b from t_counts where who = 'as_paul'; select * into c from t_counts where who = 'back';
  assert b.projects = 0 and b.payouts < a.payouts, format('as Paul should see no projects and fewer payouts (%s/%s)', b.projects, b.payouts);
  assert c.projects = a.projects and c.payouts = a.payouts, 'stop should restore Tim''s view';
end $$;
reset role;
\echo 'VIEW AS CHECKS PASSED'

-- 23. Company emails: replies route to the person's address at the job's company.
insert into company_emails values
  ('22222222-0000-0000-0000-000000000006', '11111111-0000-0000-0000-000000000001', 'zach@fivestarlandscape.com'),
  ('22222222-0000-0000-0000-000000000006', '11111111-0000-0000-0000-000000000002', 'zach@capitallandscape.com');
do $$ begin
  assert reply_to_for('22222222-0000-0000-0000-000000000006', '77777777-0000-0000-0000-000000000001') = 'zach@fivestarlandscape.com', 'FiveSTAR job should reply to FiveSTAR email';
  assert reply_to_for('22222222-0000-0000-0000-000000000006', (select id from projects where client_id = '55555555-0000-0000-0000-000000000099')) = 'zach@capitallandscape.com', 'Capital job should reply to Capital email';
end $$;
\echo 'COMPANY EMAIL CHECKS PASSED'

-- 24. Build Now controls: checklist, expired insurance blocks payout, 7-day clock, reminders, cost summary.
do $$ declare po uuid; begin
  select id into po from payouts where kind = 'sub_payment' and payee_sub_id = '33333333-0000-0000-0000-000000000002' and status = 'paid' limit 1;
  assert (select count(*) from payout_checklist(po)) >= 7, 'checklist should list the checks';
end $$;
-- expired general liability on a signed sub blocks approval
update subcontractors set insurance_gl_expires = current_date - 1 where id = '33333333-0000-0000-0000-000000000005';
update sub_contracts set status = 'signed', signed_at = now() where subcontractor_id = '33333333-0000-0000-0000-000000000005'
   and project_id = (select id from projects where client_id = '55555555-0000-0000-0000-000000000099');
do $$ declare po uuid; begin
  select id into po from payouts where kind = 'sub_payment' and payee_sub_id = '33333333-0000-0000-0000-000000000005' and status = 'awaiting_office'
     and project_id = (select id from projects where client_id = '55555555-0000-0000-0000-000000000099');
  begin update payouts set status = 'approved' where id = po; raise exception 'expired insurance approved';
  exception when raise_exception then if sqlerrm not like '%general liability insurance expired%' then raise; end if; end;
  assert (select due_by from payouts where id = po) = current_date + 7, 'sub payout should be due in 7 days';
end $$;
-- reminders: expired GL -> office task (Shamarie, not Tim); overdue payout -> task
update payouts set due_by = current_date - 1 where kind = 'sub_payment' and status = 'awaiting_office';
do $$ begin
  assert daily_reminders() >= 2, 'reminders should create tasks';
  assert exists (select 1 from tasks where source = 'compliance' and assignee_id = '22222222-0000-0000-0000-000000000002'), 'Shamarie should get compliance task';
  assert not exists (select 1 from tasks where source = 'compliance' and assignee_id = 'aaaaaaaa-1111-1111-1111-111111111111'), 'Tim should not get compliance tasks';
  assert exists (select 1 from tasks where source = 'sub_pay_overdue'), 'overdue sub payment task missing';
  assert daily_reminders() = 0, 'reminders must not repeat the same day';
end $$;
-- cost summary for the Capital test job: contract 9,250, budget cost 4,500
do $$ begin
  assert (select contract from project_cost_summary s join projects p on p.id = s.project_id where p.client_id = '55555555-0000-0000-0000-000000000099') = 925000, 'contract';
  assert (select budget_cost from project_cost_summary s join projects p on p.id = s.project_id where p.client_id = '55555555-0000-0000-0000-000000000099') = 450000, 'budget cost';
end $$;
\echo 'BUILD NOW CHECKS PASSED'

-- 25. Client portal
create temp table portal_tok (t uuid);
grant all on portal_tok to anon, authenticated;
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000006'; -- Zachary (PM)
insert into portal_tok select create_portal_link('77777777-0000-0000-0000-000000000001'::uuid);
do $$ begin
  assert (select create_portal_link('77777777-0000-0000-0000-000000000001'::uuid)) = (select t from portal_tok), 'portal link should be reused';
end $$;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000010'; -- Paul (designer, not on the job) can't
do $$ begin
  begin perform create_portal_link('77777777-0000-0000-0000-000000000001'::uuid); raise exception 'outsider made portal link';
  exception when raise_exception then if sqlerrm not like '%can''t share%' then raise; end if; end;
end $$;
reset role;
set role anon;
do $$ declare v jsonb; begin
  v := get_client_portal((select t from portal_tok));
  assert v ? 'balance' and v ? 'scope' and v ? 'milestones', 'portal data missing';
  assert v::text not like '%unit_cost%' and v::text not like '%payee%' and v::text not like '%subcontractor%', 'portal must not show cost or subs';
  assert (get_client_portal(gen_random_uuid())) ? 'error', 'random token should fail';
  perform portal_request((select t from portal_tok), 'message', 'When does the concrete go in?');
  perform portal_request((select t from portal_tok), 'punch', 'Sprinkler head by the gate is tilted');
  begin perform portal_request((select t from portal_tok), 'warranty', 'Plant died', null); raise exception 'warranty without category accepted';
  exception when raise_exception then if sqlerrm not like '%Pick what%' then raise; end if; end;
  begin perform count(*) from portal_requests; raise exception 'anon read portal_requests';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
do $$ begin
  assert (select count(*) from tasks where source = 'portal' and assignee_id = '22222222-0000-0000-0000-000000000006') = 2, 'PM should get 2 portal tasks';
  assert exists (select 1 from punch_items where added_by_client and description like 'Sprinkler head%'), 'client punch item missing';
end $$;
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000006';
select revoke_portal_links('77777777-0000-0000-0000-000000000001'::uuid);
reset role;
do $$ begin assert (get_client_portal((select t from portal_tok))) ? 'error', 'revoked link should fail'; end $$;
\echo 'CLIENT PORTAL CHECKS PASSED'

-- 26. Process questionnaire rules
-- Privacy: the companies compete; salespeople see only their own clients.
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000009'; -- Erik (Capital)
do $$ begin
  assert not exists (select 1 from clients where id = '55555555-0000-0000-0000-000000000001'), 'Capital salesperson must not see a FiveSTAR client';
  assert not exists (select 1 from properties where client_id = '55555555-0000-0000-0000-000000000001'), 'or their property';
end $$;
insert into clients (name) values ('Erik Own Client');
do $$ begin assert exists (select 1 from clients where name = 'Erik Own Client'), 'creator sees their own new client'; end $$;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000011'; -- Ed (FiveSTAR, not on the sample job)
do $$ begin
  assert not exists (select 1 from clients where id = '55555555-0000-0000-0000-000000000001'), 'another FiveSTAR salesperson must not see it either';
  assert not exists (select 1 from clients where name = 'Erik Own Client'), 'nor Erik''s client';
end $$;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000013'; -- TJ (sells the sample job)
do $$ begin assert exists (select 1 from clients where id = '55555555-0000-0000-0000-000000000001'), 'the job''s salesperson sees the client'; end $$;
-- Deleting: TJ can't delete; signatures can't be deleted even by an admin; signed quote lines are locked.
delete from clients where id = '55555555-0000-0000-0000-000000000001';
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000002'; -- Shamarie (admin)
do $$ begin
  assert exists (select 1 from clients where id = '55555555-0000-0000-0000-000000000001'), 'salesperson delete must not remove the client';
  assert (select count(*) from clients) >= 3, 'office sees every client';
end $$;
delete from signatures;
update quote_lines set unit_price = unit_price + 1 where quote_id in (select id from quotes where status = 'countersigned');
reset role;
do $$ begin
  assert (select count(*) from signatures) > 0, 'signatures must never be deleted';
end $$;
do $$ declare v_before bigint; begin
  select sum(unit_price) into v_before from quote_lines l join quotes q on q.id = l.quote_id where q.status = 'countersigned';
  perform set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000002', true);
  execute 'set local role authenticated';
  update quote_lines set unit_price = unit_price + 1 where quote_id in (select id from quotes where status = 'countersigned');
  execute 'reset role';
  assert (select sum(unit_price) from quote_lines l join quotes q on q.id = l.quote_id where q.status = 'countersigned') = v_before, 'signed quote lines must not change';
end $$;
-- ...but staff can still READ the lines of signed quotes, change orders and sub contracts (the lock is for changes only).
do $$ declare n_all int; n_seen int; begin
  select count(*) into n_all from quote_lines l join quotes q on q.id = l.quote_id where q.status = 'countersigned';
  perform set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000002', true);
  execute 'set local role authenticated';
  select count(*) into n_seen from quote_lines l join quotes q on q.id = l.quote_id where q.status = 'countersigned';
  assert (select count(*) from sub_contract_lines l join sub_contracts c on c.id = l.sub_contract_id where c.status = 'signed') > 0
      or not exists (select 1 from sub_contracts where status = 'signed'), 'signed sub contract lines readable';
  execute 'reset role';
  assert n_all > 0 and n_seen = n_all, format('admin should read all %s signed quote lines, saw %s', n_all, n_seen);
end $$;

-- Pass-through fees: cost = price, and no commission on them.
do $$ declare q uuid; p uuid; begin
  select q2.id, q2.project_id into q, p from quotes q2 where q2.project_id = '77777777-0000-0000-0000-000000000001' and q2.status = 'countersigned';
  insert into quote_lines (quote_id, description, quantity, unit, unit_cost, unit_price, pass_through) values (q, 'City permit', 1, 'ea', 0, 50000, true);
  assert (select unit_cost from quote_lines where description = 'City permit') = 50000, 'pass-through cost should equal price';
  assert project_contract(p) - commission_base(p) = 50000, 'commission base should leave out the permit';
  delete from quote_lines where description = 'City permit';
end $$;

-- Advances come out of the next payout; back-charges too.
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000002'; -- Shamarie
select approve_payout(create_advance('77777777-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000013', null, 10000, 'Advance before Christmas'));
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000006'; -- Zachary (PM on the job)
select create_backcharge('77777777-0000-0000-0000-000000000001', '33333333-0000-0000-0000-000000000001', 5000, 'Broke a sprinkler line by the gate');
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000009'; -- Erik can't back-charge on someone else's job
do $$ begin
  begin perform create_backcharge('77777777-0000-0000-0000-000000000001', '33333333-0000-0000-0000-000000000001', 5000, 'x'); raise exception 'outsider back-charged';
  exception when raise_exception then if sqlerrm not like '%PM or an admin%' then raise; end if; end;
end $$;
reset role;
do $$ begin
  assert payee_balance_owed('22222222-0000-0000-0000-000000000013', null) = 10000, 'TJ owes the advance';
  assert payee_balance_owed(null, '33333333-0000-0000-0000-000000000001') = 5000, 'DSS owes the back-charge';
  perform queue_payout('11111111-0000-0000-0000-000000000001', '77777777-0000-0000-0000-000000000001', 'sales_commission', '22222222-0000-0000-0000-000000000013', null, 25000, 'awaiting_office', 'test', 'test-recover-1');
  assert (select amount from payouts where source_key = 'test-recover-1') = 15000, 'advance should come out of the next payout';
  assert (select recovered_amount from payouts where source_key = 'test-recover-1') = 10000, 'recovered amount recorded';
  assert payee_balance_owed('22222222-0000-0000-0000-000000000013', null) = 0, 'advance fully recovered';
  perform queue_payout('11111111-0000-0000-0000-000000000001', '77777777-0000-0000-0000-000000000001', 'sub_payment', null, '33333333-0000-0000-0000-000000000001', 3000, 'awaiting_pm', 'test', 'test-recover-2');
  assert (select amount from payouts where source_key = 'test-recover-2') = 0, 'back-charge larger than payout takes it all';
  assert payee_balance_owed(null, '33333333-0000-0000-0000-000000000001') = 2000, 'rest of the back-charge still owed';
end $$;

-- Lead not contacted in 24 business hours -> Tim and Shamarie.
insert into leads (company_id, client_name, source, status, created_at) values ('11111111-0000-0000-0000-000000000001', 'Slow Lead', 'Google', 'new', now() - interval '6 days');
insert into leads (company_id, client_name, source, status, created_at, consult_at) values ('11111111-0000-0000-0000-000000000001', 'Booked Lead', 'Google', 'new', now() - interval '6 days', now() + interval '1 day');
do $$ begin
  assert lead_alerts() = 2, 'one alert each for Tim and Shamarie';
  assert exists (select 1 from tasks where source = 'lead_alert' and assignee_id = 'aaaaaaaa-1111-1111-1111-111111111111' and title like '%Slow Lead%'), 'Tim alerted';
  assert exists (select 1 from tasks where source = 'lead_alert' and assignee_id = '22222222-0000-0000-0000-000000000002'), 'Shamarie alerted';
  assert not exists (select 1 from tasks where source = 'lead_alert' and title like '%Booked Lead%'), 'a booked lead counts as contacted';
  assert lead_alerts() = 0, 'no repeat alerts';
end $$;

-- Mark booked by both companies at once.
insert into leads (company_id, client_name, source, status, salesperson_id, consult_at)
values ('11111111-0000-0000-0000-000000000001', 'Mark FiveSTAR Consult', 'Referral', 'consult_booked', '22222222-0000-0000-0000-000000000005', date_trunc('day', now()) + interval '3 days 17 hours');
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000002';
do $$ begin
  assert (select count(*) from schedule_conflicts('22222222-0000-0000-0000-000000000005', date_trunc('day', now()) + interval '3 days 18 hours')) = 1, 'conflict found';
  assert (select count(*) from schedule_conflicts('22222222-0000-0000-0000-000000000005', date_trunc('day', now()) + interval '3 days 22 hours')) = 0, 'no conflict 5 hours later';
end $$;

-- Final walkthrough sign-off completes the job, pays the PM's closing 1%, and books office follow-ups.
reset role;
create temp table done_tok (t uuid);
grant all on done_tok to anon, authenticated;
delete from payouts where source_key = 'pm3:77777777-0000-0000-0000-000000000001';
update projects set completed_at = null, status = 'punch_list' where id = '77777777-0000-0000-0000-000000000001';
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000006'; -- Zachary
insert into done_tok select create_sign_request('completion', '77777777-0000-0000-0000-000000000001');
reset role;
set role anon;
do $$ declare v jsonb; begin
  v := get_sign_request((select t from done_tok));
  assert v->>'type' = 'completion' and jsonb_array_length(v->'statements') = 4, 'completion sign-off content';
  perform sign_document((select t from done_tok), 'Jane Homeowner', true, 'test');
end $$;
reset role;
do $$ begin
  assert (select completed_at is not null and status = 'complete' from projects where id = '77777777-0000-0000-0000-000000000001'), 'job completed';
  assert exists (select 1 from payouts where source_key = 'pm3:77777777-0000-0000-0000-000000000001'), 'PM closing 1% queued';
  assert exists (select 1 from signatures where document_type = 'completion_signoff'), 'signature recorded';
  assert (select count(*) from tasks where source = 'followup' and project_id = '77777777-0000-0000-0000-000000000001' and assignee_id = '22222222-0000-0000-0000-000000000004') = 2, 'front office (Bailey) gets 30 and 90 day follow-ups';
end $$;

-- Sub scorecard and sales goals.
insert into sales_goals values ('11111111-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000013', date_trunc('month', current_date)::date, 5000000);
do $$ begin
  assert (select backcharges from sub_scorecard where subcontractor_id = '33333333-0000-0000-0000-000000000001') = 1, 'scorecard counts back-charges';
  assert (select goal from sales_vs_goal where profile_id = '22222222-0000-0000-0000-000000000013') = 5000000, 'goal shows';
end $$;
\echo 'PROCESS ANSWER CHECKS PASSED'

-- 27. Sales vs goal (Reports page) runs as a signed-in user.
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000002'; -- Shamarie (office)
do $$ begin
  assert (select goal from sales_month('11111111-0000-0000-0000-000000000001', current_date) where profile_id = '22222222-0000-0000-0000-000000000013') = 5000000, 'office sees TJ goal';
  assert (select count(*) from sales_month('11111111-0000-0000-0000-000000000001', current_date)) >= 3, 'office sees every FiveSTAR salesperson';
end $$;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000011'; -- Ed
do $$ begin
  assert (select count(*) from sales_month('11111111-0000-0000-0000-000000000001', current_date)) = 1, 'a salesperson sees only their own row';
  assert not exists (select 1 from sales_month('11111111-0000-0000-0000-000000000001', current_date) where profile_id = '22222222-0000-0000-0000-000000000013'), 'not TJ''s';
end $$;
reset role;
\echo 'SALES GOAL CHECKS PASSED'

-- 28. QuickBooks export (one company per file)
insert into payouts (company_id, project_id, kind, payee_profile_id, amount, status, paid_at, paid_method, check_number)
values ('11111111-0000-0000-0000-000000000001', '77777777-0000-0000-0000-000000000001', 'sales_commission', '22222222-0000-0000-0000-000000000013', 123400, 'paid', now(), 'check', '1001');
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000002'; -- Shamarie
do $$ declare v_n int; v_row text[]; begin
  select count(*) into v_n from qb_export('11111111-0000-0000-0000-000000000001', 'invoices', '2000-01-01', '2100-01-01', true, true);
  assert v_n > 1, 'invoices export has rows';
  select count(*) into v_n from qb_export('11111111-0000-0000-0000-000000000001', 'invoices', '2000-01-01', '2100-01-01', true, true);
  assert v_n = 1, 'second export only has the header (already exported)';
  select count(*) into v_n from qb_export('11111111-0000-0000-0000-000000000001', 'payments', '2000-01-01', '2100-01-01', true, false);
  assert v_n > 1, 'payments list is a reference and always shows the range';
  select r into v_row from qb_export('11111111-0000-0000-0000-000000000001', 'bills', '2000-01-01', '2100-01-01', true, true) r offset 1 limit 1;
  assert v_row[1] = '1001' and v_row[9] = '1234.00', 'bill uses the check number and amount: ' || array_to_string(v_row, '|');
  select count(*) into v_n from qb_export('11111111-0000-0000-0000-000000000001', 'customers', '2000-01-01', '2100-01-01');
  assert v_n > 1, 'customers';
  select count(*) into v_n from qb_export('11111111-0000-0000-0000-000000000001', 'vendors', '2000-01-01', '2100-01-01');
  assert v_n > 1, 'vendors';
  perform set_qb_accounts('11111111-0000-0000-0000-000000000001', '{"income": "Install Income"}');
  assert (select qb_income_account from companies where id = '11111111-0000-0000-0000-000000000001') = 'Install Income', 'settings saved';
end $$;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000013'; -- TJ
do $$ begin
  begin perform qb_export('11111111-0000-0000-0000-000000000001', 'bills', '2000-01-01', '2100-01-01'); assert false, 'salesperson must not export';
  exception when raise_exception then null; end;
end $$;
reset role;
\echo 'QUICKBOOKS CHECKS PASSED'

-- 29. Credit CO option, no-commission jobs, design changes billed hourly
do $$ declare v_before bigint; v_co uuid; begin
  v_before := commission_base('77777777-0000-0000-0000-000000000001');
  insert into change_orders (project_id, number, title, type, origin, status)
  values ('77777777-0000-0000-0000-000000000001', 990, 'Credit test', 'client_billed', 'client', 'client_signed') returning id into v_co;
  insert into change_order_lines (change_order_id, description, quantity, unit, unit_cost, unit_price)
  values (v_co, 'Remove lights', -1, 'ea', 10000, 50000);
  assert commission_base('77777777-0000-0000-0000-000000000001') = v_before, 'credit CO does not reduce commission by default';
  update companies set credit_cos_reduce_commission = true where id = '11111111-0000-0000-0000-000000000001';
  assert commission_base('77777777-0000-0000-0000-000000000001') = v_before - 50000, 'option on: credit reduces the base';
  update companies set credit_cos_reduce_commission = false where id = '11111111-0000-0000-0000-000000000001';
  delete from change_orders where id = v_co;
end $$;
reset request.jwt.claim.sub;
update projects set no_commission = true where id = '77777777-0000-0000-0000-000000000001';
insert into payouts (company_id, project_id, kind, payee_profile_id, amount, status, source_key)
values ('11111111-0000-0000-0000-000000000001', '77777777-0000-0000-0000-000000000001', 'sales_commission', '22222222-0000-0000-0000-000000000013', 1000, 'awaiting_office', 'nocomm-test');
do $$ begin assert not exists (select 1 from payouts where source_key = 'nocomm-test'), 'no-commission job skips commissions'; end $$;
update projects set no_commission = false where id = '77777777-0000-0000-0000-000000000001';
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000013'; -- TJ
do $$ begin
  begin update projects set no_commission = true where id = '77777777-0000-0000-0000-000000000001'; assert false, 'salesperson cannot set no-commission';
  exception when raise_exception then null; end;
end $$;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000002'; -- Shamarie
do $$ declare v_dc uuid; v_amt bigint; v_ch uuid; begin
  select id into v_dc from design_contracts limit 1;
  if v_dc is null then
    insert into design_contracts (project_id, designer_id, price) values ('77777777-0000-0000-0000-000000000001', '22222222-0000-0000-0000-000000000013', 100000) returning id into v_dc;
  end if;
  v_amt := bill_design_change(v_dc, 0.5, 'Move the fire pit');
  assert v_amt = 30000, '2-hour minimum at $150/hr = $300, got ' || v_amt;
  v_amt := bill_design_change(v_dc, 3, 'Redo planting');
  assert v_amt = 45000, '3 hours = $450';
  select id into v_ch from design_changes where description = 'Move the fire pit';
  insert into client_payments (project_id, design_change_id, amount, method) values ('77777777-0000-0000-0000-000000000001', v_ch, 30000, 'check');
  assert (select paid_at is not null from design_changes where id = v_ch), 'paid design change marked paid';
  assert exists (select 1 from client_payments where design_change_id = v_ch and design_stage = 'additional'), 'counts as additional design';
end $$;
reset role;
\echo 'COMMISSION OPTION AND DESIGN CHANGE CHECKS PASSED'

-- 30. Website / receptionist lead intake
insert into intake_keys (company_id) select id from companies on conflict do nothing;
reset request.jwt.claim.sub;
set role anon;
do $$ begin
  perform submit_request('fivestar', '{"name": "Web Person", "phone": "(916) 555-0199", "services": "New patio", "source": "Google"}');
  begin perform submit_request('fivestar', '{"name": "No Contact"}'); assert false, 'needs phone or email';
  exception when raise_exception then null; end;
  begin perform submit_request('fivestar', '{"name": "Bad Key", "phone": "9165550100"}', gen_random_uuid()); assert false, 'bad key refused';
  exception when raise_exception then null; end;
  perform submit_request('fivestar', '{"name": "Bot", "phone": "1", "website": "http://spam"}');
  assert (get_request_page('capital')->>'company') is not null, 'request page info';
end $$;
reset role;
do $$ declare l record; v_key uuid; begin
  select * into l from leads where client_name = 'Web Person';
  assert l.salesperson_id is not null and l.channel = 'Website form' and l.source = 'Google' and l.intake_via = 'website', 'website lead saved and assigned';
  assert exists (select 1 from tasks where source_key = 'intake:' || l.id), 'salesperson gets a call task';
  assert not exists (select 1 from leads where client_name = 'Bot'), 'honeypot drops bots';
  -- repeat client goes back to their salesperson (TJ sold the sample job to client 5555...0001)
  update clients set phone = '916-555-0142' where id = '55555555-0000-0000-0000-000000000001';
  select key into v_key from intake_keys where company_id = '11111111-0000-0000-0000-000000000001';
  perform submit_request('fivestar', '{"name": "Returning Client", "phone": "+1 916 555 0142", "notes": "Called the AI line"}', v_key);
  select * into l from leads where client_name = 'Returning Client';
  assert l.salesperson_id = '22222222-0000-0000-0000-000000000013', 'repeat client back to TJ';
  assert l.channel = 'AI receptionist', 'receptionist channel';
end $$;
\echo 'LEAD INTAKE CHECKS PASSED'

-- 31. Calendar feed
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000013'; -- TJ
create temp table cal_tok as select my_calendar_token() as t;
reset role;
update leads set consult_at = now() + interval '2 days', salesperson_id = '22222222-0000-0000-0000-000000000013' where client_name = 'Web Person';
grant select on cal_tok to anon;
set role anon;
do $$ declare v text; begin
  v := convert_from(calendar_feed((select t from cal_tok)), 'UTF8');
  assert v like 'BEGIN:VCALENDAR%' and v like '%END:VCALENDAR%', 'ics wrapper';
  assert v like '%Consultation: Web Person%', 'consultation in feed: ' || left(v, 400);
  assert convert_from(calendar_feed(gen_random_uuid()), 'UTF8') not like '%BEGIN:VEVENT%', 'unknown token has no events';
end $$;
reset role;
\echo 'CALENDAR CHECKS PASSED'

-- 32. Jobber CSV import (rows as the app uploads them: normalised column names)
insert into import_rows (batch, company_id, kind, row) values
 ('99999999-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'clients', '{"jid": "J1", "displayname": "Import Client", "emails": "imp@example.com", "mainphones": "916-555-0177", "billingstreet1": "9 Oak Ln", "billingcity": "Folsom", "billingzipcode": "95630"}'),
 ('99999999-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'clients', '{"jid": "J2", "displayname": "Robby Landscape - CCL#: 651066"}'),
 ('99999999-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'requests', '{"requestid": "R1", "clientname": "Import Client", "title": "IC - Folsom - BG", "status": "Converted", "createddate": "2026-05-01"}'),
 ('99999999-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'quotes', '{"quote": "501", "clientname": "Import Client", "title": "Import Client - Backyard - Quote", "status": "Converted", "salesperson": "Timothy Bell", "total": "$35,000.00", "createddate": "2026-05-10", "approveddate": "2026-05-12"}'),
 ('99999999-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'quotes', '{"quote": "530", "clientname": "Import Client", "title": "Import Client - Change Order 1", "status": "Approved", "total": "2,000", "createddate": "2026-06-01"}'),
 ('99999999-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'quotes', '{"quote": "531", "clientname": "Robby Landscape - CCL#: 651066", "title": "Robby - Import Client - Quote", "status": "Approved", "total": "15000"}'),
 ('99999999-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'jobs', '{"job": "100", "clientname": "Import Client", "title": "Import Client - Backyard - ZB", "startdate": "2026-06-05", "completeddate": "2026-07-01"}'),
 ('99999999-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'invoices', '{"invoice": "15500", "clientname": "Import Client", "subject": "Deposit", "status": "Paid", "total": "1000", "issueddate": "2026-05-12"}'),
 ('99999999-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'payments', '{"date": "2026-05-12", "clientname": "Import Client", "invoice": "15500", "amount": "$1,000.00", "method": "Credit card"}'),
 ('99999999-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'payments', '{"date": "2026-05-13", "clientname": "Nobody Known", "amount": "5"}');
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000002'; -- Shamarie (admin)
do $$ declare res jsonb; v_payouts int; v_tasks int; begin
  select count(*) into v_payouts from payouts; select count(*) into v_tasks from tasks;
  res := import_jobber('99999999-0000-0000-0000-000000000001');
  assert (res->>'errors')::int = 1, 'one unmatched payment errors: ' || res::text;
  assert (select count(*) from payouts) = v_payouts, 'import creates no payouts';
  assert (select count(*) from tasks) = v_tasks, 'import creates no tasks';
end $$;
reset role;
do $$ declare p record; begin
  select * into p from projects where jobber_id = 'quote:501';
  assert p.imported and p.status = 'complete' and p.completed_at is not null, 'project completed from the job: ' || p.status;
  assert p.salesperson_id = (select id from profiles where full_name = 'Tim Bell'), 'Timothy Bell -> Tim Bell';
  assert p.pm_id = (select id from profiles where initials = 'ZB'), 'ZB in the job title -> Zachary Bell as PM';
  assert project_contract(p.id) = 3500000, 'contract total from the quote';
  assert exists (select 1 from change_orders where jobber_id = 'quote:530' and project_id = p.id and status = 'client_signed'), 'CO attached';
  assert exists (select 1 from subcontractors where cslb_license = '651066' and company_name = 'Robby Landscape'), 'sub from CCL# client';
  assert exists (select 1 from client_payments where project_id = p.id and amount = 100000 and method = 'card'), 'payment imported';
  assert (select status from payment_milestones where jobber_id = 'invoice:15500') = 'paid', 'invoice -> paid milestone';
  assert (select status from leads where jobber_id = 'request:R1') = 'won', 'lead won and linked';
  assert not exists (select 1 from project_cost_summary where project_id = p.id), 'imported jobs stay out of WIP';
  -- re-running is safe
  update import_rows set status = 'pending' where batch = '99999999-0000-0000-0000-000000000001';
end $$;
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000002';
do $$ begin perform import_jobber('99999999-0000-0000-0000-000000000001'); end $$;
reset role;
do $$ begin
  assert (select count(*) from projects where jobber_id = 'quote:501') = 1 and (select count(*) from client_payments where notes = 'Imported from Jobber') = 1, 'idempotent';
end $$;
-- designer initials (LB) never become the PM
update projects set pm_id = null where jobber_id = 'quote:501';
insert into import_rows (batch, company_id, kind, row) values
 ('99999999-0000-0000-0000-000000000002', '11111111-0000-0000-0000-000000000001', 'jobs', '{"job": "100", "clientname": "Import Client", "title": "Import Client - Backyard - LB", "startdate": "2026-06-05", "completeddate": "2026-07-01"}');
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000002';
do $$ begin perform import_jobber('99999999-0000-0000-0000-000000000002'); end $$;
reset role;
do $$ begin assert (select pm_id from projects where jobber_id = 'quote:501') is null, 'designer initials must not set the PM'; end $$;
\echo 'JOBBER IMPORT CHECKS PASSED'

-- 33. Company contract wording on the portal and signing pages
update companies set warranty_url = 'https://example.com/warranty' where slug = 'fivestar';
create temp table term_tok as with n as (insert into portal_links (project_id) values ('77777777-0000-0000-0000-000000000001') returning token) select token from n;
grant select on term_tok to anon;
set role anon;
do $$ declare v jsonb; begin
  v := get_client_portal((select token from term_tok));
  assert v ? 'contract_terms' and v->>'warranty_url' = 'https://example.com/warranty', 'portal has terms: ' || left(v::text, 200);
  assert get_client_portal(gen_random_uuid()) ? 'error', 'bad token still errors';
end $$;
reset role;
\echo 'COMPANY TERMS CHECKS PASSED'

-- 34. HQ dashboard, sales page, my commissions, ops meeting
update profiles set receives_ops_recap = true, email = coalesce(email, lower(replace(full_name, ' ', '.')) || '@example.com') where full_name in ('Shamarie Tong', 'Zachary Bell');
reset request.jwt.claim.sub;
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000002';
do $$ declare v jsonb; n int; r record; begin
  v := hq_summary('11111111-0000-0000-0000-000000000001');
  assert v ? 'open_jobs' and v ? 'receivable' and v ? 'owed_subs', 'summary keys: ' || v::text;
  select count(*) into n from hq_jobs('11111111-0000-0000-0000-000000000001');
  assert n >= 1, 'hq jobs lists the sample job';
  select * into r from hq_jobs('11111111-0000-0000-0000-000000000001') where status = 'sold';
  assert r.flags is not null and 'no_job_walk' = any(r.flags), 'flags array: ' || coalesce(r.flags::text, 'none');
  perform * from sales_report('11111111-0000-0000-0000-000000000001', '2020-01-01', '2030-12-31');
  perform * from call_list('11111111-0000-0000-0000-000000000001');
  perform * from stale_drafts('11111111-0000-0000-0000-000000000001');
  perform * from sales_log('11111111-0000-0000-0000-000000000001', '2020-01-01', '2030-12-31');
  insert into meeting_notes (project_id, body) values ('77777777-0000-0000-0000-000000000001', 'Pavers arrive Tuesday');
  perform set_project_flags('77777777-0000-0000-0000-000000000001', true, 'Waiting on HOA', null);
  assert (select on_hold and hold_reason = 'Waiting on HOA' and hold_on = current_date from projects where id = '77777777-0000-0000-0000-000000000001'), 'on hold';
  assert (select flags from hq_jobs('11111111-0000-0000-0000-000000000001') where project_id = '77777777-0000-0000-0000-000000000001') is null, 'complete job not listed until ready';
  select * into r from hq_jobs('11111111-0000-0000-0000-000000000001') where status = 'sold';
  perform set_project_flags(r.project_id, true, 'Waiting on HOA', null);
  select * into r from hq_jobs('11111111-0000-0000-0000-000000000001') where project_id = r.project_id;
  assert r.flags = array['on_hold'], 'held job shows only on_hold: ' || r.flags::text;
  perform set_project_flags('77777777-0000-0000-0000-000000000001', false, null, true);
  assert exists (select 1 from tasks where source = 'closeout' and project_id = '77777777-0000-0000-0000-000000000001'), 'closeout task';
  v := ops_recap('11111111-0000-0000-0000-000000000001', current_date - 7);
  assert jsonb_array_length(v->'notes') = 1 and jsonb_array_length(v->'ready_to_close') >= 1, 'recap: ' || v::text;
  assert jsonb_array_length(v->'recipients') >= 1, 'recap recipients';
end $$;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000013';
do $$ declare n int; begin
  begin perform hq_summary('11111111-0000-0000-0000-000000000001'); assert false, 'salesperson must not see HQ';
  exception when raise_exception then null; end;
  assert (select count(*) from hq_jobs('11111111-0000-0000-0000-000000000001')) = 0, 'salesperson gets no HQ rows';
  assert not exists (select 1 from sales_report('11111111-0000-0000-0000-000000000001', '2020-01-01', '2030-12-31') where profile_id <> '22222222-0000-0000-0000-000000000013'),
    'salesperson sees only their own row';
end $$;
reset role;
reset request.jwt.claim.sub;
update projects set on_hold = false, ready_to_close = false, hold_reason = null, hold_on = null;
\echo 'HQ DASHBOARD CHECKS PASSED'

-- 35. California contract: document, readiness, client e-sign of the install contract, CO notices
reset request.jwt.claim.sub;
insert into clients (id, name, email) values ('55555555-0000-0000-0000-000000000035', 'Contract Client', 'cc@example.com');
insert into projects (id, company_id, client_id, name, salesperson_id, pm_id)
values ('77777777-0000-0000-0000-000000000035', '11111111-0000-0000-0000-000000000001', '55555555-0000-0000-0000-000000000035', 'Front yard',
        '22222222-0000-0000-0000-000000000013', '22222222-0000-0000-0000-000000000006');
insert into quotes (id, project_id, client_is_65_plus) values ('88888888-0000-0000-0000-000000000035', '77777777-0000-0000-0000-000000000035', true);
insert into payment_milestones (project_id, name, amount, sort, is_deposit, description) values
  ('77777777-0000-0000-0000-000000000035', 'Deposit', 50000, 0, true, null),
  ('77777777-0000-0000-0000-000000000035', 'Completion', 950000, 1, false, 'All sod and planting installed');
insert into quote_lines (quote_id, description, quantity, unit, unit_cost, unit_price, subcontractor_id)
values ('88888888-0000-0000-0000-000000000035', 'Sod', 5000, 'sqft', 100, 200, '33333333-0000-0000-0000-000000000001');
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000013';
do $$ declare v jsonb; n int; begin
  v := quote_contract('88888888-0000-0000-0000-000000000035');
  assert (v->>'contract_price')::bigint = 1000000 and v->>'cancel_days' = '5', 'price and 5-day cancel for 65+: ' || left(v::text, 300);
  assert v#>>'{salesperson,his}' = 'HIS 100002', 'HIS number on the contract';
  assert exists (select 1 from jsonb_array_elements(v->'notices') x where x->>'key' = 'subcontractor_disclaimer'), 'SB 517 disclaimer';
  assert exists (select 1 from jsonb_array_elements(v->'notices') x where x->>'title' = 'Five-Day Right to Cancel'), 'five-day heading';
  assert (v->>'all_verified')::boolean = false, 'wording starts unverified';
  assert not (select ok from contract_readiness('88888888-0000-0000-0000-000000000035') where key = 'dates'), 'dates missing';
  begin perform create_sign_request('quote', '88888888-0000-0000-0000-000000000035'); assert false, 'link without dates';
  exception when raise_exception then if sqlerrm not like 'Before the client can sign%' then raise; end if; end;
  update quotes set approx_start = current_date + 7, approx_completion = current_date + 21 where id = '88888888-0000-0000-0000-000000000035';
end $$;
create temp table q_tok as select create_sign_request('quote', '88888888-0000-0000-0000-000000000035') as token;
reset role;
grant select on q_tok to anon;
set role anon;
do $$ declare v jsonb; begin
  v := get_sign_request((select token from q_tok));
  assert v->>'type' = 'quote' and (v#>>'{contract,contract_price}')::bigint = 1000000, 'client sees the contract: ' || left(v::text, 200);
  assert v::text not like '%unit_cost%', 'no cost on the client contract';
  perform sign_document((select token from q_tok), 'Contract Client', true, 'test');
end $$;
reset role;
do $$ begin
  assert (select status from quotes where id = '88888888-0000-0000-0000-000000000035') = 'client_signed', 'client signed';
  assert exists (select 1 from tasks where source = 'contract_signed' and assignee_id = '22222222-0000-0000-0000-000000000013'), 'countersign task';
  assert (contract_document('88888888-0000-0000-0000-000000000035')->>'cancel_by')::date = add_business_days(current_date, 5), 'cancel-by date';
  assert (select contract_snapshot->>'signed_on' is not null from quotes where id = '88888888-0000-0000-0000-000000000035'), 'snapshot kept at signing';
end $$;
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000013';
do $$ begin
  perform mark_quote_sold('88888888-0000-0000-0000-000000000035');
  assert (select status from quotes where id = '88888888-0000-0000-0000-000000000035') = 'countersigned', 'countersigned after client e-sign';
end $$;
reset role;
reset request.jwt.claim.sub;
do $$ begin
  assert add_business_days('2026-12-04', 3) = '2026-12-09', 'Fri + 3 business days = Wed';
end $$;
\echo 'CONTRACT CHECKS PASSED'

-- Change order cutoff is 62% (default and every saved setting).
do $$ begin
  assert (select bool_and(co_tiers::text like '%0.62%' and co_tiers::text not like '%0.61%') from commission_settings), 'CO tiers use 62%';
end $$;
\echo 'CO CUTOFF CHECKS PASSED'

-- Bell Landscape ledger: only Zach and Tim.
insert into payouts (company_id, kind, payee_profile_id, amount, status, paid_at, check_number, note)
values ('11111111-0000-0000-0000-000000000001', 'pm_commission', '22222222-0000-0000-0000-000000000006', 123400, 'paid', now(), '5001', 'bell test');
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000006';
do $$ begin
  assert (select count(*) from my_bell_ledgers()) = 1, 'Zach sees his ledger';
  assert (select count(*) from bell_payments('22222222-0000-0000-0000-000000000006') where check_number = '5001') = 1, 'Zach sees his payments';
  insert into bell_ledger_entries (profile_id, kind, entry_date, amount, note) values ('22222222-0000-0000-0000-000000000006', 'bonus', current_date, 50000, 'Q4 bonus');
  perform set_bell_ledger('22222222-0000-0000-0000-000000000006', 600000, null, null, null);
  assert (select salary_cents from bell_ledgers where profile_id = '22222222-0000-0000-0000-000000000006') = 600000, 'Zach can set his salary';
end $$;
set request.jwt.claim.sub = 'aaaaaaaa-1111-1111-1111-111111111111';
do $$ begin
  assert (select count(*) from my_bell_ledgers()) = 1, 'Tim sees Zach''s ledger';
  assert (select count(*) from bell_ledger_entries) = 1, 'Tim sees the entries';
end $$;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000002';
do $$ declare ok boolean := false; begin
  assert (select count(*) from my_bell_ledgers()) = 0, 'Shamarie (admin) does not see it';
  assert (select count(*) from bell_ledgers) = 0 and (select count(*) from bell_ledger_entries) = 0, 'Shamarie reads nothing';
  begin perform bell_payments('22222222-0000-0000-0000-000000000006'); exception when others then ok := true; end;
  assert ok, 'Shamarie cannot call bell_payments';
  update bell_ledgers set salary_cents = 1;
end $$;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000013';
do $$ begin
  assert (select count(*) from my_bell_ledgers()) = 0, 'a salesperson does not see it';
end $$;
reset role;
reset request.jwt.claim.sub;
do $$ begin
  assert (select salary_cents from bell_ledgers where profile_id = '22222222-0000-0000-0000-000000000006') = 600000, 'Shamarie''s update did nothing';
end $$;
insert into bell_ledger_entries (profile_id, kind, entry_date, amount, note, company, check_number, source_key)
values ('22222222-0000-0000-0000-000000000006', 'commission', current_date, 16782, 'Kirwan · Start', 'FiveSTAR Landscape', '45872', 'jx-m1')
on conflict (profile_id, source_key) where source_key is not null do update set amount = excluded.amount;
insert into bell_ledger_entries (profile_id, kind, entry_date, amount, note, company, check_number, source_key)
values ('22222222-0000-0000-0000-000000000006', 'commission', current_date, 16800, 'Kirwan · Start', 'FiveSTAR Landscape', '45872', 'jx-m1')
on conflict (profile_id, source_key) where source_key is not null do update set amount = excluded.amount;
do $$ begin
  assert (select count(*) from bell_ledger_entries where source_key = 'jx-m1') = 1 and (select amount from bell_ledger_entries where source_key = 'jx-m1') = 16800, 'tracker re-import updates in place';
end $$;
delete from bell_ledger_entries; delete from payouts where note = 'bell test';
\echo 'BELL LEDGER CHECKS PASSED'

-- Per-person dashboards
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000013';   -- TJ, salesperson
do $$ declare ok boolean := false; begin
  assert (select role_key from my_dashboard()) = 'salesperson', 'TJ gets the salesperson default';
  assert (select 'call_list' = any(cards) from my_dashboard()), 'salesperson default has the call list';
  perform save_my_dashboard(array['my_tasks','my_sales']);
  assert (select cards from my_dashboard()) = array['my_tasks','my_sales'] and (select custom from my_dashboard()), 'TJ saves his own layout';
  assert (select count(*) from dashboard_layouts) = 1, 'TJ sees only his own layout';
  begin perform set_dashboard_default('salesperson', array['my_tasks']); exception when others then ok := true; end;
  assert ok, 'a salesperson cannot change role defaults';
end $$;
set request.jwt.claim.sub = 'aaaaaaaa-1111-1111-1111-111111111111';   -- Tim
do $$ begin
  assert (select role_key from my_dashboard()) = 'owner', 'Tim gets the owner default';
  assert (select count(*) from dashboard_layouts) = 0, 'Tim cannot read TJ''s layout';
  perform set_dashboard_default('salesperson', array['my_sales','call_list','my_tasks']);
end $$;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000013';
do $$ begin
  perform save_my_dashboard(null);
  assert (select cards from my_dashboard()) = array['my_sales','call_list','my_tasks'] and not (select custom from my_dashboard()), 'reset goes back to the role default Tim set';
end $$;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000002';   -- Shamarie
do $$ begin
  assert (select role_key from my_dashboard()) = 'office', 'Shamarie gets the office default';
end $$;
reset role;
reset request.jwt.claim.sub;
\echo 'DASHBOARD CHECKS PASSED'

-- Clients page: company_clients(company) is scoped to one company and to what the person may see.
insert into clients (id, name, phone, created_by) values
 ('55555555-0000-0000-0000-0000000000c1', 'LISTCHECK Capital Client', '555-0199', '22222222-0000-0000-0000-000000000009'),
 ('55555555-0000-0000-0000-0000000000c2', 'LISTCHECK Orphan Capital', null, '22222222-0000-0000-0000-000000000009');
insert into leads (id, company_id, client_id, source, salesperson_id) values
 ('56565656-0000-0000-0000-0000000000c1', '11111111-0000-0000-0000-000000000002', '55555555-0000-0000-0000-0000000000c1', 'Google', '22222222-0000-0000-0000-000000000009');
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000013';   -- TJ, FiveSTAR salesperson
do $$ begin
  assert (select count(*) from company_clients('11111111-0000-0000-0000-000000000001') where name = 'SAMPLE Jane Homeowner') = 1, 'TJ sees his own client';
  assert (select count(*) from company_clients('11111111-0000-0000-0000-000000000001') where name like 'LISTCHECK%') = 0, 'TJ does not see Erik''s clients';
  assert (select count(*) from company_clients('11111111-0000-0000-0000-000000000002')) = 0, 'TJ gets nothing for Capital (not a member)';
  assert (select (projects->0->>'contract')::bigint from company_clients('11111111-0000-0000-0000-000000000001') where name = 'SAMPLE Jane Homeowner') > 0, 'contract amount is there';
  assert (select quotes::text not like '%cost%' from company_clients('11111111-0000-0000-0000-000000000001') where name = 'SAMPLE Jane Homeowner'), 'quotes carry price, never cost';
end $$;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000009';   -- Erik, Capital salesperson
do $$ begin
  assert (select count(*) from company_clients('11111111-0000-0000-0000-000000000002') where name like 'LISTCHECK%') = 2, 'Erik sees his lead client and his new client';
  assert (select jsonb_array_length(leads) from company_clients('11111111-0000-0000-0000-000000000002') where name = 'LISTCHECK Capital Client') = 1, 'Erik sees his lead';
  assert (select count(*) from company_clients('11111111-0000-0000-0000-000000000002') where name = 'SAMPLE Jane Homeowner') = 0, 'Erik does not see TJ''s client';
  assert (select count(*) from company_clients('11111111-0000-0000-0000-000000000001')) = 0, 'Erik gets nothing for FiveSTAR';
end $$;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000002';   -- Shamarie, admin in both
do $$ begin
  assert (select count(*) from company_clients('11111111-0000-0000-0000-000000000001') where name = 'SAMPLE Jane Homeowner') = 1, 'office sees the FiveSTAR client under FiveSTAR';
  assert (select count(*) from company_clients('11111111-0000-0000-0000-000000000002') where name = 'SAMPLE Jane Homeowner') = 0, 'and not under Capital';
  assert (select count(*) from company_clients('11111111-0000-0000-0000-000000000001') where name like 'LISTCHECK%') = 0, 'Capital clients stay out of FiveSTAR';
  assert (select count(*) from company_clients('11111111-0000-0000-0000-000000000002') where name like 'LISTCHECK%') = 2, 'office sees Capital clients under Capital';
end $$;
reset role;
reset request.jwt.claim.sub;
set role anon;
do $$ declare ok boolean := false; begin
  begin perform company_clients('11111111-0000-0000-0000-000000000001'); exception when others then ok := true; end;
  assert ok, 'anon cannot call company_clients';
end $$;
reset role;
delete from leads where id = '56565656-0000-0000-0000-0000000000c1';
delete from clients where name like 'LISTCHECK%';
\echo 'LIST PAGE CHECKS PASSED'

-- Projects hub: estimates / designs boards and project notes
insert into clients (id, name, phone) values ('55555555-0000-0000-0000-0000000000a1', 'HUB Test Client', '555-0199');
insert into projects (id, company_id, client_id, name, status, salesperson_id) values
 ('77777777-0000-0000-0000-0000000000a1', '11111111-0000-0000-0000-000000000001', '55555555-0000-0000-0000-0000000000a1',
  'HUB Front yard', 'quoting', '22222222-0000-0000-0000-000000000011');   -- Ed Benner's job
insert into quotes (id, project_id, status, kind) values ('88888888-0000-0000-0000-0000000000a1', '77777777-0000-0000-0000-0000000000a1', 'draft', 'install');
insert into quote_lines (quote_id, description, quantity, unit, unit_cost, unit_price) values
 ('88888888-0000-0000-0000-0000000000a1', 'Pavers', 100, 'sqft', 1200, 2500);
insert into design_contracts (id, project_id, designer_id, price) values
 ('dddddddd-0000-0000-0000-0000000000a1', '77777777-0000-0000-0000-0000000000a1', '22222222-0000-0000-0000-000000000010', 300000);
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000013';   -- TJ, salesperson
do $$ declare ok boolean := false; begin
  assert (select count(*) from estimates_board('11111111-0000-0000-0000-000000000001')) >= 1, 'TJ sees his own estimates';
  assert not exists (select 1 from estimates_board('11111111-0000-0000-0000-000000000001') where salesperson_id is distinct from '22222222-0000-0000-0000-000000000013'),
    'TJ sees only his own estimates';
  assert not exists (select 1 from designs_board('11111111-0000-0000-0000-000000000001') where project_id = '77777777-0000-0000-0000-0000000000a1'), 'TJ cannot see Ed''s design';
  insert into project_notes (project_id, body) values ('77777777-0000-0000-0000-000000000001', 'Client wants a fire pit later');
  assert exists (select 1 from estimates_board('11111111-0000-0000-0000-000000000001') e
                  where e.project_id = '77777777-0000-0000-0000-000000000001' and e.notes::text like '%fire pit%'), 'TJ''s note shows on his estimate';
  begin insert into project_notes (project_id, body) values ('77777777-0000-0000-0000-0000000000a1', 'nosy'); exception when others then ok := true; end;
  assert ok, 'TJ cannot add notes to Ed''s project';
end $$;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000009';   -- Erik, Capital salesperson
do $$ begin
  assert (select count(*) from estimates_board('11111111-0000-0000-0000-000000000001')) = 0, 'Capital salesperson sees no FiveSTAR estimates';
end $$;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000010';   -- Paul, designer on the HUB design
do $$ begin
  assert (select count(*) from estimates_board('11111111-0000-0000-0000-000000000001')) = 0, 'designer sees no estimates';
  assert (select count(*) from designs_board('11111111-0000-0000-0000-000000000001')) = 1, 'designer sees only his own design';
  assert (select price from designs_board('11111111-0000-0000-0000-000000000001')) = 300000, 'design price';
  assert (select due_concept from designs_board('11111111-0000-0000-0000-000000000001')) = 150000, 'concept stage = 50%';
  assert (select phone from designs_board('11111111-0000-0000-0000-000000000001')) is null, 'designer does not get the private client phone';
  insert into project_notes (project_id, body) values ('77777777-0000-0000-0000-0000000000a1', 'Concept meeting moved to Friday');
  assert (select count(*) from project_notes) = 1, 'designer reads only notes on his design';
end $$;
set request.jwt.claim.sub = 'aaaaaaaa-1111-1111-1111-111111111111';   -- Tim
do $$ begin
  assert (select amount from estimates_board('11111111-0000-0000-0000-000000000001') where quote_id = '88888888-0000-0000-0000-0000000000a1') = 250000, 'Tim sees Ed''s estimate at price';
  assert exists (select 1 from estimates_board('11111111-0000-0000-0000-000000000001') where salesperson_id = '22222222-0000-0000-0000-000000000013'), 'Tim sees TJ''s estimates';
  assert (select phone from estimates_board('11111111-0000-0000-0000-000000000001') where quote_id = '88888888-0000-0000-0000-0000000000a1') = '555-0199', 'office sees the phone';
  assert (select designer from designs_board('11111111-0000-0000-0000-000000000001') where project_id = '77777777-0000-0000-0000-0000000000a1') = 'Paul Little', 'Tim sees the design';
  assert (select notes::text from designs_board('11111111-0000-0000-0000-000000000001') where project_id = '77777777-0000-0000-0000-0000000000a1') like '%Friday%', 'design notes show';
  assert (select count(*) from estimates_board('11111111-0000-0000-0000-000000000002') where project_id = '77777777-0000-0000-0000-0000000000a1') = 0, 'companies stay separate';
end $$;
set role anon;
do $$ declare ok boolean := false; begin
  begin perform estimates_board('11111111-0000-0000-0000-000000000001'); exception when others then ok := true; end;
  assert ok, 'anon cannot call estimates_board';
end $$;
reset role;
reset request.jwt.claim.sub;
delete from project_notes;
delete from design_contracts where id = 'dddddddd-0000-0000-0000-0000000000a1';
delete from projects where id = '77777777-0000-0000-0000-0000000000a1';
delete from clients where id = '55555555-0000-0000-0000-0000000000a1';
\echo 'PROJECTS HUB CHECKS PASSED'

-- Invoices are due when the work is completed (no 30-day terms)
do $$ declare c uuid; pr uuid; m uuid; v jsonb; begin
  select company_id, id into c, pr from projects where not imported order by created_at limit 1;
  insert into payment_milestones (project_id, name, amount, sort, status, completed_at)
    values (pr, 'Due test', 100000, 99, 'ready', now() - interval '2 days') returning id into m;
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-1111-1111-1111-111111111111', true);
  v := hq_summary(c);
  assert (v->>'invoices_past_due')::int >= 1, 'work done 2 days ago and unpaid is past due (even before invoicing)';
  assert (v->>'not_invoiced')::int >= 1, 'work done, not invoiced is counted';
  assert not v ? 'invoices_over_30', 'the 30-day count is gone';
  delete from payment_milestones where id = m;
end $$;
\echo 'INVOICE DUE CHECKS PASSED'

-- Tim's process map: design offers, designer payments, appointment confirm, final design, job walk invites,
-- warranty to the front office first, review request. Everything rolls back.
begin;
do $$ declare pr uuid; c uuid; o uuid; o2 uuid; dc uuid; ok boolean; n int; l uuid; begin
  select p.id, p.company_id into pr, c from projects p
   where not p.imported and p.company_id = '11111111-0000-0000-0000-000000000001' and p.completed_at is null and p.pm_id is not null
     and p.salesperson_id = '22222222-0000-0000-0000-000000000013'
     and exists (select 1 from quotes q where q.project_id = p.id and q.kind = 'install' and q.status = 'countersigned')
   limit 1;
  assert pr is not null, 'test project found';

  -- 1. TJ offers the design to Paul; Paul accepts; Tim and TJ are told
  perform set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000013', true);
  ok := false; begin perform offer_design_job(pr, '22222222-0000-0000-0000-000000000006'); exception when others then ok := true; end;
  assert ok, 'cannot offer a design job to someone who is not a designer';
  o := offer_design_job(pr, '22222222-0000-0000-0000-000000000010', 'Backyard, wants a fire pit');
  o2 := offer_design_job(pr, '22222222-0000-0000-0000-000000000014');
  assert exists (select 1 from tasks where source_key = 'design_offer:' || o and assignee_id = '22222222-0000-0000-0000-000000000010'), 'Paul gets the offer';
  assert exists (select 1 from designer_workload(c) where name = 'Paul Little' and open_offers = 1), 'workload shows the open offer';
  perform set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000014', true);
  ok := false; begin perform respond_design_offer(o, true); exception when others then ok := true; end;
  assert ok, 'only the designer it was offered to can answer';
  perform set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000010', true);
  assert (select count(*) from my_design_offers()) >= 1, 'Paul sees his open offer';
  perform respond_design_offer(o, true);
  assert (select status from design_offers where id = o) = 'accepted', 'accepted';
  assert (select status from design_offers where id = o2) = 'withdrawn', 'the other offer is withdrawn';
  assert exists (select 1 from tasks where source = 'design_assigned' and project_id = pr and assignee_id = 'aaaaaaaa-1111-1111-1111-111111111111'), 'Tim is told automatically';
  assert exists (select 1 from tasks where source_key = 'design_accepted:' || o and assignee_id = '22222222-0000-0000-0000-000000000013'), 'TJ is told';
  assert (select status from tasks where source_key = 'design_offer:' || o) = 'done', 'Paul''s offer task closes';
  perform set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000013', true);
  ok := false; begin perform offer_design_job(pr, '22222222-0000-0000-0000-000000000015'); exception when others then ok := true; end;
  assert ok, 'no new offers once a designer has accepted';

  -- 2. Paul records the design deposit he collected; another designer cannot
  select id into dc from design_contracts where project_id = pr;
  if dc is null then
    insert into design_contracts (project_id, designer_id, price) values (pr, '22222222-0000-0000-0000-000000000010', 300000) returning id into dc;
  end if;
  assert (select designer_id from design_contracts where id = dc) = '22222222-0000-0000-0000-000000000010', 'accepting sets the designer on the design contract';
  perform set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000010', true);
  perform record_design_payment(dc, 'deposit', 30000, 'check');
  assert exists (select 1 from client_payments where design_contract_id = dc and amount = 30000 and notes like 'Recorded by%'), 'designer records the payment';
  perform set_config('request.jwt.claim.sub', '22222222-0000-0000-0000-000000000014', true);
  ok := false; begin perform record_design_payment(dc, 'concept', 1000, 'check'); exception when others then ok := true; end;
  assert ok, 'another designer cannot record payments on it';

  -- 4. final design meeting booked -> TJ gets the take-off task
  update design_contracts set final_at = now() + interval '5 days' where id = dc;
  assert exists (select 1 from tasks where source = 'final_design' and project_id = pr and assignee_id = '22222222-0000-0000-0000-000000000013'), 'sales told to prepare the quote';

  -- 5. job walk date with a PM -> job walk tasks for the PM and sales
  update projects set job_walk_at = now() + interval '3 days' where id = pr;
  assert exists (select 1 from tasks t join projects p on p.id = t.project_id where t.source = 'job_walk_invite' and t.project_id = pr and t.assignee_id = p.pm_id), 'PM invited to the job walk';
  assert exists (select 1 from tasks where source = 'job_walk_invite' and project_id = pr and assignee_id = '22222222-0000-0000-0000-000000000013'), 'sales invited to the job walk';

  -- 6. warranty call: front office first, PM within 90 days
  insert into warranty_tickets (project_id, description, category) values (pr, 'Sprinkler head broken', 'underground');
  assert (select count(*) from tasks where source = 'warranty_intake' and project_id = pr
           and assignee_id in ('22222222-0000-0000-0000-000000000003', '22222222-0000-0000-0000-000000000004')) = 2, 'Andalina and Bailey get the warranty call';
  assert exists (select 1 from tasks t join projects p on p.id = t.project_id where t.source = 'warranty' and t.project_id = pr and t.assignee_id = p.pm_id), 'PM owns it within 90 days';

  -- 3. tomorrow's IC appointment -> confirm task for the salesperson
  insert into leads (company_id, source, salesperson_id, consult_at, status)
  values (c, 'Google', '22222222-0000-0000-0000-000000000013',
          (((now() at time zone 'America/Los_Angeles')::date + 1) + time '10:00') at time zone 'America/Los_Angeles', 'consult_booked') returning id into l;
  perform consult_reminders();
  assert exists (select 1 from tasks where source = 'consult_confirm' and source_key like 'consult_confirm:' || l || '%'), 'confirm-tomorrow task';
  n := consult_reminders();
  assert n = 0, 'confirm task is made once';

  -- 7. completion -> review request and follow-ups for the front office
  update projects set completed_at = now() where id = pr;
  assert (select count(*) from tasks where source = 'review' and project_id = pr) = 2, 'review request to Andalina and Bailey';
  assert exists (select 1 from tasks where source_key like 'followup30:' || pr || ':22222222-0000-0000-0000-000000000004'), '30-day call to the front office';
end $$;
rollback;
\echo 'PROCESS FLOW CHECKS PASSED'

-- Weekly Jobber sync: re-importing refreshes what changed in Jobber, only on imported projects. Rolls back.
begin;
do $$ declare b1 uuid := gen_random_uuid(); b2 uuid := gen_random_uuid(); co uuid := '11111111-0000-0000-0000-000000000001'; pr uuid; r jsonb; begin
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-1111-1111-1111-111111111111', true);
  insert into import_rows (batch, company_id, kind, row) values
    (b1, co, 'requests', '{"requestid":"R1","clientname":"Sync Test Client","phone":"916-555-0100","email":"sync@example.com","title":"Backyard","status":"new","createdat":"2026-11-02T18:00:00Z","clientid":"C1"}'),
    (b1, co, 'quotes',   '{"quotenumber":"9001","clientname":"Sync Test Client","title":"Sync Test - Backyard","status":"awaiting_response","total":12000,"createdat":"2026-11-03T18:00:00Z","sentat":"2026-11-03T18:05:00Z"}'),
    (b1, co, 'invoices', '{"invoicenumber":"77001","clientname":"Sync Test Client","subject":"Deposit","status":"awaiting_payment","total":1000,"issueddate":"2026-11-04T18:00:00Z"}');
  r := import_jobber(b1);
  assert (r->>'errors')::int = 0, 'first sync has no errors: ' || r::text;
  assert exists (select 1 from clients where name = 'Sync Test Client' and phone = '916-555-0100'), 'request creates the client with phone';
  select id into pr from projects where jobber_id = 'quote:9001';
  assert (select status from projects where id = pr) = 'quoting', 'quote still open';
  assert (select created_at from projects where id = pr) = timestamptz '2026-11-03 18:00:00+00', 'UTC timestamps kept';

  insert into import_rows (batch, company_id, kind, row) values
    (b2, co, 'requests', '{"requestid":"R1","clientname":"Sync Test Client","status":"converted","createdat":"2026-11-02T18:00:00Z"}'),
    (b2, co, 'quotes',   '{"quotenumber":"9001","clientname":"Sync Test Client","title":"Sync Test - Backyard","status":"approved","total":12500,"createdat":"2026-11-03T18:00:00Z","approvedat":"2026-11-10T18:00:00Z"}'),
    (b2, co, 'invoices', '{"invoicenumber":"77001","clientname":"Sync Test Client","subject":"Deposit","status":"paid","total":1000,"issueddate":"2026-11-04T18:00:00Z"}');
  r := import_jobber(b2);
  assert (r->>'errors')::int = 0, 'second sync has no errors: ' || r::text;
  assert (select count(*) from projects where jobber_id = 'quote:9001') = 1, 'no duplicate project';
  assert (select status from projects where id = pr) = 'sold', 'approved in Jobber -> sold';
  assert (select status from quotes where jobber_id = 'quote:9001') = 'countersigned', 'quote countersigned';
  assert (select sum(unit_price * quantity) from quote_lines l join quotes q on q.id = l.quote_id where q.jobber_id = 'quote:9001') = 1250000, 'price refreshed';
  assert (select status from payment_milestones where jobber_id = 'invoice:77001') = 'paid', 'invoice paid refreshed';
  assert (select status from leads where jobber_id = 'request:R1') in ('won', 'quoted'), 'lead moved on';
end $$;
rollback;
\echo 'JOBBER SYNC CHECKS PASSED'

-- Jobber sync: a job with no quote becomes its own project; its invoice then lands on it. Rolls back.
begin;
do $$ declare b uuid := gen_random_uuid(); co uuid := '11111111-0000-0000-0000-000000000001'; r jsonb; begin
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-1111-1111-1111-111111111111', true);
  insert into import_rows (batch, company_id, kind, row) values
    (b, co, 'jobs', '{"jobnumber":"13","clientname":"Old Job Client","title":"Old Job Client - Front yard - RD","status":"archived","total":8400,"createdat":"2025-04-01T17:00:00Z","completedat":"2025-05-01T17:00:00Z"}'),
    (b, co, 'jobs', '{"jobnumber":"14","clientname":"Old Job Client","title":"Old Job Client - Change Order 1"}'),
    (b, co, 'invoices', '{"invoicenumber":"15001","clientname":"Old Job Client","subject":"Final","status":"paid","total":8400,"issueddate":"2025-05-02T17:00:00Z"}');
  r := import_jobber(b);
  assert (select status from projects where jobber_id = 'job:13') = 'complete', 'job became a completed project';
  assert (select sum(l.unit_price) from quote_lines l join quotes q on q.id = l.quote_id where q.jobber_id = 'job:13') = 840000, 'job total is the contract';
  assert exists (select 1 from payment_milestones m join projects p on p.id = m.project_id where m.jobber_id = 'invoice:15001' and p.jobber_id = 'job:13'), 'invoice lands on it';
  assert (select count(*) from projects where jobber_id like 'job:%' and imported and client_id = (select client_id from projects where jobber_id = 'job:13')) = 1, 'change order job does not make a project';
end $$;
rollback;
\echo 'JOBBER JOB-ONLY CHECKS PASSED'

-- Jobber sync matching: differently spelled client names, jobs naming their quote, invoices listed on a job. Rolls back.
begin;
do $$ declare b uuid := gen_random_uuid(); co uuid := '11111111-0000-0000-0000-000000000001'; r jsonb; begin
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-1111-1111-1111-111111111111', true);
  insert into import_rows (batch, company_id, kind, row) values
    (b, co, 'quotes', '{"quote":"9301","clientname":"Renee  and Bruce Matchtest","title":"Matchtest - Backyard","status":"Converted","total$":"30000.00","createdat":"2026-01-05T12:00:00"}'),
    (b, co, 'quotes', '{"quote":"9302","clientname":"Renee & Bruce Matchtest","title":"Matchtest - Change Order Boulders","status":"Approved","total$":"900.00","createdat":"2026-02-01T12:00:00"}'),
    (b, co, 'jobs',   '{"job":"9303","quote":"9301","clientname":"Rene Matchtest","title":"Matchtest - Backyard - RD","invoices":"19001, 19002","createdat":"2026-01-10T12:00:00"}'),
    (b, co, 'invoices', '{"invoice":"19002","clientname":"R. Matchtest","subject":"For Services Rendered","status":"Paid","total$":"15000.00","issueddate":"2026-03-01T12:00:00"}');
  r := import_jobber(b);
  assert (r->>'errors')::int = 0, 'matching import has no errors: ' || r::text;
  assert exists (select 1 from change_orders c join projects p on p.id = c.project_id where c.jobber_id = 'quote:9302' and p.jobber_id = 'quote:9301'), 'CO finds the project by normalised name';
  assert (select status from projects where jobber_id = 'quote:9301') = 'in_progress', 'job finds its quote by number';
  assert exists (select 1 from payment_milestones m join projects p on p.id = m.project_id where m.jobber_id = 'invoice:19002' and p.jobber_id = 'quote:9301'), 'invoice follows its job';
  assert jclient(co, 'Somebody & Else Matchtest') is null, 'no loose match without a project';
end $$;
rollback;
\echo 'JOBBER MATCHING CHECKS PASSED'

-- Jobber sync: the two Jobber accounts reuse numbers; a Capital quote #9401 must not touch FiveSTAR's #9401. Rolls back.
begin;
do $$ declare b1 uuid := gen_random_uuid(); b2 uuid := gen_random_uuid(); fs uuid := '11111111-0000-0000-0000-000000000001';
  cap uuid := '11111111-0000-0000-0000-000000000002'; r jsonb; begin
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-1111-1111-1111-111111111111', true);
  insert into import_rows (batch, company_id, kind, row) values
    (b1, fs, 'quotes', '{"quote":"9401","clientname":"Five Keytest","title":"Five Keytest - Front","status":"Awaiting response","total$":"10000.00","createdat":"2026-03-01T12:00:00"}');
  r := import_jobber(b1);
  insert into import_rows (batch, company_id, kind, row) values
    (b2, cap, 'quotes', '{"quote":"9401","clientname":"Cap Keytest","title":"Cap Keytest - Back","status":"Approved","total$":"55000.00","createdat":"2026-03-02T12:00:00"}'),
    (b2, cap, 'invoices', '{"invoice":"9402","clientname":"Cap Keytest","subject":"Deposit","status":"Paid","total$":"1000.00","issueddate":"2026-03-03T12:00:00"}');
  r := import_jobber(b2);
  assert (r->>'errors')::int = 0, 'capital import has no errors: ' || r::text;
  assert (select status from projects where jobber_id = 'quote:9401') = 'quoting', 'FiveSTAR quote untouched';
  assert (select company_id from projects where jobber_id = 'quote:9401') = fs, 'plain key stays FiveSTAR';
  assert (select sum(l.unit_price) from quote_lines l join quotes q on q.id = l.quote_id where q.jobber_id = 'quote:9401') = 1000000, 'FiveSTAR price untouched';
  assert (select company_id from projects where jobber_id = 'capital:quote:9401') = cap, 'Capital gets its own project';
  assert exists (select 1 from payment_milestones where jobber_id = 'capital:invoice:9402'), 'Capital invoice key carries the company';
end $$;
rollback;
\echo 'JOBBER COMPANY KEY CHECKS PASSED'

-- Jobber line items replace the one-line placeholder once; sections, options, discount; contract total unchanged. Rolls back.
begin;
do $$ declare b uuid := gen_random_uuid(); b2 uuid := gen_random_uuid(); b3 uuid := gen_random_uuid(); b4 uuid := gen_random_uuid(); b5 uuid := gen_random_uuid(); co uuid := '11111111-0000-0000-0000-000000000001'; r jsonb; q uuid; begin
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-1111-1111-1111-111111111111', true);
  insert into import_rows (batch, company_id, kind, row) values
    (b, co, 'quotes', '{"quote":"9501","clientname":"Lines Test","title":"Lines Test - Backyard","status":"Converted","total$":"10450.00","createdat":"2026-04-01T12:00:00"}'),
    (b, co, 'quotes', '{"quote":"9502","clientname":"Lines Test","title":"Lines Test - Change Order 1","status":"Approved","total$":"600.00","createdat":"2026-05-01T12:00:00"}');
  r := import_jobber(b);
  insert into import_rows (batch, company_id, kind, row) values
    (b2, co, 'quote_lines', '{"quotenumber":"9501","total":10450,"lines":[
      {"name":"Hardscape","textOnly":true,"sortOrder":0},
      {"name":"Paver patio","description":"400 sq ft","quantity":400,"unitPrice":25,"sortOrder":1},
      {"name":"Lighting","textOnly":true,"sortOrder":2},
      {"name":"Path lights","quantity":3,"unitPrice":200,"sortOrder":3},
      {"name":"Fire pit","quantity":1,"unitPrice":2000,"optional":true,"sortOrder":4}]}'),
    (b2, co, 'quote_lines', '{"quotenumber":"9502","total":600,"lines":[{"name":"Boulders","quantity":3,"unitPrice":200}]}'),
    (b2, co, 'quote_lines', '{"quotenumber":"9999","total":5,"lines":[]}');
  r := import_jobber_lines(b2);
  assert (r->>'done')::int = 2 and (r->>'skipped')::int = 1, 'lines import: ' || r::text;
  select id into q from quotes where jobber_id = 'quote:9501';
  assert (select count(*) from quote_lines where quote_id = q and description like 'Jobber quote #%') = 0, 'placeholder removed';
  assert (select count(*) from quote_sections where quote_id = q) = 2, 'text-only lines become sections';
  assert (select s.name from quote_lines l join quote_sections s on s.id = l.section_id where l.quote_id = q and l.description like 'Path lights%') = 'Lighting', 'line in its section';
  assert (select option_selected from quote_lines where quote_id = q and description like 'Fire pit%') = false, 'option not in total stays unchosen';
  assert (select sum(round(quantity * unit_price)) from quote_lines where quote_id = q and (not is_option or option_selected)) = 1045000, 'contract total unchanged';
  assert exists (select 1 from quote_lines where quote_id = q and description like 'Discount / adjustment from Jobber%' and unit_price = -15000), 'difference kept as a discount line';
  assert (select count(*) from change_order_lines l join change_orders c on c.id = l.change_order_id where c.jobber_id = 'quote:9502' and l.description = 'Boulders') = 1, 'CO gets its lines';
  insert into import_rows (batch, company_id, kind, row) values (b3, co, 'quote_lines', '{"quotenumber":"9501","total":1,"lines":[{"name":"x","unitPrice":1}]}');
  r := import_jobber_lines(b3);
  assert (r->>'skipped')::int = 1, 'second run leaves the lines alone';
  -- Salesperson from the Jobber quote: fills an empty one, never overwrites, salesperson-only rows keep the lines.
  update projects set salesperson_id = null where id = (select project_id from quotes where id = q);
  insert into import_rows (batch, company_id, kind, row) values (b4, co, 'quote_lines', '{"quotenumber":"9501","salesperson":"Ed Benner"}');
  r := import_jobber_lines(b4);
  assert (r->>'salespeople_set')::int = 1 and (r->>'done')::int = 1, 'salesperson import: ' || r::text;
  assert (select pr.full_name from projects p join profiles pr on pr.id = p.salesperson_id where p.id = (select project_id from quotes where id = q)) = 'Ed Benner', 'salesperson set';
  assert (select count(*) from quote_lines where quote_id = q and description like 'Paver patio%') = 1, 'salesperson-only row keeps the lines';
  insert into import_rows (batch, company_id, kind, row) values (b5, co, 'quote_lines', '{"quotenumber":"9501","salesperson":"Ron Singh"}');
  r := import_jobber_lines(b5);
  assert (r->>'salespeople_set')::int = 0, 'existing salesperson is not overwritten';
end $$;
rollback;
\echo 'JOBBER LINE ITEM CHECKS PASSED'

-- Sub sign-off on change orders: rows follow the lines, the sub signs at cost, payment waits for it.
begin;
do $$ begin
  assert (select status from change_order_sub_signoffs where change_order_id = 'eeeeeeee-0000-0000-0000-000000000003'
          and subcontractor_id = '33333333-0000-0000-0000-000000000005') = 'sent', 'sign-off row made from the CO lines';
  assert exists (select 1 from unsigned_co_signoffs('77777777-0000-0000-0000-000000000001', '33333333-0000-0000-0000-000000000005') u where u.number = 3), 'CO 3 waits on the sub';
end $$;
-- West Coast is signed on the job; an approved payment is still held by the unsigned CO.
do $$ begin
  insert into payouts (company_id, project_id, kind, payee_sub_id, amount, status)
  values ('11111111-0000-0000-0000-000000000001', '77777777-0000-0000-0000-000000000001', 'sub_payment', '33333333-0000-0000-0000-000000000005', 60000, 'approved');
  raise exception 'paid with an unsigned CO';
exception when raise_exception then if sqlerrm not like 'The sub hasn''t signed off on CO 3%' then raise; end if;
end $$;
insert into payouts (id, company_id, project_id, kind, payee_sub_id, amount, status)
values ('ffffffff-0000-0000-0000-0000000000c5', '11111111-0000-0000-0000-000000000001', '77777777-0000-0000-0000-000000000001', 'sub_payment', '33333333-0000-0000-0000-000000000005', 60000, 'awaiting_office');
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000006'; -- Zachary, the job's PM
create temp table co_tok as select create_co_signoff_request('eeeeeeee-0000-0000-0000-000000000003', '33333333-0000-0000-0000-000000000005') as token;
grant all on co_tok to anon;
do $$ begin
  assert create_co_signoff_request('eeeeeeee-0000-0000-0000-000000000003', '33333333-0000-0000-0000-000000000005') = (select token from co_tok), 'open link reused';
  assert (select ok from payout_checklist('ffffffff-0000-0000-0000-0000000000c5') where check_name = 'Change orders signed by the sub') = false, 'checklist shows the CO';
  begin perform create_co_signoff_request('eeeeeeee-0000-0000-0000-000000000003', '33333333-0000-0000-0000-000000000001'); assert false, 'link for a sub with no work';
  exception when raise_exception then if sqlerrm not like 'Nothing for this sub%' then raise; end if; end;
end $$;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000010'; -- Paul, a designer: can't make the link
do $$ begin
  begin perform create_co_signoff_request('eeeeeeee-0000-0000-0000-000000000003', '33333333-0000-0000-0000-000000000005'); assert false, 'designer made a link';
  exception when raise_exception then if sqlerrm not like 'You can''t send%' then raise; end if; end;
end $$;
reset role;
set role anon;
do $$ declare v jsonb; begin
  v := get_sign_request((select token from co_tok));
  assert v->>'type' = 'co_signoff' and (v->>'number')::int = 3, 'sign-off page: ' || v::text;
  assert (v->>'total')::bigint = 60000, 'sub sees cost 40 x $15';
  assert v::text not like '%unit_price%' and v::text not like '%Jane%', 'no client price or client name';
  perform sign_document((select token from co_tok), 'Wes Coast', true, 'test');
end $$;
reset role;
do $$ begin
  assert (select status from change_order_sub_signoffs where change_order_id = 'eeeeeeee-0000-0000-0000-000000000003'
          and subcontractor_id = '33333333-0000-0000-0000-000000000005') = 'signed', 'signed off';
  assert exists (select 1 from signatures where document_type = 'co_signoff' and signer_name = 'Wes Coast'), 'audit row';
  update subcontractors set license_expires = null, insurance_gl_expires = null, insurance_wc_expires = current_date + 30 where id = '33333333-0000-0000-0000-000000000005';
  update payouts set status = 'approved' where id = 'ffffffff-0000-0000-0000-0000000000c5';
  -- changing that sub's lines needs a new sign-off; moving all of them to another sub drops the row
  update change_order_lines set quantity = 41 where change_order_id = 'eeeeeeee-0000-0000-0000-000000000003';
  assert (select status from change_order_sub_signoffs where change_order_id = 'eeeeeeee-0000-0000-0000-000000000003'
          and subcontractor_id = '33333333-0000-0000-0000-000000000005') = 'sent', 'edited lines reset the sign-off';
  update change_order_lines set subcontractor_id = '33333333-0000-0000-0000-000000000004' where change_order_id = 'eeeeeeee-0000-0000-0000-000000000003';
  assert not exists (select 1 from change_order_sub_signoffs where change_order_id = 'eeeeeeee-0000-0000-0000-000000000003'
          and subcontractor_id = '33333333-0000-0000-0000-000000000005'), 'no lines, no sign-off';
  assert exists (select 1 from change_order_sub_signoffs where change_order_id = 'eeeeeeee-0000-0000-0000-000000000003'
          and subcontractor_id = '33333333-0000-0000-0000-000000000004'), 'new sub gets one';
end $$;
rollback;
\echo 'SUB CO SIGN-OFF CHECKS PASSED'

-- Sub portal: one link per sub per company; address + PM, never the client; scope at cost; holds in plain words.
begin;
insert into punch_items (id, project_id, description, subcontractor_id) values
  ('abababab-0000-0000-0000-000000000001', '77777777-0000-0000-0000-000000000001', 'Reset two pavers by the gate', '33333333-0000-0000-0000-000000000005'),
  ('abababab-0000-0000-0000-000000000002', '77777777-0000-0000-0000-000000000001', 'Sod seam', '33333333-0000-0000-0000-000000000001');
insert into payouts (company_id, project_id, kind, payee_sub_id, sub_milestone_id, amount, status)
values ('11111111-0000-0000-0000-000000000001', '77777777-0000-0000-0000-000000000001', 'sub_payment', '33333333-0000-0000-0000-000000000005', 'dddddddd-0000-0000-0000-000000000001', 840000, 'awaiting_pm');
update properties set access_notes = 'Side gate code 1234' where id = '66666666-0000-0000-0000-000000000001';
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000010'; -- Paul, designer: no
do $$ begin
  begin perform create_sub_portal_link('33333333-0000-0000-0000-000000000005', '11111111-0000-0000-0000-000000000001'); assert false, 'designer shared a sub page';
  exception when raise_exception then if sqlerrm not like 'You can''t share%' then raise; end if; end;
end $$;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000006'; -- Zachary, PM on a job West Coast is on
create temp table sp_tok as select create_sub_portal_link('33333333-0000-0000-0000-000000000005', '11111111-0000-0000-0000-000000000001') as token;
grant all on sp_tok to anon;
do $$ begin
  assert create_sub_portal_link('33333333-0000-0000-0000-000000000005', '11111111-0000-0000-0000-000000000001') = (select token from sp_tok), 'link reused';
end $$;
reset role;
set role anon;
do $$ declare v jsonb; j jsonb; tok uuid := (select token from sp_tok); begin
  v := get_sub_portal(tok);
  assert v->>'sub' = 'West Coast Pavingstone', 'sub page: ' || left(v::text, 300);
  assert jsonb_array_length(v->'compliance') = 5, 'compliance list';
  select x into j from jsonb_array_elements(v->'jobs') x where x->>'street' = '123 Sample St';
  assert j is not null, 'job by address';
  assert j->>'access_notes' = 'Side gate code 1234' and j->>'pm' is not null, 'access notes and PM';
  assert (j#>>'{contract,total}')::bigint = 840000, 'scope at cost: ' || (j->'contract')::text;
  assert v::text not like '%unit_price%' and v::text not like '%Jane%' and v::text not like '%sample@example.com%', 'no client price, name or email';
  assert exists (select 1 from jsonb_array_elements(j->'change_orders') c where (c->>'number')::int = 3 and c->>'sign_token' is not null and not (c->>'signed')::boolean), 'CO 3 to sign, with a link';
  assert jsonb_array_length(j->'punch') = 1, 'only their punch items';
  assert exists (select 1 from jsonb_array_elements(v->'payments') p, jsonb_array_elements_text(p->'holds') h where h like '%change order 3%'), 'hold reason in plain words: ' || (v->'payments')::text;
  perform sub_portal_action(tok, 'punch_done', 'abababab-0000-0000-0000-000000000001');
  begin perform sub_portal_action(tok, 'punch_done', 'abababab-0000-0000-0000-000000000002'); assert false, 'closed another sub''s item';
  exception when raise_exception then if sqlerrm not like 'That item isn''t open%' then raise; end if; end;
  perform sub_portal_action(tok, 'message', '77777777-0000-0000-0000-000000000001', 'Pavers arrive Tuesday');
  perform sub_portal_action(tok, 'papers', null, 'New GL certificate');
  perform sub_portal_action(tok, 'language', null, 'es');
  -- the CO sign link from the page works and shows cost
  assert (get_sign_request((select (c->>'sign_token')::uuid from jsonb_array_elements(j->'change_orders') c where (c->>'number')::int = 3))->>'type') = 'co_signoff', 'sign link type';
end $$;
reset role;
do $$ begin
  assert (select sub_done_at from punch_items where id = 'abababab-0000-0000-0000-000000000001') is not null, 'sub marked it done';
  assert (select done_at from punch_items where id = 'abababab-0000-0000-0000-000000000001') is null, 'PM still confirms';
  assert exists (select 1 from tasks where assignee_id = '22222222-0000-0000-0000-000000000006' and source = 'sub_portal' and title like '%Reset two pavers%'), 'PM told to check';
  assert exists (select 1 from tasks where assignee_id = '22222222-0000-0000-0000-000000000006' and title like 'Message from West Coast%Pavers arrive%'), 'message to the PM';
  assert exists (select 1 from tasks where source = 'sub_portal' and title like '%new compliance papers%'), 'papers to the office';
  assert (select language from subcontractors where id = '33333333-0000-0000-0000-000000000005') = 'es', 'language saved';
end $$;
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000006';
select revoke_sub_portal_links('33333333-0000-0000-0000-000000000005', '11111111-0000-0000-0000-000000000001');
reset role;
set role anon;
do $$ begin
  assert (get_sub_portal((select token from sp_tok))->>'error') like '%not active%', 'revoked link refused';
end $$;
reset role;
rollback;
\echo 'SUB PORTAL CHECKS PASSED'

-- Client portal round 2: labelled / read-only links, preview doesn't count as opening, money strip numbers.
begin;
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000006'; -- Zachary (PM)
create temp table named_tok as select create_named_portal_link('77777777-0000-0000-0000-000000000001', 'Bob (lender)', true) as t;
grant all on named_tok to anon;
do $$ declare v jsonb; begin
  begin perform create_named_portal_link('77777777-0000-0000-0000-000000000001', '  '); assert false, 'link without a name';
  exception when raise_exception then if sqlerrm not like 'Who is this%' then raise; end if; end;
  v := get_client_portal((select t from named_tok), true);
  assert (v->>'preview')::boolean and (v->>'read_only')::boolean and v->>'label' = 'Bob (lender)', 'preview payload: ' || left(v::text, 200);
  assert (v ? 'invoiced') and (v ? 'pending_cos_total') and (v ? 'completion_sign_token'), 'money strip fields';
end $$;
reset role;
do $$ begin assert (select last_opened_at from portal_links where token = (select t from named_tok)) is null, 'staff preview is not the client opening it'; end $$;
set role anon;
do $$ begin
  assert not (get_client_portal((select t from named_tok))->>'preview')::boolean, 'anon can''t preview';
  begin perform portal_request((select t from named_tok), 'message', 'hi'); assert false, 'read-only link sent a request';
  exception when raise_exception then if sqlerrm not like '%viewing only%' then raise; end if; end;
end $$;
reset role;
do $$ begin assert (select last_opened_at from portal_links where token = (select t from named_tok)) is not null, 'client open recorded'; end $$;
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000006';
select revoke_portal_link((select t from named_tok));
reset role;
set role anon;
do $$ begin assert get_client_portal((select t from named_tok)) ? 'error', 'revoked one link'; end $$;
reset role;
rollback;
\echo 'CLIENT PORTAL V2 CHECKS PASSED'

-- Portal files: only photos the PM shares reach the client; sub uploads land in their own folder and tell the office.
begin;
insert into project_photos (id, project_id, storage_path, caption) values
  ('acacacac-0000-0000-0000-000000000001', '77777777-0000-0000-0000-000000000001', '77777777-0000-0000-0000-000000000001/photos/a.jpg', 'Patio done'),
  ('acacacac-0000-0000-0000-000000000002', '77777777-0000-0000-0000-000000000001', '77777777-0000-0000-0000-000000000001/photos/b.jpg', 'Messy day');
create temp table pf_tok as select create_portal_link_x from (select null::uuid as create_portal_link_x) x;
insert into portal_links (project_id) values ('77777777-0000-0000-0000-000000000001');
update pf_tok set create_portal_link_x = (select token from portal_links where project_id = '77777777-0000-0000-0000-000000000001' and revoked_at is null order by created_at desc limit 1);
grant all on pf_tok to anon;
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000010'; -- Paul, designer: can't share
do $$ begin
  begin perform set_photo_shared('acacacac-0000-0000-0000-000000000001', true); assert false, 'designer shared a photo';
  exception when raise_exception then if sqlerrm not like 'You can''t change%' then raise; end if; end;
end $$;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000006'; -- Zachary, the PM
select set_photo_shared('acacacac-0000-0000-0000-000000000001', true);
reset role;
do $$ declare t uuid := (select create_portal_link_x from pf_tok); begin
  assert (select count(*) from portal_shared_photos(t)) = 1 and (select caption from portal_shared_photos(t)) = 'Patio done', 'only the shared photo';
  assert (select count(*) from portal_shared_photos(gen_random_uuid())) = 0, 'bad token gets nothing';
  assert (get_client_portal(t)->>'photo_count')::int = 1, 'portal knows there are photos';
end $$;
insert into sub_portal_links (token, subcontractor_id, company_id) values ('adadadad-0000-0000-0000-000000000001', '33333333-0000-0000-0000-000000000005', '11111111-0000-0000-0000-000000000001');
do $$ begin
  assert sub_portal_whoami('adadadad-0000-0000-0000-000000000001') = '33333333-0000-0000-0000-000000000005', 'whoami';
  begin perform sub_portal_record_upload('adadadad-0000-0000-0000-000000000001', 'insurance_wc', '33333333-0000-0000-0000-000000000001/x.pdf', 'x.pdf'); assert false, 'wrote into another sub''s folder';
  exception when raise_exception then if sqlerrm not like 'Wrong file%' then raise; end if; end;
  perform sub_portal_record_upload('adadadad-0000-0000-0000-000000000001', 'insurance_wc', '33333333-0000-0000-0000-000000000005/1-insurance_wc.pdf', 'wc cert.pdf');
  assert exists (select 1 from sub_documents where subcontractor_id = '33333333-0000-0000-0000-000000000005' and kind = 'insurance_wc'), 'document recorded';
  assert exists (select 1 from tasks where source = 'sub_upload' and title like 'West Coast Pavingstone uploaded a workers'' comp certificate%'), 'office told';
end $$;
set role anon;
do $$ begin
  begin perform portal_shared_photos((select create_portal_link_x from pf_tok)); assert false, 'anon called a service function';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
\echo 'PORTAL FILES CHECKS PASSED'

-- Change orders belong to their job: Jobber CO quotes/jobs/invoices land on the parent project; strays merge. Rolls back.
begin;
do $$ declare b uuid := gen_random_uuid(); co uuid := '11111111-0000-0000-0000-000000000001'; r jsonb; parent uuid; v_cl uuid; stray uuid; q uuid; c uuid; begin
  assert jobber_is_co('Forrest, Diane - C/O1') and jobber_is_co('Diane Forrest - CO2') and jobber_is_co('Blake changeorder')
     and jobber_is_co('Condol c/o’s') and jobber_is_co('Eagle Curb - Change Orde CMU Upgrade') and jobber_is_co('Smith C.O. 3')
     and jobber_is_co('Lin tree changeorders') and jobber_is_co('Change Order #1'), 'change order titles';
  assert not jobber_is_co('Costco Backyard') and not jobber_is_co('Cole - Front Yard') and not jobber_is_co('Coyote Ridge') and not jobber_is_co(null), 'not change orders';
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-1111-1111-1111-111111111111', true);
  insert into import_rows (batch, company_id, kind, row) values
    (b, co, 'quotes', '{"quote":"9601","clientname":"Merge Test","title":"Merge Test - Backyard","status":"Converted","total$":"20000.00","createdat":"2026-04-01T12:00:00"}'),
    (b, co, 'quotes', '{"quote":"9605","clientname":"Merge Test","title":"Merge Test - Design Contract","status":"Converted","total$":"2000.00","createdat":"2026-04-10T12:00:00"}'),
    (b, co, 'quotes', '{"quote":"9602","clientname":"Merge Test","title":"Merge Test - C/O1","status":"Approved","total$":"900.00","createdat":"2026-05-01T12:00:00"}'),
    (b, co, 'quotes', '{"quote":"9603","clientname":"Merge Test","title":"Merge Test changeorder","status":"Approved","total$":"400.00","createdat":"2026-05-03T12:00:00"}'),
    (b, co, 'jobs', '{"job":"9611","quote":"9602","clientname":"Merge Test","title":"Merge Test - C/O1","invoices":"9621"}'),
    (b, co, 'jobs', '{"job":"9612","quote":"9605","clientname":"Merge Test","title":"Merge Test - Design Contract","invoices":"9622"}'),
    (b, co, 'invoices', '{"invoice":"9621","clientname":"Merge Test","subject":"CO 1","status":"Paid","total$":"900.00","issueddate":"2026-05-05T12:00:00"}'),
    (b, co, 'invoices', '{"invoice":"9622","clientname":"Merge Test","subject":"Design","status":"Paid","total$":"2000.00","issueddate":"2026-04-12T12:00:00"}');
  r := import_jobber(b);
  assert (r->>'errors')::int = 0, 'import: ' || r::text;
  select id, client_id into parent, v_cl from projects where jobber_id = 'quote:9601';
  assert not exists (select 1 from projects where jobber_id in ('quote:9602', 'quote:9603')), 'no project for a change order';
  assert (select count(*) from change_orders where project_id = parent and jobber_id in ('quote:9602', 'quote:9603')) = 2, 'both COs on the backyard job, not the design';
  assert (select project_id from payment_milestones where jobber_id = 'invoice:9621') = parent, 'CO invoice on the job';
  assert (select project_id from payment_milestones where jobber_id = 'invoice:9622') = (select id from projects where jobber_id = 'quote:9605'), 'design invoice stays on design';
  -- a stray from before (made as its own project) merges into the job
  insert into projects (company_id, client_id, name, status, sold_at, created_at, imported, jobber_id)
  values (co, v_cl, 'Merge Test - CO2', 'complete', '2026-04-20', '2026-04-20', true, 'quote:9604') returning id into stray;
  insert into quotes (project_id, kind, status, client_signed_at, created_at, jobber_id) values (stray, 'install', 'countersigned', '2026-04-20', '2026-04-20', 'quote:9604') returning id into q;
  insert into quote_lines (quote_id, description, quantity, unit, unit_cost, unit_price, sort) values (q, 'Extra bark', 10, 'yd', 3000, 7500, 0);
  insert into payment_milestones (project_id, name, amount, sort, status) values (stray, 'Final', 75000, 0, 'paid');
  insert into project_notes (project_id, body) values (stray, 'stray note');
  c := merge_co_project(stray);
  assert c is not null and not exists (select 1 from projects where id = stray), 'stray gone';
  assert (select project_id from change_orders where id = c) = parent and (select jobber_id from change_orders where id = c) = 'quote:9604', 'CO on parent with its Jobber key';
  assert (select status from change_orders where id = c) = 'client_signed', 'signed stays signed';
  assert (select sum(quantity * unit_price) from change_order_lines where change_order_id = c) = 75000, 'lines carried';
  assert exists (select 1 from payment_milestones where project_id = parent and name = 'Final'), 'milestone moved';
  assert exists (select 1 from project_notes where project_id = parent and body = 'stray note'), 'notes moved';
  assert (select array_agg(jobber_id order by number) from change_orders where project_id = parent) = array['quote:9604', 'quote:9602', 'quote:9603'], 'numbered by date';
  -- next sync of the same Jobber quote refreshes the change order, never re-creates the project
  insert into import_rows (batch, company_id, kind, row) values
    (gen_random_uuid(), co, 'quotes', '{"quote":"9604","clientname":"Merge Test","title":"Merge Test - CO2","status":"Approved","total$":"750.00","createdat":"2026-04-20T12:00:00"}');
  r := import_jobber((select batch from import_rows where row->>'quote' = '9604'));
  assert not exists (select 1 from projects where jobber_id = 'quote:9604'), 'sync keeps it a change order';
end $$;
set role authenticated;
set request.jwt.claim.sub = '22222222-0000-0000-0000-000000000006'; -- Zachary, a PM
do $$ begin
  begin perform merge_co_project((select id from projects limit 1)); assert false, 'PM merged a project';
  exception when raise_exception then if sqlerrm not like 'Only an admin%' then raise; end if; end;
end $$;
reset role;
rollback;
\echo 'JOBBER CHANGE ORDER MERGE CHECKS PASSED'

-- Change orders, round 2: placeholder job, job-only parent in the same batch, once a CO always a CO, explicit parent. Rolls back.
begin;
do $$ declare b uuid := gen_random_uuid(); b2 uuid := gen_random_uuid(); co uuid := '11111111-0000-0000-0000-000000000001'; r jsonb; v_cl uuid; stray uuid; parent uuid; q uuid; begin
  perform set_config('request.jwt.claim.sub', 'aaaaaaaa-1111-1111-1111-111111111111', true);
  insert into import_rows (batch, company_id, kind, row) values
    (b, co, 'quotes', '{"quote":"9701","clientname":"Placeholder Test","title":"Placeholder Test C/O1","status":"Converted","total$":"1200.00","createdat":"2026-07-28T00:00:00"}'),
    (b, co, 'quotes', '{"quote":"9702","clientname":"JobOnly Test","title":"JobOnly Test - C/O1","status":"Converted","total$":"2265.00","createdat":"2026-08-19T00:00:00"}'),
    (b, co, 'jobs', '{"job":"9711","clientname":"JobOnly Test","title":"JobOnly Test - Backyard","total$":"15715.00","createdat":"2026-05-29T00:00:00"}');
  r := import_jobber(b);
  assert (r->>'errors')::int = 0, 'import: ' || r::text || (select string_agg(message, '; ') from import_rows where batch = b and status = 'error');
  assert (select p.name from change_orders c join projects p on p.id = c.project_id where c.jobber_id = 'quote:9701') = 'Placeholder Test - job from before Jobber', 'placeholder job';
  assert (select p.jobber_id from change_orders c join projects p on p.id = c.project_id where c.jobber_id = 'quote:9702') = 'job:9711', 'CO on the job made straight in Jobber';
  -- explicit parent: an add-on project whose title doesn't say CO
  select id, client_id into parent, v_cl from projects where jobber_id = 'job:9711';
  insert into projects (company_id, client_id, name, status, created_at, imported, jobber_id)
  values (co, v_cl, 'Actual Plants minus Contract Plants', 'sold', '2026-09-01', true, 'quote:9703') returning id into stray;
  insert into quotes (project_id, kind, status, created_at, jobber_id) values (stray, 'install', 'countersigned', '2026-09-01', 'quote:9703') returning id into q;
  insert into quote_lines (quote_id, description, quantity, unit, unit_cost, unit_price, sort) values (q, 'Plants', 1, 'ls', 0, 150000, 0);
  q := merge_co_project(stray, parent);
  assert (select project_id from change_orders where id = q) = parent, 'explicit parent';
  insert into import_rows (batch, company_id, kind, row) values
    (b2, co, 'quotes', '{"quote":"9703","clientname":"JobOnly Test","title":"Actual Plants minus Contract Plants","status":"Converted","total$":"1500.00","createdat":"2026-09-01T00:00:00"}');
  r := import_jobber(b2);
  assert not exists (select 1 from projects where jobber_id = 'quote:9703'), 'once a change order, always a change order';
  begin perform merge_co_project(parent, parent); assert false, 'merged into itself';
  exception when raise_exception then if sqlerrm not like 'Pick a job%' then raise; end if; end;
end $$;
rollback;
\echo 'JOBBER CHANGE ORDER PARENT CHECKS PASSED'
