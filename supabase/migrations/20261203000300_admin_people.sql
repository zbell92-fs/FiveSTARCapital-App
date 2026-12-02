-- Admins add people (with their email) before they create a login; the login links to the profile by email.
alter table profiles alter column id set default gen_random_uuid();

-- Subcontractors whose license or insurance expires within 30 days (or already has): shown as warnings.
create or replace view subcontractor_compliance_alerts with (security_invoker = true) as
select s.id, s.company_name,
       case when least(s.license_expires, s.insurance_gl_expires, s.insurance_wc_expires) < current_date then 'expired' else 'expiring' end as level,
       least(s.license_expires, s.insurance_gl_expires, s.insurance_wc_expires) as first_expiry
  from subcontractors s
 where s.active and least(s.license_expires, s.insurance_gl_expires, s.insurance_wc_expires) < current_date + 30;
grant select on subcontractor_compliance_alerts to authenticated;
