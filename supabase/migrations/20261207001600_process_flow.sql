-- Tim's 23-step process (process map, Dec 2026): the app changes it called for.
--  1. Design job offer / accept (steps 7-9): sales offers the design to a designer, the designer accepts or declines,
--     and Tim is told automatically (replaces the by-hand notice in step 9).
--  2. The designer records the design payments they collect (step 11).
--  3. Salesperson confirms the IC appointment the day before (step 4): reminder task.
--  4. Final design meeting booked -> the salesperson is told to prepare the take-off and quote (step 12).
--  5. PM assigned with a job walk date -> job walk tasks for the PM and salesperson, and a nudge to get unsigned subs signed (steps 14-16).
--  6. Warranty calls go to the front office first (Bailey, Andalina), then PM + sub within 90 days, Tim + sub after (steps 22-23).
--  7. 30/90-day follow-ups and the review request go to the front office, with the company's review link (step 21).
--  8. Draft schedule from the price book's production per day (step 19), for the PM to adjust.

-- ------------------------------------------------------------------ who the front office is
-- Receptionist and office support (Andalina, Bailey). Falls back to the office recipients if nobody holds those roles.
create or replace function public.front_office_recipients(p_company uuid) returns setof uuid
language sql stable security definer set search_path = public as $$
  with fo as (
    select distinct m.profile_id from memberships m join profiles p on p.id = m.profile_id
     where m.company_id = p_company and m.role in ('receptionist','office_support') and p.active
  )
  select profile_id from fo
  union all
  select r from office_task_recipients() r where not exists (select 1 from fo);
$$;
revoke execute on function public.front_office_recipients(uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------ 1. design job offers
create table if not exists design_offers (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references projects(id) on delete cascade,
  designer_id  uuid not null references profiles(id) on update cascade,
  offered_by   uuid references profiles(id) on update cascade default public.uid(),
  note         text,
  status       text not null default 'offered' check (status in ('offered','accepted','declined','withdrawn')),
  response_note text,
  created_at   timestamptz not null default now(),
  responded_at timestamptz
);
create index if not exists design_offers_project on design_offers (project_id);
create index if not exists design_offers_designer on design_offers (designer_id, status);
alter table design_offers enable row level security;
drop policy if exists design_offers_read on design_offers;
create policy design_offers_read on design_offers for select
  using (designer_id = public.uid() or (is_staff() and can_see_project(project_id)));
grant select on design_offers to authenticated;   -- writes only through the functions below

-- Designers in the project's company, with how much design work each has open (for "find an available designer").
create or replace function public.designer_workload(p_company uuid)
returns table (designer_id uuid, name text, active_designs int, open_offers int)
language sql stable security definer set search_path = public as $$
  select p.id, p.full_name,
         (select count(*) from design_contracts d join projects pr on pr.id = d.project_id
           where d.designer_id = p.id and d.status = 'active')::int,
         (select count(*) from design_offers o where o.designer_id = p.id and o.status = 'offered')::int
    from profiles p
   where p.active and exists (select 1 from memberships m where m.profile_id = p.id and m.company_id = p_company and m.role = 'designer')
     and public.is_staff()
   order by 3, 4, 2;
$$;

create or replace function public.offer_design_job(p_project uuid, p_designer uuid, p_note text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare pr record; v_id uuid;
begin
  select p.*, c.name as client into pr from projects p join clients c on c.id = p.client_id where p.id = p_project;
  if pr.id is null then raise exception 'Project not found'; end if;
  if not can_edit_project(p_project) then raise exception 'Only the salesperson or the office can offer this design job'; end if;
  if not exists (select 1 from memberships m join profiles p on p.id = m.profile_id
                  where m.profile_id = p_designer and m.company_id = pr.company_id and m.role = 'designer' and p.active) then
    raise exception 'That person is not an active designer for this company';
  end if;
  if exists (select 1 from design_offers where project_id = p_project and status = 'accepted') then
    raise exception 'A designer has already accepted this design job';
  end if;
  if exists (select 1 from design_offers where project_id = p_project and designer_id = p_designer and status = 'offered') then
    raise exception 'Already offered to this designer; waiting for an answer';
  end if;
  insert into design_offers (project_id, designer_id, note) values (p_project, p_designer, nullif(trim(p_note), '')) returning id into v_id;
  insert into tasks (company_id, project_id, title, notes, assignee_id, created_by, due_date, source, source_key)
  values (pr.company_id, p_project, format('Design job offered: %s (%s). Accept or decline.', pr.client, pr.name),
          nullif(trim(p_note), ''), p_designer, public.uid(), current_date + 1, 'design_offer', format('design_offer:%s', v_id));
  return v_id;
end $$;

-- The designer answers. Accept: they become the project's designer (and the design contract's, if it exists),
-- other open offers are withdrawn, Tim and the salesperson are told. Decline: whoever offered it is told to find another.
create or replace function public.respond_design_offer(p_offer uuid, p_accept boolean, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare o record; pr record; v_designer text;
begin
  select * into o from design_offers where id = p_offer for update;
  if o.id is null then raise exception 'Offer not found'; end if;
  if o.designer_id <> public.uid() then raise exception 'Only the designer it was offered to can answer'; end if;
  if o.status <> 'offered' then raise exception 'This offer was already answered'; end if;
  select p.*, c.name as client into pr from projects p join clients c on c.id = p.client_id where p.id = o.project_id;
  select full_name into v_designer from profiles where id = o.designer_id;

  update design_offers set status = case when p_accept then 'accepted' else 'declined' end,
         response_note = nullif(trim(p_note), ''), responded_at = now() where id = p_offer;
  update tasks set status = 'done', done_at = now() where source_key = format('design_offer:%s', p_offer) and status = 'open';

  if p_accept then
    update design_offers set status = 'withdrawn', responded_at = now() where project_id = o.project_id and status = 'offered';
    update tasks t set status = 'done', done_at = now()
      from design_offers w where w.project_id = o.project_id and w.status = 'withdrawn' and t.source_key = format('design_offer:%s', w.id) and t.status = 'open';
    update design_contracts set designer_id = o.designer_id where project_id = o.project_id;
    -- Tim: replaces "sales or the designer tells Tim which designer is on the job".
    insert into tasks (company_id, project_id, title, assignee_id, created_by, due_date, source, source_key)
    select pr.company_id, pr.id, format('FYI: %s is designing %s (%s)', v_designer, pr.client, pr.name), r, public.uid(), current_date,
           'design_assigned', format('design_assigned:%s:%s', p_offer, r)
      from owner_task_recipients(pr.company_id) r
    on conflict (source_key) do nothing;
    if o.offered_by is not null and o.offered_by <> o.designer_id then
      insert into tasks (company_id, project_id, title, assignee_id, created_by, due_date, source, source_key)
      values (pr.company_id, pr.id, format('%s accepted the design for %s', v_designer, pr.client)
              || case when exists (select 1 from design_contracts where project_id = pr.id) then '' else '. Set up the design contract.' end,
              o.offered_by, public.uid(), current_date, 'design_assigned', format('design_accepted:%s', p_offer))
      on conflict (source_key) do nothing;
    end if;
  elsif o.offered_by is not null then
    insert into tasks (company_id, project_id, title, notes, assignee_id, created_by, due_date, source, source_key)
    values (pr.company_id, pr.id, format('%s declined the design for %s: offer it to another designer', v_designer, pr.client),
            nullif(trim(p_note), ''), o.offered_by, public.uid(), current_date, 'design_declined', format('design_declined:%s', p_offer))
    on conflict (source_key) do nothing;
  end if;
end $$;

-- Offers on one project (for the project page), and the designer's own open offers (for their Today).
create or replace function public.design_offers_for(p_project uuid)
returns table (id uuid, designer_id uuid, designer text, offered_by text, status text, note text, response_note text, created_at timestamptz, responded_at timestamptz)
language sql stable security definer set search_path = public as $$
  select o.id, o.designer_id, d.full_name, ob.full_name, o.status, o.note, o.response_note, o.created_at, o.responded_at
    from design_offers o join profiles d on d.id = o.designer_id left join profiles ob on ob.id = o.offered_by
   where o.project_id = p_project and ((is_staff() and can_see_project(p_project)) or o.designer_id = public.uid())
   order by o.created_at desc;
$$;
create or replace function public.my_design_offers()
returns table (id uuid, project_id uuid, company_id uuid, client text, project text, city text, offered_by text, note text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select o.id, p.id, p.company_id, c.name, p.name, pp.city, ob.full_name, o.note, o.created_at
    from design_offers o join projects p on p.id = o.project_id join clients c on c.id = p.client_id
    left join properties pp on pp.id = p.property_id left join profiles ob on ob.id = o.offered_by
   where o.designer_id = public.uid() and o.status = 'offered'
   order by o.created_at;
$$;

-- ------------------------------------------------------------------ 2. the designer records design payments they collect
create or replace function public.record_design_payment(p_design uuid, p_stage text, p_amount bigint, p_method text) returns uuid
language plpgsql security definer set search_path = public as $$
declare d record; v_id uuid;
begin
  select * into d from design_contracts where id = p_design;
  if d.id is null then raise exception 'Design contract not found'; end if;
  if not (d.designer_id = public.uid() or can_edit_project(d.project_id)) then
    raise exception 'Only the designer, the salesperson or the office can record design payments';
  end if;
  if p_stage not in ('deposit','concept','final','additional') then raise exception 'Unknown design payment stage'; end if;
  if coalesce(p_amount, 0) <= 0 then raise exception 'Enter the amount received'; end if;
  insert into client_payments (project_id, design_contract_id, design_stage, amount, method, notes)
  values (d.project_id, d.id, p_stage, p_amount, p_method, format('Recorded by %s', (select full_name from profiles where id = public.uid())))
  returning id into v_id;
  return v_id;
end $$;

-- ------------------------------------------------------------------ 3. confirm tomorrow's IC appointment
create or replace function public.consult_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare n int; v_tomorrow date := (now() at time zone 'America/Los_Angeles')::date + 1;
begin
  insert into tasks (company_id, title, assignee_id, due_date, source, source_key)
  select l.company_id,
         format('Confirm tomorrow''s appointment: %s at %s%s', coalesce(c.name, 'client'),
                to_char(l.consult_at at time zone 'America/Los_Angeles', 'FMHH12:MI AM'), coalesce(' · ' || pp.city, '')),
         l.salesperson_id, v_tomorrow - 1, 'consult_confirm', format('consult_confirm:%s:%s', l.id, v_tomorrow)
    from leads l left join clients c on c.id = l.client_id left join properties pp on pp.id = l.property_id
   where l.salesperson_id is not null and l.consult_at is not null
     and (l.consult_at at time zone 'America/Los_Angeles')::date = v_tomorrow
     and l.status not in ('lost','won')
  on conflict (source_key) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.consult_reminders() from public, anon, authenticated;

-- ------------------------------------------------------------------ 4. final design meeting -> salesperson prepares the quote
create or replace function public.on_design_final_set() returns trigger
language plpgsql security definer set search_path = public as $$
declare pr record;
begin
  if new.final_at is not null and (tg_op = 'INSERT' or old.final_at is distinct from new.final_at) then
    select p.*, c.name as client into pr from projects p join clients c on c.id = p.client_id where p.id = new.project_id;
    if pr.salesperson_id is not null then
      insert into tasks (company_id, project_id, title, assignee_id, created_by, due_date, source, source_key)
      values (pr.company_id, pr.id,
              format('Final design meeting %s for %s: do the take-off from the design and get the quote ready',
                     to_char(new.final_at at time zone 'America/Los_Angeles', 'Mon DD'), pr.client),
              pr.salesperson_id, public.uid(), (new.final_at at time zone 'America/Los_Angeles')::date, 'final_design',
              format('final_design:%s:%s', new.id, (new.final_at at time zone 'America/Los_Angeles')::date))
      on conflict (source_key) do nothing;
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.on_design_final_set() from public, anon, authenticated;
drop trigger if exists design_final_set on design_contracts;
create trigger design_final_set after insert or update of final_at on design_contracts
  for each row execute function public.on_design_final_set();

-- ------------------------------------------------------------------ 5. PM assigned -> job walk invites
create or replace function public.on_job_walk_invite() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_client text; v_day date; v_when text; v_subs text; v_unsigned text; v_pm text; v_sales text;
begin
  if new.pm_id is null or new.job_walk_at is null then return new; end if;
  if not (old.pm_id is distinct from new.pm_id or old.job_walk_at is distinct from new.job_walk_at) then return new; end if;
  select name into v_client from clients where id = new.client_id;
  v_day := (new.job_walk_at at time zone 'America/Los_Angeles')::date;
  v_when := to_char(new.job_walk_at at time zone 'America/Los_Angeles', 'Dy Mon DD, FMHH12:MI AM');
  select string_agg(distinct s.company_name, ', ') into v_subs from sub_contracts sc join subcontractors s on s.id = sc.subcontractor_id
   where sc.project_id = new.id and sc.status <> 'void';
  select string_agg(distinct s.company_name, ', ') into v_unsigned from sub_contracts sc join subcontractors s on s.id = sc.subcontractor_id
   where sc.project_id = new.id and sc.status not in ('signed','void');
  select full_name into v_pm from profiles where id = new.pm_id;
  select full_name into v_sales from profiles where id = new.salesperson_id;

  insert into tasks (company_id, project_id, title, assignee_id, created_by, due_date, source, source_key)
  values (new.company_id, new.id, format('Job walk %s at %s: meet %s%s; take notes', v_when, v_client,
                                         coalesce(v_sales, 'the salesperson'), coalesce(' and ' || v_subs, '')),
          new.pm_id, public.uid(), v_day, 'job_walk_invite', format('job_walk_pm:%s:%s:%s', new.id, new.pm_id, v_day))
  on conflict (source_key) do nothing;
  if new.salesperson_id is not null and new.salesperson_id <> new.pm_id then
    insert into tasks (company_id, project_id, title, assignee_id, created_by, due_date, source, source_key)
    values (new.company_id, new.id, format('Job walk %s at %s with PM %s%s', v_when, v_client, coalesce(v_pm, ''), coalesce(' and ' || v_subs, '')),
            new.salesperson_id, public.uid(), v_day, 'job_walk_invite', format('job_walk_sales:%s:%s', new.id, v_day))
    on conflict (source_key) do nothing;
  end if;
  if v_unsigned is not null then
    insert into tasks (company_id, project_id, title, assignee_id, created_by, due_date, source, source_key)
    values (new.company_id, new.id, format('Send the sub contract sign link and job walk date to %s (%s)', v_unsigned, v_client),
            new.pm_id, public.uid(), least(v_day, current_date + 1), 'sub_sign', format('sub_sign:%s:%s', new.id, new.pm_id))
    on conflict (source_key) do nothing;
  end if;
  return new;
end $$;
revoke execute on function public.on_job_walk_invite() from public, anon, authenticated;
drop trigger if exists projects_job_walk_invite on projects;
create trigger projects_job_walk_invite after update of pm_id, job_walk_at on projects
  for each row execute function public.on_job_walk_invite();

-- ------------------------------------------------------------------ 6. warranty: front office first, then PM + sub / Tim + sub
create or replace function public.on_warranty_ticket() returns trigger
language plpgsql security definer set search_path = public as $$
declare p record; v_title text; v_sub text; v_within boolean; v_owner text;
begin
  select pr.*, c.name as client into p from projects pr join clients c on c.id = pr.client_id where pr.id = new.project_id;
  select company_name into v_sub from subcontractors where id = new.subcontractor_id;
  v_within := p.completed_at is null or new.created_at <= p.completed_at + interval '90 days';
  v_owner := case when v_within and p.pm_id is not null then 'the PM' else 'Tim' end;
  v_title := format('Warranty (%s): %s at %s', new.category, left(new.description, 80), p.client);
  -- The front office takes the call and makes sure it lands with the right person.
  insert into tasks (company_id, project_id, title, assignee_id, created_by, due_date, source, source_key)
  select p.company_id, p.id, format('%s. Log it and hand to %s%s', v_title, v_owner, coalesce(' + ' || v_sub, ' + the sub')),
         r, public.uid(), current_date, 'warranty_intake', format('warranty_intake:%s:%s', new.id, r)
    from front_office_recipients(p.company_id) r
  on conflict (source_key) do nothing;
  if v_within and p.pm_id is not null then
    insert into tasks (company_id, project_id, title, assignee_id, created_by, due_date, source, source_key)
    values (p.company_id, p.id, v_title || coalesce(' (with ' || v_sub || ')', ''), p.pm_id, public.uid(), current_date + 2, 'warranty', format('warranty:%s', new.id))
    on conflict (source_key) do nothing;
  else
    insert into tasks (company_id, project_id, title, assignee_id, created_by, due_date, source, source_key)
    select p.company_id, p.id, v_title || coalesce(' (with ' || v_sub || ')', ''), r, public.uid(), current_date + 2, 'warranty', format('warranty:%s:%s', new.id, r)
      from owner_task_recipients(p.company_id) r
    on conflict (source_key) do nothing;
  end if;
  return new;
end $$;

-- ------------------------------------------------------------------ 7. follow-ups + review request go to the front office
create or replace function public.on_project_completed_followups() returns trigger
language plpgsql security definer set search_path = public as $$
declare who uuid; v_client text; v_review text;
begin
  if new.completed_at is not null and old.completed_at is null then
    select name into v_client from clients where id = new.client_id;
    select google_review_url into v_review from companies where id = new.company_id;
    for who in select * from front_office_recipients(new.company_id) loop
      insert into tasks (company_id, project_id, title, notes, assignee_id, due_date, source, source_key) values
        (new.company_id, new.id, format('Ask %s for a review (%s)', v_client, new.name),
         case when v_review is not null then 'Review link: ' || v_review end, who, (new.completed_at)::date + 2, 'review', format('review:%s:%s', new.id, who)),
        (new.company_id, new.id, format('30-day check-in: call and email %s (%s)', v_client, new.name), null, who, (new.completed_at + interval '30 days')::date, 'followup', format('followup30:%s:%s', new.id, who)),
        (new.company_id, new.id, format('90-day check-in: call and email %s (%s); softscape warranty ends', v_client, new.name), null, who, (new.completed_at + interval '90 days')::date, 'followup', format('followup90:%s:%s', new.id, who))
      on conflict (source_key) do nothing;
    end loop;
  end if;
  return new;
end $$;

revoke all on function public.designer_workload(uuid), public.offer_design_job(uuid, uuid, text), public.respond_design_offer(uuid, boolean, text),
  public.design_offers_for(uuid), public.my_design_offers(), public.record_design_payment(uuid, text, bigint, text) from public, anon;
grant execute on function public.designer_workload(uuid), public.offer_design_job(uuid, uuid, text), public.respond_design_offer(uuid, boolean, text),
  public.design_offers_for(uuid), public.my_design_offers(), public.record_design_payment(uuid, text, bigint, text) to authenticated;

-- Designers' Home: show their open design offers first.
update dashboard_defaults set cards = array['design_offers'] || array_remove(cards, 'design_offers'), updated_at = now() where role_key = 'designer';

-- Designers read their own design contracts through the effective user (View as), like every other rule.
drop policy if exists design_read on design_contracts;
create policy design_read on design_contracts for select using (is_staff() and can_see_project(project_id) or designer_id = public.uid());
