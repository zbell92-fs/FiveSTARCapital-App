-- Owner hand-offs (assign PM & sub, flagged change order reviews, warranty after 90 days) go to the
-- person(s) marked receives_owner_tasks (Tim, the GM), not every admin. Shamarie keeps payout approvals.

alter table profiles add column if not exists receives_owner_tasks boolean not null default false;

-- Who gets owner hand-offs for a company: the flagged people with a role there; if nobody is flagged, all admins.
create or replace function public.owner_task_recipients(p_company uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  with flagged as (
    select distinct p.id from profiles p join memberships m on m.profile_id = p.id
     where p.receives_owner_tasks and p.active and m.company_id = p_company
  )
  select id from flagged
  union all
  select distinct m.profile_id from memberships m
   where m.role = 'admin' and m.company_id = p_company and not exists (select 1 from flagged);
$$;
revoke execute on function public.owner_task_recipients(uuid) from public, anon, authenticated;

create or replace function public.task_for_flagged_co() returns trigger
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  if new.owner_flagged and new.owner_reviewed_at is null and new.status <> 'draft'
     and (tg_op = 'INSERT' or not old.owner_flagged or old.status = 'draft') then
    select pr.company_id, c.name as client into p
      from projects pr join clients c on c.id = pr.client_id where pr.id = new.project_id;
    insert into tasks (company_id, project_id, title, assignee_id, created_by, due_date, source, source_key)
    select p.company_id, new.project_id,
           format('Review flagged change order %s: %s (%s)', new.number, new.title, p.client),
           r, new.sold_by, current_date + 2, 'co_flagged', format('co_flagged:%s:%s', new.id, r)
      from owner_task_recipients(p.company_id) r
    on conflict (source_key) do nothing;
  end if;
  if new.owner_reviewed_at is not null then
    update tasks set status = 'done', done_at = now()
     where source = 'co_flagged' and source_key like format('co_flagged:%s:%%', new.id) and status = 'open';
  end if;
  return new;
end $$;

create or replace function public.on_job_walk_set() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_client text;
begin
  if new.job_walk_at is not null and (old.job_walk_at is null or old.job_walk_at <> new.job_walk_at) then
    update tasks set status = 'done', done_at = now() where source_key = format('job_walk:%s', new.id) and status = 'open';
    update projects set status = 'job_walk' where id = new.id and status = 'sold';
    if new.pm_id is null then
      select name into v_client from clients where id = new.client_id;
      insert into tasks (company_id, project_id, title, assignee_id, created_by, due_date, source, source_key)
      select new.company_id, new.id,
             format('Assign the PM and sub for %s (job walk %s)', v_client, to_char(new.job_walk_at at time zone 'America/Los_Angeles', 'Mon DD')),
             r, auth.uid(), (new.job_walk_at at time zone 'America/Los_Angeles')::date - 1, 'assign_pm',
             format('assign_pm:%s:%s', new.id, r)
        from owner_task_recipients(new.company_id) r
      on conflict (source_key) do nothing;
    end if;
  end if;
  if new.pm_id is not null and old.pm_id is null then
    update tasks set status = 'done', done_at = now() where source = 'assign_pm' and project_id = new.id and status = 'open';
  end if;
  return new;
end $$;

create or replace function public.on_warranty_ticket() returns trigger
language plpgsql security definer set search_path = public as $$
declare p record; v_title text;
begin
  select pr.*, c.name as client into p from projects pr join clients c on c.id = pr.client_id where pr.id = new.project_id;
  v_title := format('Warranty (%s): %s at %s', new.category, left(new.description, 80), p.client);
  if p.pm_id is not null and (p.completed_at is null or new.created_at <= p.completed_at + interval '90 days') then
    insert into tasks (company_id, project_id, title, assignee_id, created_by, due_date, source, source_key)
    values (p.company_id, p.id, v_title, p.pm_id, auth.uid(), current_date + 2, 'warranty', format('warranty:%s', new.id));
  else
    insert into tasks (company_id, project_id, title, assignee_id, created_by, due_date, source, source_key)
    select p.company_id, p.id, v_title, r, auth.uid(), current_date + 2, 'warranty', format('warranty:%s:%s', new.id, r)
      from owner_task_recipients(p.company_id) r;
  end if;
  return new;
end $$;

-- Tim (GM) receives owner hand-offs. Any open ones already given to other admins are closed.
update profiles set receives_owner_tasks = true where full_name = 'Tim Bell';
update tasks t set status = 'done', done_at = now()
 where t.status = 'open' and t.source in ('co_flagged', 'assign_pm', 'warranty')
   and not exists (select 1 from profiles p where p.id = t.assignee_id and p.receives_owner_tasks)
   and exists (select 1 from profiles p where p.receives_owner_tasks)
   and t.assignee_id in (select profile_id from memberships where role = 'admin');
