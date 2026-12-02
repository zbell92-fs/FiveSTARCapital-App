-- Leads: intake, round-robin salesperson, consultation task, conversion to a project, quote follow-ups.

alter table leads add column if not exists notes text;
alter table leads add column if not exists client_name text;
alter table leads add column if not exists phone text;
alter table leads add column if not exists email text;
alter table leads add column if not exists address text;
alter table leads add column if not exists lost_reason text;
alter table leads add column if not exists project_id uuid references projects(id) on delete set null;

-- Who takes round-robin leads (Tim and Mark sell but are out of the rotation by default).
alter table profiles add column if not exists in_round_robin boolean not null default true;
update profiles set in_round_robin = false where full_name in ('Tim Bell', 'Mark Chester');

-- Round robin: the company's active salesperson in the rotation who was assigned a lead longest ago (never = first).
create or replace function public.suggest_salesperson(p_company uuid) returns uuid
language sql stable security definer set search_path = public as $$
  select m.profile_id
    from memberships m join profiles p on p.id = m.profile_id
   where m.company_id = p_company and m.role = 'salesperson' and p.active and p.in_round_robin
   order by (select max(l.created_at) from leads l where l.salesperson_id = m.profile_id and l.company_id = p_company) asc nulls first,
            p.full_name
   limit 1
$$;
grant execute on function public.suggest_salesperson(uuid) to authenticated;

-- Assigned / consultation booked: task for the salesperson.
create or replace function public.on_lead_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.salesperson_id is not null and new.consult_at is not null
     and (tg_op = 'INSERT' or old.consult_at is distinct from new.consult_at or old.salesperson_id is distinct from new.salesperson_id) then
    insert into tasks (company_id, title, assignee_id, created_by, due_date, source, source_key)
    values (new.company_id, format('Consultation with %s%s', coalesce(new.client_name, 'new lead'), coalesce(' at ' || new.address, '')),
            new.salesperson_id, auth.uid(), (new.consult_at at time zone 'America/Los_Angeles')::date, 'consult',
            format('consult:%s:%s', new.id, extract(epoch from new.consult_at)::bigint))
    on conflict (source_key) do nothing;
  end if;
  return new;
end $$;
revoke execute on function public.on_lead_change() from public, anon, authenticated;
create trigger leads_task after insert or update on leads for each row execute function public.on_lead_change();

-- Quote sent to the client: follow-up calls on day 2, 5 and 10; all close when the quote is sold.
create or replace function public.on_quote_status() returns trigger
language plpgsql security definer set search_path = public as $$
declare pr record; d int;
begin
  select p.*, c.name as client into pr from projects p join clients c on c.id = p.client_id where p.id = new.project_id;
  if new.status = 'sent' and old.status = 'draft' and pr.salesperson_id is not null then
    foreach d in array array[2, 5, 10] loop
      insert into tasks (company_id, project_id, title, assignee_id, created_by, due_date, source, source_key)
      values (pr.company_id, pr.id, format('Follow up with %s on their quote (day %s)', pr.client, d), pr.salesperson_id, auth.uid(),
              current_date + d, 'quote_followup', format('qfu:%s:%s', new.id, d))
      on conflict (source_key) do nothing;
    end loop;
    update leads set status = 'quoted' where project_id = pr.id and status in ('new', 'consult_booked');
  end if;
  if new.status = 'countersigned' and old.status <> 'countersigned' then
    update tasks set status = 'done', done_at = now() where source = 'quote_followup' and project_id = pr.id and status = 'open';
    update leads set status = 'won' where project_id = pr.id;
  end if;
  return new;
end $$;
revoke execute on function public.on_quote_status() from public, anon, authenticated;
create trigger quotes_status after update on quotes for each row execute function public.on_quote_status();

-- Mark a quote sent to the client (starts the follow-up reminders).
create or replace function public.mark_quote_sent(p_quote uuid) returns void
language plpgsql security definer set search_path = public as $$
declare q record;
begin
  select * into q from quotes where id = p_quote;
  if not can_edit_project(q.project_id) then raise exception 'You can''t update this quote'; end if;
  update quotes set status = 'sent', sent_at = now() where id = p_quote and status = 'draft';
end $$;
grant execute on function public.mark_quote_sent(uuid) to authenticated;
revoke execute on function public.mark_quote_sent(uuid) from public, anon;

-- Lead source report: leads, quoted, won and sold value per source.
create or replace view lead_source_stats with (security_invoker = true) as
select l.company_id, coalesce(l.source, 'Not recorded') as source,
       count(*) as leads,
       count(*) filter (where l.status in ('quoted', 'won')) as quoted,
       count(*) filter (where l.status = 'won') as won,
       coalesce(sum((select sum(round(ql.quantity * ql.unit_price)) from quotes q join quote_lines ql on ql.quote_id = q.id
                     where q.project_id = l.project_id and q.kind = 'install' and q.status = 'countersigned'
                       and (not ql.is_option or ql.option_selected))) filter (where l.status = 'won'), 0)::bigint as won_value
  from leads l group by l.company_id, coalesce(l.source, 'Not recorded');
grant select on lead_source_stats to authenticated;
