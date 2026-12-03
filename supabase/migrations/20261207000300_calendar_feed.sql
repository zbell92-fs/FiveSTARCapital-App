-- Calendar subscription feed (Zoho Calendar, iPhone, Google): a private link per person.
-- GET https://<project>.supabase.co/rest/v1/rpc/calendar_feed?p_token=<token>&apikey=<publishable key>
-- The feed has the person's consultations, job walks and (for PMs) the schedule of their jobs, for both companies.
-- Client names and towns only: no prices, costs or phone numbers.

create table if not exists calendar_tokens (
  profile_id uuid primary key references profiles(id) on update cascade on delete cascade,
  token      uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now()
);
alter table calendar_tokens enable row level security;
drop policy if exists calendar_tokens_own on calendar_tokens;
create policy calendar_tokens_own on calendar_tokens for select using (profile_id = public.uid());
grant select on calendar_tokens to authenticated;

-- Get (or make, or with p_new replace) my calendar link token.
create or replace function public.my_calendar_token(p_new boolean default false) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if public.uid() is null or not is_staff() then raise exception 'Sign in first'; end if;
  if p_new then delete from calendar_tokens where profile_id = public.uid(); end if;
  insert into calendar_tokens (profile_id) values (public.uid()) on conflict (profile_id) do nothing;
  select token into v from calendar_tokens where profile_id = public.uid();
  return v;
end $$;
revoke execute on function public.my_calendar_token(boolean) from public, anon;
grant execute on function public.my_calendar_token(boolean) to authenticated;

-- PostgREST picks a function's response type from its return domain. "*/*" answers any Accept header
-- (calendar apps send */*); the Content-Type is then set explicitly to text/calendar.
do $$ begin
  if not exists (select 1 from pg_type where typname = '*/*') then
    create domain "*/*" as bytea;
  end if;
end $$;
drop function if exists public.calendar_feed(uuid);

create or replace function public.ics_escape(t text) returns text
language sql immutable as $$
  select replace(replace(replace(replace(coalesce(t, ''), '\', '\\'), ';', '\;'), ',', '\,'), E'\n', '\n')
$$;

create or replace function public.calendar_feed(p_token uuid) returns "*/*"
language plpgsql volatile security definer set search_path = public as $$
declare v_who uuid; v_name text; r record; v text; nl text := E'\r\n';
  fmt_ts text := 'YYYYMMDD"T"HH24MISS"Z"';
begin
  perform set_config('response.headers',
    '[{"Content-Type": "text/calendar; charset=utf-8"}, {"Content-Disposition": "inline; filename=fivestar-capital.ics"}, {"Cache-Control": "max-age=900"}]', true);
  select t.profile_id, p.full_name into v_who, v_name from calendar_tokens t join profiles p on p.id = t.profile_id and p.active
   where t.token = p_token;
  v := 'BEGIN:VCALENDAR' || nl || 'VERSION:2.0' || nl || 'PRODID:-//FiveSTAR Capital//App//EN' || nl || 'CALSCALE:GREGORIAN' || nl ||
       'METHOD:PUBLISH' || nl || 'X-WR-CALNAME:' || ics_escape(coalesce('FiveSTAR & Capital · ' || v_name, 'Calendar link not active')) || nl ||
       'X-WR-TIMEZONE:America/Los_Angeles' || nl || 'REFRESH-INTERVAL;VALUE=DURATION:PT1H' || nl || 'X-PUBLISHED-TTL:PT1H' || nl;
  if v_who is null then return convert_to(v || 'END:VCALENDAR' || nl, 'UTF8')::"*/*"; end if;

  for r in
    -- Consultations (leads) booked for me
    select 'lead-' || l.id as uid, l.consult_at as starts, l.consult_at + interval '1 hour' as ends, null::date as day_start, null::date as day_end,
           format('Consultation: %s (%s)', coalesce(c.name, l.client_name, 'New lead'), cm.display_name) as summary,
           coalesce(l.address, '') as location, coalesce(l.services_wanted, '') as descr, l.created_at as stamp
      from leads l join companies cm on cm.id = l.company_id left join clients c on c.id = l.client_id
     where l.salesperson_id = v_who and l.consult_at > now() - interval '60 days' and l.status not in ('lost')
    union all
    -- Job walks on jobs I sell or manage
    select 'walk-' || p.id, p.job_walk_at, p.job_walk_at + interval '1 hour', null, null,
           format('Job walk: %s · %s (%s)', c.name, p.name, cm.display_name),
           concat_ws(', ', pp.street, pp.city), '', p.created_at
      from projects p join clients c on c.id = p.client_id join companies cm on cm.id = p.company_id left join properties pp on pp.id = p.property_id
     where v_who in (p.salesperson_id, p.pm_id) and p.job_walk_at > now() - interval '60 days'
    union all
    -- Schedule of the jobs I manage (all-day items)
    select 'sched-' || s.id, null, null, s.start_date, coalesce(s.end_date, s.start_date),
           format('%s%s: %s (%s)', case when s.done_at is not null then '✓ ' else '' end, s.name, c.name, cm.display_name),
           concat_ws(', ', pp.street, pp.city), p.name, p.created_at
      from schedule_items s join projects p on p.id = s.project_id join clients c on c.id = p.client_id
      join companies cm on cm.id = p.company_id left join properties pp on pp.id = p.property_id
     where p.pm_id = v_who and s.start_date is not null and coalesce(s.end_date, s.start_date) > current_date - 60
       and p.status not in ('cancelled')
  loop
    v := v || 'BEGIN:VEVENT' || nl || 'UID:' || r.uid || '@fivestarcapital' || nl ||
         'DTSTAMP:' || to_char(coalesce(r.stamp, now()) at time zone 'UTC', fmt_ts) || nl ||
         case when r.starts is not null
           then 'DTSTART:' || to_char(r.starts at time zone 'UTC', fmt_ts) || nl || 'DTEND:' || to_char(r.ends at time zone 'UTC', fmt_ts) || nl
           else 'DTSTART;VALUE=DATE:' || to_char(r.day_start, 'YYYYMMDD') || nl || 'DTEND;VALUE=DATE:' || to_char(r.day_end + 1, 'YYYYMMDD') || nl end ||
         'SUMMARY:' || ics_escape(r.summary) || nl ||
         case when r.location <> '' then 'LOCATION:' || ics_escape(r.location) || nl else '' end ||
         case when r.descr <> '' then 'DESCRIPTION:' || ics_escape(left(r.descr, 500)) || nl else '' end ||
         'END:VEVENT' || nl;
  end loop;
  return convert_to(v || 'END:VCALENDAR' || nl, 'UTF8')::"*/*";
end $$;
revoke execute on function public.calendar_feed(uuid) from public;
grant execute on function public.calendar_feed(uuid) to anon, authenticated;
