-- Scheduling and field work.

create table schedule_items (
  id               uuid primary key default gen_random_uuid(),
  project_id       uuid not null references projects(id) on delete cascade,
  name             text not null,
  trade            text,
  subcontractor_id uuid references subcontractors(id),
  start_date       date not null,
  end_date         date not null check (end_date >= start_date),
  sort             int not null default 0,
  sub_confirmed_at timestamptz,
  done_at          timestamptz,
  created_at       timestamptz not null default now()
);
create index on schedule_items (project_id, sort);
alter table schedule_items enable row level security;
create policy schedule_read on schedule_items for select using (can_see_project(project_id));
create policy schedule_write on schedule_items for all using (can_edit_project(project_id)) with check (can_edit_project(project_id));
grant select, insert, update, delete on schedule_items to authenticated;

-- Job walk booked: close the salesperson's "set job walk date" task and ask admins to assign the PM and sub.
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
             m.profile_id, auth.uid(), (new.job_walk_at at time zone 'America/Los_Angeles')::date - 1, 'assign_pm',
             format('assign_pm:%s:%s', new.id, m.profile_id)
        from (select distinct profile_id from memberships where role = 'admin' and company_id = new.company_id) m
      on conflict (source_key) do nothing;
    end if;
  end if;
  if new.pm_id is not null and old.pm_id is null then
    update tasks set status = 'done', done_at = now() where source = 'assign_pm' and project_id = new.id and status = 'open';
  end if;
  return new;
end $$;
revoke execute on function public.on_job_walk_set() from public, anon, authenticated;
create trigger projects_job_walk after update on projects for each row execute function public.on_job_walk_set();

-- New warranty ticket: route to the PM within 90 days of completion, otherwise to the GM/admins.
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
    select p.company_id, p.id, v_title, m.profile_id, auth.uid(), current_date + 2, 'warranty', format('warranty:%s:%s', new.id, m.profile_id)
      from (select distinct profile_id from memberships where role = 'admin' and company_id = p.company_id) m;
  end if;
  return new;
end $$;
revoke execute on function public.on_warranty_ticket() from public, anon, authenticated;
create trigger warranty_ticket_task after insert on warranty_tickets for each row execute function public.on_warranty_ticket();

-- An issue flagged in the field becomes a task for the PM.
create or replace function public.on_issue() returns trigger
language plpgsql security definer set search_path = public as $$
declare p record;
begin
  select pr.*, c.name as client into p from projects pr join clients c on c.id = pr.client_id where pr.id = new.project_id;
  if p.pm_id is not null then
    insert into tasks (company_id, project_id, title, assignee_id, created_by, due_date, source, source_key)
    values (p.company_id, p.id, format('Issue at %s: %s', p.client, left(new.description, 90)), p.pm_id, auth.uid(),
            current_date + 1, 'issue', format('issue:%s', new.id));
  end if;
  return new;
end $$;
revoke execute on function public.on_issue() from public, anon, authenticated;
create trigger issue_task after insert on issues for each row execute function public.on_issue();
