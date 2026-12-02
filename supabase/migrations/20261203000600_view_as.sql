-- "View as": an admin can act as any team member to see and test exactly what they see.
-- Every access rule asks public.uid() instead of auth.uid(); uid() returns the person being viewed as
-- while an admin's view-as session is active (expires after 8 hours), otherwise the real login.

create table view_as (
  admin_id   uuid primary key,
  target_id  uuid not null references profiles(id) on update cascade on delete cascade,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '8 hours'
);
alter table view_as enable row level security;  -- no policies: only the functions below touch it

create table view_as_log (
  id bigserial primary key, admin_id uuid not null, target_id uuid, action text not null, at timestamptz not null default now()
);
alter table view_as_log enable row level security;

create or replace function public.uid() returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select v.target_id from view_as v where v.admin_id = auth.uid() and v.expires_at > now()),
    auth.uid())
$$;
grant execute on function public.uid() to authenticated, anon;

-- What the app should treat as "me".
create or replace function public.effective_uid() returns uuid
language sql stable security definer set search_path = public as $$ select public.uid() $$;
grant execute on function public.effective_uid() to authenticated;

create or replace function public.start_view_as(p_target uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from memberships where profile_id = auth.uid() and role = 'admin') then
    raise exception 'Only admins can view as someone else';
  end if;
  if p_target = auth.uid() then delete from view_as where admin_id = auth.uid(); return; end if;
  insert into view_as (admin_id, target_id) values (auth.uid(), p_target)
  on conflict (admin_id) do update set target_id = excluded.target_id, started_at = now(), expires_at = now() + interval '8 hours';
  insert into view_as_log (admin_id, target_id, action) values (auth.uid(), p_target, 'start');
end $$;

create or replace function public.stop_view_as() returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from view_as where admin_id = auth.uid();
  insert into view_as_log (admin_id, action) values (auth.uid(), 'stop');
end $$;

revoke execute on function public.start_view_as(uuid) from public, anon;
revoke execute on function public.stop_view_as() from public, anon;
grant execute on function public.start_view_as(uuid) to authenticated;
grant execute on function public.stop_view_as() to authenticated;

-- Rewrite every access rule and function to use public.uid().
do $$
declare r record; v_sql text; v_roles text;
begin
  for r in select * from pg_policies where schemaname = 'public'
           and (coalesce(qual, '') like '%auth.uid()%' or coalesce(with_check, '') like '%auth.uid()%') loop
    select string_agg(quote_ident(x), ', ') into v_roles from unnest(r.roles) x;
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
    v_sql := format('create policy %I on public.%I as %s for %s to %s', r.policyname, r.tablename, r.permissive, r.cmd, v_roles);
    if r.qual is not null then v_sql := v_sql || format(' using (%s)', replace(r.qual, 'auth.uid()', 'public.uid()')); end if;
    if r.with_check is not null then v_sql := v_sql || format(' with check (%s)', replace(r.with_check, 'auth.uid()', 'public.uid()')); end if;
    execute v_sql;
  end loop;

  for r in select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prokind = 'f' and p.proname not in ('uid', 'effective_uid', 'start_view_as', 'stop_view_as')
             and pg_get_functiondef(p.oid) like '%auth.uid()%' loop
    execute replace(pg_get_functiondef(r.oid), 'auth.uid()', 'public.uid()');
  end loop;
end $$;
