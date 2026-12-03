-- Lead intake from outside the app: the company's website request form (/request/<company>) and the AI receptionist.
-- One anon-callable function, submit_request. The website form is rate limited per IP; the receptionist passes the
-- company's secret intake key (admins see and rotate it) and is not limited the same way.
-- Repeat clients (same phone or email) go back to their previous salesperson at that company; others get the round robin.

create table if not exists intake_keys (
  company_id uuid primary key references companies(id) on delete cascade,
  key        uuid not null default gen_random_uuid(),
  rotated_at timestamptz not null default now()
);
alter table intake_keys enable row level security;
create policy intake_keys_admin on intake_keys for select using (is_admin());
grant select on intake_keys to authenticated;
insert into intake_keys (company_id) select id from companies on conflict do nothing;

create or replace function public.rotate_intake_key(p_company uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare v uuid := gen_random_uuid();
begin
  if not is_admin() then raise exception 'Only an admin can change the intake key'; end if;
  insert into intake_keys (company_id, key) values (p_company, v)
  on conflict (company_id) do update set key = v, rotated_at = now();
  return v;
end $$;
revoke execute on function public.rotate_intake_key(uuid) from public, anon;
grant execute on function public.rotate_intake_key(uuid) to authenticated;

alter table leads add column if not exists intake_ip inet;
alter table leads add column if not exists intake_via text check (intake_via in ('website', 'receptionist'));

-- Company info for the public request page (name, phone, colors only).
create or replace function public.get_request_page(p_company text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when c.id is null then jsonb_build_object('error', 'Unknown company')
    else jsonb_build_object('company', c.display_name, 'slug', c.slug, 'phone', c.phone, 'cslb_license', c.cslb_license) end
  from (select 1) x left join companies c on c.slug = lower(p_company);
$$;

create or replace function public.submit_request(p_company text, p jsonb, p_key uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c record; v_ip inet; v_name text; v_phone text; v_email text; v_digits text; v_sales uuid; v_lead uuid; v_via text; v_who uuid;
begin
  select * into c from companies where slug = lower(p_company);
  if not found then raise exception 'Unknown company'; end if;
  if coalesce(p->>'website', '') <> '' then return jsonb_build_object('ok', true); end if; -- honeypot: bots fill hidden fields

  v_via := case when p_key is not null and exists (select 1 from intake_keys k where k.company_id = c.id and k.key = p_key)
                then 'receptionist' else 'website' end;
  if p_key is not null and v_via = 'website' then raise exception 'Invalid intake key'; end if;

  begin
    v_ip := nullif(split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1), '')::inet;
  exception when others then v_ip := null; end;
  if v_via = 'website' then
    if v_ip is not null and (select count(*) from leads where intake_ip = v_ip and created_at > now() - interval '1 hour') >= 3 then
      raise exception 'Thanks! We already have your request. Please call us if it''s urgent.';
    end if;
    if (select count(*) from leads where company_id = c.id and intake_via = 'website' and created_at > now() - interval '1 day') >= 100 then
      raise exception 'We''re getting a lot of requests right now. Please call us.';
    end if;
  end if;

  v_name := left(trim(coalesce(p->>'name', '')), 120);
  v_phone := left(trim(coalesce(p->>'phone', '')), 40);
  v_email := left(lower(trim(coalesce(p->>'email', ''))), 200);
  if length(v_name) < 2 then raise exception 'Please enter your name.'; end if;
  if v_phone = '' and v_email = '' then raise exception 'Please enter a phone number or email so we can reach you.'; end if;
  if v_email <> '' and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'That email doesn''t look right.'; end if;
  v_digits := right(regexp_replace(v_phone, '\D', '', 'g'), 10);

  -- Repeat client at THIS company: back to their previous salesperson (the companies compete, so never across companies).
  select coalesce(pr.salesperson_id, l.salesperson_id) into v_sales
    from clients cl
    left join projects pr on pr.client_id = cl.id and pr.company_id = c.id
    left join leads l on l.client_id = cl.id and l.company_id = c.id
   where ((v_email <> '' and lower(cl.email) = v_email)
       or (length(v_digits) = 10 and right(regexp_replace(coalesce(cl.phone, ''), '\D', '', 'g'), 10) = v_digits))
     and coalesce(pr.salesperson_id, l.salesperson_id) is not null
     and exists (select 1 from profiles x where x.id = coalesce(pr.salesperson_id, l.salesperson_id) and x.active)
   order by coalesce(pr.created_at, l.created_at) desc limit 1;
  if v_sales is null then
    select l.salesperson_id into v_sales from leads l join profiles x on x.id = l.salesperson_id and x.active
     where l.company_id = c.id and l.salesperson_id is not null
       and ((v_email <> '' and lower(l.email) = v_email)
         or (length(v_digits) = 10 and right(regexp_replace(coalesce(l.phone, ''), '\D', '', 'g'), 10) = v_digits))
     order by l.created_at desc limit 1;
  end if;
  v_sales := coalesce(v_sales, suggest_salesperson(c.id));

  insert into leads (company_id, client_name, phone, email, address, services_wanted, budget, source, channel, notes,
                     salesperson_id, status, intake_ip, intake_via)
  values (c.id, v_name, nullif(v_phone, ''), nullif(v_email, ''), nullif(left(trim(coalesce(p->>'address', '')), 300), ''),
          nullif(left(trim(coalesce(p->>'services', '')), 2000), ''),
          case when coalesce(p->>'budget', '') ~ '^\d+(\.\d+)?$' then round((p->>'budget')::numeric * 100)::bigint end,
          coalesce(nullif(left(trim(coalesce(p->>'source', '')), 60), ''), case when v_via = 'website' then 'Company website' else 'Other' end),
          case when v_via = 'website' then 'Website form' else 'AI receptionist' end,
          nullif(left(trim(coalesce(p->>'notes', '')), 2000), ''),
          v_sales, 'new', v_ip, v_via)
  returning id into v_lead;

  -- Tell the salesperson right away; the 24-business-hour lead alert still backs this up.
  if v_sales is not null then
    insert into tasks (company_id, title, assignee_id, due_date, source, source_key)
    values (c.id, format('New %s request: %s%s — call them', case when v_via = 'website' then 'website' else 'receptionist' end, v_name,
                         coalesce(' (' || nullif(v_phone, '') || ')', '')),
            v_sales, current_date, 'intake', format('intake:%s', v_lead));
  else
    for v_who in select * from office_task_recipients() loop
      insert into tasks (company_id, title, assignee_id, due_date, source, source_key)
      values (c.id, format('New request with no salesperson available: %s', v_name), v_who, current_date, 'intake', format('intake:%s:%s', v_lead, v_who));
    end loop;
  end if;
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.submit_request(text, jsonb, uuid) from public;
grant execute on function public.submit_request(text, jsonb, uuid) to anon, authenticated;
revoke execute on function public.get_request_page(text) from public;
grant execute on function public.get_request_page(text) to anon, authenticated;
