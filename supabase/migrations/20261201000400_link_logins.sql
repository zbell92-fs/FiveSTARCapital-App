-- Logins: team members are set up as profiles first (by an admin, with their email).
-- When they create their login, the login is linked to that profile automatically.
-- Signups from email addresses that aren't on the team are refused.

-- 1. Let a profile's id change to the login's id, carrying every reference with it.
do $$ declare c record; begin
  for c in
    select con.conname, cl.relname as tbl, att.attname as col
    from pg_constraint con
    join pg_class cl on cl.oid = con.conrelid
    join pg_namespace n on n.oid = cl.relnamespace
    join pg_attribute att on att.attrelid = con.conrelid and att.attnum = con.conkey[1]
    where con.contype = 'f' and con.confrelid = 'public.profiles'::regclass and n.nspname = 'public'
  loop
    execute format('alter table public.%I drop constraint %I', c.tbl, c.conname);
    execute format('alter table public.%I add constraint %I foreign key (%I) references public.profiles(id) on update cascade %s',
      c.tbl, c.conname, c.col, case when c.tbl in ('memberships','commission_settings') then 'on delete cascade' else '' end);
  end loop;
end $$;

-- 2. On signup, link to the matching profile or refuse.
create or replace function public.link_login_to_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set id = new.id where lower(email) = lower(new.email) and id <> new.id;
  if not found and not exists (select 1 from public.profiles where id = new.id) then
    raise exception 'This email is not on the FiveSTAR / Capital team list. Ask the office to add you first.';
  end if;
  return new;
end $$;

revoke execute on function public.link_login_to_profile() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.link_login_to_profile();
