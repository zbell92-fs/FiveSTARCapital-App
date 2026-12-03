-- Change order commission cutoff moves from 61% to 62% cost (confirmed by Tim): under 52% = 10% + 5% month-end bonus
-- (Scott 20% + 5%); 52% to 62% inclusive = 10% (Scott 20%); over 62% = none. Tim is flagged over 62%.
-- The old tracker's "no commission when cost is under 20%" rule is dropped (a change order with no cost still earns none).
alter table commission_settings alter column co_tiers set default
  '[{"maxCostPct":0.52,"inclusive":false,"rate":0.10,"bonusRate":0.05},{"maxCostPct":0.62,"inclusive":true,"rate":0.10,"bonusRate":0}]';
update commission_settings set co_tiers = replace(co_tiers::text, '"maxCostPct": 0.61', '"maxCostPct": 0.62')::jsonb
 where co_tiers::text like '%"maxCostPct": 0.61%';

create or replace function public.on_change_order_paid(p_co uuid) returns void
language plpgsql security definer set search_path = public as $$
declare co record; pr record; v_price bigint; v_cost bigint; v_pct numeric; v_tiers jsonb; t jsonb; v_rate numeric; v_bonus numeric;
begin
  select * into co from change_orders where id = p_co;
  select * into pr from projects where id = co.project_id;
  select coalesce(sum(round(quantity * unit_price)), 0), coalesce(sum(round(quantity * unit_cost)), 0) into v_price, v_cost
    from change_order_lines where change_order_id = co.id;

  -- Subs: the added cost of their work.
  perform queue_payout(pr.company_id, pr.id, 'sub_payment', null, l.subcontractor_id, sum(round(l.quantity * l.unit_cost))::bigint,
                       'awaiting_pm', format('change_order:%s', co.number), format('cosub:%s:%s', co.id, l.subcontractor_id), null, co.id)
    from change_order_lines l where l.change_order_id = co.id and l.subcontractor_id is not null group by l.subcontractor_id;

  if co.sold_by is null or v_price <= 0 or v_cost <= 0 then return; end if;
  v_pct := v_cost::numeric / v_price;
  select coalesce(cs.co_tiers, '[{"maxCostPct":0.52,"inclusive":false,"rate":0.10,"bonusRate":0.05},{"maxCostPct":0.62,"inclusive":true,"rate":0.10,"bonusRate":0}]')
    into v_tiers from profiles p left join commission_settings cs on cs.profile_id = p.id where p.id = co.sold_by;
  v_rate := null;
  for t in select * from jsonb_array_elements(v_tiers) loop
    if (t->>'inclusive')::boolean and v_pct <= (t->>'maxCostPct')::numeric
       or not (t->>'inclusive')::boolean and v_pct < (t->>'maxCostPct')::numeric then
      v_rate := (t->>'rate')::numeric; v_bonus := (t->>'bonusRate')::numeric; exit;
    end if;
  end loop;
  if v_rate is null then return; end if;
  perform queue_payout(pr.company_id, pr.id, 'co_commission', co.sold_by, null, round(v_price * v_rate)::bigint, 'awaiting_office',
                       format('change_order:%s', co.number), format('co:%s', co.id), null, co.id);
  perform queue_payout(pr.company_id, pr.id, 'co_bonus', co.sold_by, null, round(v_price * v_bonus)::bigint, 'pending_trigger',
                       'month_end', format('cobonus:%s', co.id), null, co.id);
end $$;
