-- Bell Landscape payback ledger (Zachary Bell). Bell Landscape pays Zach's salary and car payment; his Capital and FiveSTAR
-- commissions pay it back quarterly; what he's ahead at quarter end is his quarterly bonus. The math is in packages/core/src/bell.ts.
-- PRIVATE: only the person the ledger belongs to and the owner (profiles.receives_owner_tasks = Tim) can see or change it.
-- Not other admins, not office support, not View as (public.uid() is the effective user, so an admin viewing as Zach still
-- can't open it unless they are Tim).

create table if not exists bell_ledgers (
  profile_id   uuid primary key references profiles(id),
  salary_cents bigint not null default 500000 check (salary_cents >= 0),   -- per month
  car_cents    bigint not null default 50000  check (car_cents >= 0),      -- per month
  start_date   date   not null default '2026-10-01',
  excluded     uuid[] not null default '{}',                               -- payouts unticked ("doesn't count toward Bell")
  updated_at   timestamptz not null default now()
);
create table if not exists bell_ledger_entries (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references bell_ledgers(profile_id) on delete cascade,
  kind        text not null check (kind in ('bonus','adjust')),  -- bonus check paid to him / correction (+ paid back, - extra paid to him)
  entry_date  date not null,
  amount      bigint not null,
  note        text,
  created_by  uuid references profiles(id) default public.uid(),
  created_at  timestamptz not null default now()
);
create index if not exists bell_ledger_entries_profile on bell_ledger_entries (profile_id, entry_date);

create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = public.uid() and receives_owner_tasks and active);
$$;
create or replace function public.can_see_bell(p_profile uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from bell_ledgers b where b.profile_id = p_profile)
     and (p_profile = public.uid() or public.is_owner());
$$;

alter table bell_ledgers enable row level security;
alter table bell_ledger_entries enable row level security;
drop policy if exists bell_ledgers_read on bell_ledgers;
drop policy if exists bell_ledgers_update on bell_ledgers;
drop policy if exists bell_ledgers_insert on bell_ledgers;
drop policy if exists bell_entries_rw on bell_ledger_entries;
create policy bell_ledgers_read   on bell_ledgers for select using (profile_id = public.uid() or public.is_owner());
create policy bell_ledgers_update on bell_ledgers for update using (profile_id = public.uid() or public.is_owner())
  with check (profile_id = public.uid() or public.is_owner());
create policy bell_ledgers_insert on bell_ledgers for insert with check (public.is_owner());
create policy bell_entries_rw on bell_ledger_entries for all using (public.can_see_bell(profile_id)) with check (public.can_see_bell(profile_id));
grant select, insert, update on bell_ledgers to authenticated;
grant select, insert, update, delete on bell_ledger_entries to authenticated;

-- Ledgers the caller may open (drives the nav entry).
create or replace function public.my_bell_ledgers() returns table (profile_id uuid, full_name text)
language sql stable security definer set search_path = public as $$
  select b.profile_id, p.full_name from bell_ledgers b join profiles p on p.id = b.profile_id
   where b.profile_id = public.uid() or public.is_owner()
   order by p.full_name;
$$;

-- His commission payments (both companies): paid ones with the date he marked them received (else the paid date),
-- plus what is earned but not paid yet ("owed now"). Sub payments never appear (payee is a profile).
create or replace function public.bell_payments(p_profile uuid)
returns table (id uuid, paid_on date, label text, company text, amount bigint, check_number text, status text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_see_bell(p_profile) then raise exception 'Only % and the owner can see this ledger', (select full_name from profiles where id = p_profile); end if;
  return query
    select po.id, (coalesce(po.received_at, po.paid_at) at time zone 'America/Los_Angeles')::date,
           coalesce(pr.name, '') || case when pr.name is null then '' else ' · ' end || replace(po.kind::text, '_', ' '),
           c.display_name, po.amount, po.check_number, po.status::text
      from payouts po join companies c on c.id = po.company_id left join projects pr on pr.id = po.project_id
     where po.payee_profile_id = p_profile and po.status in ('paid','awaiting_pm','awaiting_office','approved');
end $$;

create or replace function public.set_bell_ledger(p_profile uuid, p_salary bigint, p_car bigint, p_start date, p_excluded uuid[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.can_see_bell(p_profile) then raise exception 'Not allowed'; end if;
  update bell_ledgers set salary_cents = coalesce(p_salary, salary_cents), car_cents = coalesce(p_car, car_cents),
         start_date = coalesce(p_start, start_date), excluded = coalesce(p_excluded, excluded), updated_at = now()
   where profile_id = p_profile;
end $$;

revoke all on function public.is_owner(), public.can_see_bell(uuid), public.my_bell_ledgers(), public.bell_payments(uuid),
  public.set_bell_ledger(uuid, bigint, bigint, date, uuid[]) from public, anon;
grant execute on function public.is_owner(), public.can_see_bell(uuid), public.my_bell_ledgers(), public.bell_payments(uuid),
  public.set_bell_ledger(uuid, bigint, bigint, date, uuid[]) to authenticated;

-- Zachary Bell gets the ledger (the only one).
insert into bell_ledgers (profile_id) select id from profiles where full_name in ('Zachary Bell', 'Zach Bell') on conflict do nothing;
