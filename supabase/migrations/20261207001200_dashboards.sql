-- Per-person Home dashboards built from cards (the old HQ dashboard pieces, sales, tasks, payouts...).
-- Each person starts from their role's default card list; they can add, remove and reorder cards (dashboard_layouts).
-- Admins set the default list for each role (dashboard_defaults). Which cards a person may actually see is still decided
-- by the data behind each card (RLS / sees_company_numbers), and the app hides cards a role can't use.

create table if not exists dashboard_defaults (
  role_key   text primary key check (role_key in ('owner','office','pm','salesperson','designer','default')),
  cards      text[] not null,
  updated_by uuid references profiles(id) default public.uid(),
  updated_at timestamptz not null default now()
);
create table if not exists dashboard_layouts (
  profile_id uuid primary key references profiles(id) on delete cascade,
  cards      text[] not null,
  updated_at timestamptz not null default now()
);

alter table dashboard_defaults enable row level security;
alter table dashboard_layouts enable row level security;
drop policy if exists dashboard_defaults_read on dashboard_defaults;
drop policy if exists dashboard_defaults_write on dashboard_defaults;
drop policy if exists dashboard_layouts_own on dashboard_layouts;
create policy dashboard_defaults_read on dashboard_defaults for select using (public.uid() is not null);
create policy dashboard_defaults_write on dashboard_defaults for all using (public.is_admin()) with check (public.is_admin());
create policy dashboard_layouts_own on dashboard_layouts for all using (profile_id = public.uid()) with check (profile_id = public.uid());
grant select, insert, update, delete on dashboard_defaults, dashboard_layouts to authenticated;

-- The caller's role key for picking a default: the owner (Tim) first, then office, PM, salesperson, designer.
create or replace function public.dashboard_role_key() returns text
language sql stable security definer set search_path = public as $$
  select case
    when public.is_owner() then 'owner'
    when exists (select 1 from memberships m where m.profile_id = public.uid() and m.role = 'owner_overview') then 'owner'
    when exists (select 1 from memberships m where m.profile_id = public.uid() and m.role in ('admin','office_support','receptionist')) then 'office'
    when exists (select 1 from memberships m where m.profile_id = public.uid() and m.role = 'pm') then 'pm'
    when exists (select 1 from memberships m where m.profile_id = public.uid() and m.role = 'salesperson') then 'salesperson'
    when exists (select 1 from memberships m where m.profile_id = public.uid() and m.role = 'designer') then 'designer'
    else 'default' end;
$$;

-- What the caller's Home shows: their own layout, else their role's default, else the built-in default.
create or replace function public.my_dashboard() returns table (cards text[], role_key text, custom boolean)
language sql stable security definer set search_path = public as $$
  with k as (select public.dashboard_role_key() as role_key)
  select coalesce(l.cards, d.cards, dd.cards, array['waiting','my_tasks','my_jobs']), k.role_key, l.cards is not null
    from k
    left join dashboard_layouts l on l.profile_id = public.uid()
    left join dashboard_defaults d on d.role_key = k.role_key
    left join dashboard_defaults dd on dd.role_key = 'default';
$$;

create or replace function public.save_my_dashboard(p_cards text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.uid() is null then raise exception 'Sign in first'; end if;
  if p_cards is null then
    delete from dashboard_layouts where profile_id = public.uid();   -- back to the role default
  else
    insert into dashboard_layouts (profile_id, cards) values (public.uid(), p_cards)
      on conflict (profile_id) do update set cards = excluded.cards, updated_at = now();
  end if;
end $$;

create or replace function public.set_dashboard_default(p_role text, p_cards text[]) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only admins set role dashboards'; end if;
  insert into dashboard_defaults (role_key, cards) values (p_role, p_cards)
    on conflict (role_key) do update set cards = excluded.cards, updated_by = public.uid(), updated_at = now();
end $$;

revoke all on function public.dashboard_role_key(), public.my_dashboard(), public.save_my_dashboard(text[]),
  public.set_dashboard_default(text, text[]) from public, anon;
grant execute on function public.dashboard_role_key(), public.my_dashboard(), public.save_my_dashboard(text[]),
  public.set_dashboard_default(text, text[]) to authenticated;

insert into dashboard_defaults (role_key, cards) values
  ('owner',       array['company_numbers','job_flags','waiting','my_tasks','sales_team','co_review']),
  ('office',      array['company_numbers','payouts_waiting','waiting','my_tasks','invoices_due','job_flags']),
  ('pm',          array['balance','waiting','my_tasks','my_jobs','co_review','payouts_waiting','my_commissions']),
  ('salesperson', array['my_sales','call_list','my_tasks','stale_drafts','my_jobs','my_commissions']),
  ('designer',    array['my_tasks','my_jobs','my_commissions']),
  ('default',     array['waiting','my_tasks','my_jobs'])
on conflict (role_key) do nothing;
