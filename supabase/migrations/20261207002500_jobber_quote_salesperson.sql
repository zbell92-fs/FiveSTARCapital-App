-- Jobber quote salesperson (Tim, Dec 11: the imported FiveSTAR jobs showed "Unassigned"; Jobber's quote search has no
-- salesperson, only get_quote does). A 'quote_lines' row may now carry "salesperson": "<name>": it fills an EMPTY
-- salesperson on the imported project (matched with jperson; never overwrites one set in the app). A row with a
-- salesperson and no "lines" key only sets the salesperson.

create or replace function public.import_jobber_lines(p_batch uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r record; v jsonb; co uuid; v_px text; v_no text; v_q uuid; v_co uuid; v_proj_ok boolean; v_total bigint; v_sec uuid;
  li jsonb; v_sort int; v_price bigint; v_qty numeric; v_req bigint; v_opt bigint; v_sel boolean; v_name text;
  v_done int := 0; v_skip int := 0; v_err int := 0; v_sp uuid; v_spn int := 0; n int;
begin
  if not is_admin() then raise exception 'Only an admin can import from Jobber'; end if;
  perform set_config('app.importing', 'on', true);
  for r in select * from import_rows where batch = p_batch and kind = 'quote_lines' and status = 'pending' order by created_at loop
    begin
      v := r.row; co := r.company_id;
      v_px := (select case when slug = 'fivestar' then '' else slug || ':' end from companies where id = co);
      v_no := jv(v, 'quotenumber', 'quote', 'number');
      if v_no is null then raise exception 'No quote number'; end if;
      v_total := jmoney(jv(v, 'total'));
      v_q := null; v_co := null;
      select q.id into v_q from quotes q join projects p on p.id = q.project_id
       where q.jobber_id = v_px || 'quote:' || v_no and p.company_id = co and p.imported;
      if v_q is null then
        select c.id into v_co from change_orders c join projects p on p.id = c.project_id
         where c.jobber_id = v_px || 'quote:' || v_no and p.company_id = co and p.imported;
      end if;
      if v_q is null and v_co is null then
        update import_rows set status = 'skipped', message = format('Quote #%s is not an imported quote or change order', v_no) where id = r.id;
        v_skip := v_skip + 1; continue;
      end if;
      -- Salesperson on the Jobber quote fills an empty salesperson on the imported project (never overwrites).
      v_sp := jperson(jv(v, 'salesperson'));
      if v_sp is not null then
        update projects p set salesperson_id = v_sp
         where p.id = coalesce((select project_id from quotes where id = v_q), (select project_id from change_orders where id = v_co))
           and p.imported and p.salesperson_id is null;
        get diagnostics n = row_count; v_spn := v_spn + n;
      end if;
      if not (v ? 'lines') then
        update import_rows set status = 'done', message = 'salesperson only' where id = r.id;
        v_done := v_done + 1; continue;
      end if;
      -- Only replace the single placeholder line.
      if (v_q is not null and ((select count(*) from quote_lines where quote_id = v_q) <> 1
            or not exists (select 1 from quote_lines where quote_id = v_q and description like 'Jobber quote #%')))
         or (v_co is not null and ((select count(*) from change_order_lines where change_order_id = v_co) <> 1
            or not exists (select 1 from change_order_lines where change_order_id = v_co and description like 'Jobber quote #%'))) then
        update import_rows set status = 'skipped', message = format('Quote #%s already has its line items', v_no) where id = r.id;
        v_skip := v_skip + 1; continue;
      end if;
      if v_total is null then
        v_total := coalesce((select sum(round(quantity * unit_price))::bigint from quote_lines where quote_id = v_q),
                            (select sum(round(quantity * unit_price))::bigint from change_order_lines where change_order_id = v_co));
      end if;

      -- Required vs optional totals decide whether Jobber's total includes the options.
      select coalesce(sum(round(jmoney(e ->> 'unitPrice') * coalesce((e ->> 'quantity')::numeric, 1))) filter (where not coalesce((e ->> 'optional')::boolean, false)), 0),
             coalesce(sum(round(jmoney(e ->> 'unitPrice') * coalesce((e ->> 'quantity')::numeric, 1))) filter (where coalesce((e ->> 'optional')::boolean, false)), 0)
        into v_req, v_opt
        from jsonb_array_elements(coalesce(v -> 'lines', '[]')) e
       where not coalesce((e ->> 'textOnly')::boolean, false) and jmoney(e ->> 'unitPrice') is not null;
      v_sel := v_opt > 0 and abs(v_req + v_opt - v_total) < abs(v_req - v_total);

      if v_q is not null then delete from quote_lines where quote_id = v_q;
      else delete from change_order_lines where change_order_id = v_co; end if;

      v_sec := null; v_sort := 0;
      for li in select e from jsonb_array_elements(coalesce(v -> 'lines', '[]')) e
                order by coalesce((e ->> 'sortOrder')::int, 0) loop
        v_name := nullif(trim(coalesce(li ->> 'name', '')), '');
        if coalesce((li ->> 'textOnly')::boolean, false) then
          if v_q is not null and v_name is not null then
            insert into quote_sections (quote_id, name, sort) values (v_q, left(v_name, 200), v_sort) returning id into v_sec;
          end if;
          continue;
        end if;
        v_qty := coalesce((li ->> 'quantity')::numeric, 1);
        v_price := coalesce(jmoney(li ->> 'unitPrice'), 0);
        v_sort := v_sort + 1;
        if v_q is not null then
          insert into quote_lines (quote_id, section_id, description, quantity, unit, unit_cost, unit_price, is_option, option_selected, sort)
          values (v_q, v_sec,
                  coalesce(v_name, 'Item') || coalesce(E'\n' || nullif(trim(li ->> 'description'), ''), ''),
                  v_qty, 'ea', 0, v_price,
                  coalesce((li ->> 'optional')::boolean, false), coalesce((li ->> 'optional')::boolean, false) and v_sel, v_sort);
        elsif not coalesce((li ->> 'optional')::boolean, false) or v_sel then
          insert into change_order_lines (change_order_id, description, quantity, unit, unit_cost, unit_price)
          values (v_co, coalesce(v_name, 'Item') || coalesce(E'\n' || nullif(trim(li ->> 'description'), ''), ''), v_qty, 'ea', 0, v_price);
        end if;
      end loop;

      -- Keep the contract exactly as Jobber had it.
      v_price := v_total - (v_req + case when v_sel then v_opt else 0 end);
      if v_price <> 0 then
        if v_q is not null then
          insert into quote_lines (quote_id, description, quantity, unit, unit_cost, unit_price, sort)
          values (v_q, case when v_price < 0 then 'Discount / adjustment from Jobber' else 'Adjustment from Jobber (tax, fees, rounding)' end, 1, 'ls', 0, v_price, v_sort + 1);
        else
          insert into change_order_lines (change_order_id, description, quantity, unit, unit_cost, unit_price)
          values (v_co, case when v_price < 0 then 'Discount / adjustment from Jobber' else 'Adjustment from Jobber (tax, fees, rounding)' end, 1, 'ls', 0, v_price);
        end if;
      end if;

      update import_rows set status = 'done', message = null where id = r.id;
      v_done := v_done + 1;
    exception when others then
      update import_rows set status = 'error', message = sqlerrm where id = r.id;
      v_err := v_err + 1;
    end;
  end loop;
  perform set_config('app.importing', 'off', true);
  return jsonb_build_object('done', v_done, 'skipped', v_skip, 'errors', v_err, 'salespeople_set', v_spn);
end $$;
revoke execute on function public.import_jobber_lines(uuid) from public, anon;
grant execute on function public.import_jobber_lines(uuid) to authenticated;
