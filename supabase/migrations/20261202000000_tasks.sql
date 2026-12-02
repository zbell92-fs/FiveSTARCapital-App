-- Tasks: things a person needs to do, assigned by someone or created automatically by the system.

create table tasks (
  id          uuid primary key default gen_random_uuid(),
  company_id  uuid references companies(id),
  project_id  uuid references projects(id) on delete cascade,
  title       text not null check (length(trim(title)) > 0),
  notes       text,
  assignee_id uuid not null references profiles(id) on update cascade,
  created_by  uuid references profiles(id) on update cascade,
  due_date    date,
  status      text not null default 'open' check (status in ('open','done')),
  source      text not null default 'manual',      -- manual, or the rule that created it (e.g. co_flagged)
  source_key  text unique,                         -- stops an automatic task from being created twice
  done_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index on tasks (assignee_id, status);

alter table tasks enable row level security;

-- You see tasks assigned to you or that you created; admins see all.
create policy tasks_read on tasks for select
  using (assignee_id = auth.uid() or created_by = auth.uid() or is_admin());
-- Staff can create tasks for anyone; they're recorded as the creator.
create policy tasks_insert on tasks for insert
  with check (is_staff() and created_by = auth.uid());
-- The assignee, the creator or an admin can update (e.g. tick it off) or delete.
create policy tasks_update on tasks for update
  using (assignee_id = auth.uid() or created_by = auth.uid() or is_admin())
  with check (assignee_id = auth.uid() or created_by = auth.uid() or is_admin());
create policy tasks_delete on tasks for delete
  using (created_by = auth.uid() or is_admin());

grant select, insert, update, delete on tasks to authenticated;

-- Automatic task: a flagged change order (over 61% cost, or absorbed) asks every admin to review it.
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
           m.profile_id, new.sold_by, current_date + 2, 'co_flagged', format('co_flagged:%s:%s', new.id, m.profile_id)
    from (select distinct profile_id from memberships where role = 'admin' and company_id = p.company_id) m
    on conflict (source_key) do nothing;
  end if;
  -- Reviewing the change order closes those tasks.
  if new.owner_reviewed_at is not null then
    update tasks set status = 'done', done_at = now()
     where source = 'co_flagged' and source_key like format('co_flagged:%s:%%', new.id) and status = 'open';
  end if;
  return new;
end $$;

revoke execute on function public.task_for_flagged_co() from public, anon, authenticated;

create trigger change_orders_flag_task after insert or update on change_orders
  for each row execute function public.task_for_flagged_co();
