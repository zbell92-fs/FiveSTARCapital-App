-- change_order_sub_signoffs is now embedded in the projects list (sub sign-off status on each change order).
-- Its old policies ran a per-row subquery + can_see_project (and the FOR ALL write policy also applied to reads),
-- which pushed the projects list past the statement timeout. Same shape as 20261207002400.
drop policy if exists co_signoffs_read on change_order_sub_signoffs;
drop policy if exists co_signoffs_write on change_order_sub_signoffs;
create policy co_signoffs_read on change_order_sub_signoffs for select
  using (subcontractor_id in (select my_sub_ids()) or ((select is_staff()) and change_order_id in (select visible_co_ids())));
create policy co_signoffs_insert on change_order_sub_signoffs for insert
  with check (can_edit_project((select project_id from change_orders c where c.id = change_order_id)));
create policy co_signoffs_update on change_order_sub_signoffs for update
  using (can_edit_project((select project_id from change_orders c where c.id = change_order_id)))
  with check (can_edit_project((select project_id from change_orders c where c.id = change_order_id)));
create policy co_signoffs_delete on change_order_sub_signoffs for delete
  using (can_edit_project((select project_id from change_orders c where c.id = change_order_id)));
