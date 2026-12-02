-- Each person's email at each company. Outgoing emails for a job use the job's company:
-- From = the company's sending address, Reply-To = this person's address at that company.
create table company_emails (
  profile_id uuid not null references profiles(id) on update cascade on delete cascade,
  company_id uuid not null references companies(id) on delete cascade,
  email      text not null check (email like '%@%'),
  primary key (profile_id, company_id)
);
alter table company_emails enable row level security;
create policy company_emails_read on company_emails for select using (is_staff());
create policy company_emails_admin on company_emails for all using (is_admin()) with check (is_admin());
grant select, insert, update, delete on company_emails to authenticated;

-- The company's own sending address (e.g. office@capitallandscape.com) and texting number.
alter table companies add column if not exists send_from_email text;
alter table companies add column if not exists sms_number text;
update companies set send_from_email = 'office@capitallandscape.com' where slug = 'capital' and send_from_email is null;

-- Who an email about a project should come from / reply to.
create or replace function public.reply_to_for(p_profile uuid, p_project uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select ce.email from company_emails ce join projects pr on pr.company_id = ce.company_id where ce.profile_id = p_profile and pr.id = p_project),
    (select c.send_from_email from companies c join projects pr on pr.company_id = c.id where pr.id = p_project),
    (select email from profiles where id = p_profile))
$$;
grant execute on function public.reply_to_for(uuid, uuid) to authenticated;
