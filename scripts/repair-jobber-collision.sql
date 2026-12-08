-- One-off repair (Dec 8 2026) after the first Capital Jobber load, which ran before jobber_ids carried the company
-- (migration 20261207002100). Capital's quote/job numbers matched FiveSTAR's, so the Capital load refreshed FiveSTAR
-- records with the same number. Run once, as the owner, then reload FiveSTAR from its own Jobber data and Capital again:
--   1. this file (renames Capital's records to 'capital:' keys; resets the touched FiveSTAR fields to their pre-import state)
--   2. scripts/jobber-load.py <ref> fivestar <FiveSTAR files>   (puts back FiveSTAR's own values; status only moves forward)
--   3. scripts/jobber-load.py <ref> capital <Capital files>
begin;
select set_config('app.importing', 'on', true);

create temp table cap_nums on commit drop as
select distinct i.kind, coalesce(i.row ->> 'quote', i.row ->> 'quotenumber', i.row ->> 'job', i.row ->> 'jobnumber') n
  from import_rows i join companies c on c.id = i.company_id
 where c.slug = 'capital' and i.kind in ('quotes', 'jobs');

-- 1. Capital's own records get the company prefix (only rows on Capital projects / leads).
update quotes q set jobber_id = 'capital:' || q.jobber_id from projects p, companies c
 where p.id = q.project_id and c.id = p.company_id and c.slug = 'capital' and q.jobber_id is not null and q.jobber_id not like 'capital:%';
update change_orders x set jobber_id = 'capital:' || x.jobber_id from projects p, companies c
 where p.id = x.project_id and c.id = p.company_id and c.slug = 'capital' and x.jobber_id is not null and x.jobber_id not like 'capital:%';
update payment_milestones x set jobber_id = 'capital:' || x.jobber_id from projects p, companies c
 where p.id = x.project_id and c.id = p.company_id and c.slug = 'capital' and x.jobber_id is not null and x.jobber_id not like 'capital:%';
update client_payments x set jobber_id = 'capital:' || x.jobber_id from projects p, companies c
 where p.id = x.project_id and c.id = p.company_id and c.slug = 'capital' and x.jobber_id is not null and x.jobber_id not like 'capital:%';
update projects p set jobber_id = 'capital:' || p.jobber_id from companies c
 where c.id = p.company_id and c.slug = 'capital' and p.jobber_id is not null and p.jobber_id not like 'capital:%';
update leads l set jobber_id = 'capital:' || l.jobber_id from companies c
 where c.id = l.company_id and c.slug = 'capital' and l.jobber_id is not null and l.jobber_id not like 'capital:%';
-- Clients the Capital load created: linked to Capital and to nothing at FiveSTAR.
update clients k set jobber_id = 'capital:' || k.jobber_id
 where k.jobber_id like 'client:%'
   and (exists (select 1 from projects p join companies c on c.id = p.company_id where p.client_id = k.id and c.slug = 'capital')
        or exists (select 1 from leads l join companies c on c.id = l.company_id where l.client_id = k.id and c.slug = 'capital'))
   and not exists (select 1 from projects p join companies c on c.id = p.company_id where p.client_id = k.id and c.slug = 'fivestar')
   and not exists (select 1 from leads l join companies c on c.id = l.company_id where l.client_id = k.id and c.slug = 'fivestar');

-- 2. FiveSTAR records that share a number with a Capital quote/job: reset what the Capital load could have moved,
--    so the FiveSTAR reload (same code, FiveSTAR's own rows) sets it again exactly as before.
create temp table fs_proj on commit drop as
select p.id, p.jobber_id from projects p join companies c on c.id = p.company_id
 where c.slug = 'fivestar' and p.imported
   and (p.jobber_id in (select 'quote:' || n from cap_nums where kind = 'quotes')
        or p.jobber_id in (select 'job:' || n from cap_nums where kind = 'jobs'));

update projects p set status = 'quoting', sold_at = null
  from fs_proj f where f.id = p.id and f.jobber_id like 'quote:%' and p.status in ('sold', 'cancelled');
update projects p set sold_at = null
  from fs_proj f where f.id = p.id and f.jobber_id like 'quote:%' and p.status = 'quoting';
update projects p set status = 'sold', completed_at = null, start_date = null
  from fs_proj f where f.id = p.id and f.jobber_id like 'job:%' and p.status in ('in_progress', 'complete');
update quotes q set status = 'draft', sent_at = null, client_signed_at = null
  from fs_proj f where f.id = q.project_id and q.jobber_id = f.jobber_id;
update change_orders x set status = 'sent', client_signed_at = null
  from projects p join companies c on c.id = p.company_id
 where p.id = x.project_id and c.slug = 'fivestar' and p.imported
   and x.jobber_id in (select 'quote:' || n from cap_nums where kind = 'quotes');
update leads l set status = 'quoted'
  from fs_proj f where l.project_id = f.id and l.status = 'won';

select (select count(*) from fs_proj) fivestar_projects_reset,
       (select count(*) from projects p join companies c on c.id = p.company_id where c.slug = 'capital' and p.jobber_id like 'capital:%') capital_projects_renamed;
commit;
