-- Fix: the "lines on signed documents are locked" policies (20261206000100) were restrictive FOR ALL, so they also hid
-- the lines of every signed quote / change order / sub contract from SELECT (contracts showed $0, scope was empty).
-- The lock is about changes only: split each into restrictive INSERT / UPDATE / DELETE policies; reads follow the
-- normal read policies again.
do $$ declare t text; f text; k text; begin
  foreach t in array array['quote_lines', 'quote_sections', 'quote_exclusions', 'change_order_lines', 'sub_contract_lines'] loop
    f := case t when 'change_order_lines' then 'co_is_open(change_order_id)'
                when 'sub_contract_lines' then 'sub_contract_is_open(sub_contract_id)'
                else 'quote_is_open(quote_id)' end;
    execute format('drop policy if exists %I on %I', t || '_signed_lock', t);
    foreach k in array array['insert', 'update', 'delete'] loop
      execute format('drop policy if exists %I on %I', t || '_signed_lock_' || k, t);
    end loop;
    execute format('create policy %I on %I as restrictive for insert to authenticated with check (%s)', t || '_signed_lock_insert', t, f);
    execute format('create policy %I on %I as restrictive for update to authenticated using (%s) with check (%s)', t || '_signed_lock_update', t, f, f);
    execute format('create policy %I on %I as restrictive for delete to authenticated using (%s)', t || '_signed_lock_delete', t, f);
  end loop;
end $$;
