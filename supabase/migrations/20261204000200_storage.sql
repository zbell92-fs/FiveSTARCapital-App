-- Project files (photos, receipts, signed PDFs) in private storage (live Supabase only).
-- Path: <project_id>/<photos|receipts|documents>/<file>. Access follows the project's rules;
-- receipts are staff-only; deleting is admin-only.
insert into storage.buckets (id, name, public, file_size_limit)
values ('project-files', 'project-files', false, 26214400)
on conflict (id) do nothing;

create policy "project files read" on storage.objects for select to authenticated using (
  bucket_id = 'project-files'
  and public.can_see_project(((storage.foldername(name))[1])::uuid)
  and ((storage.foldername(name))[2] <> 'receipts' or public.is_staff())
);
create policy "project files add" on storage.objects for insert to authenticated with check (
  bucket_id = 'project-files'
  and public.can_see_project(((storage.foldername(name))[1])::uuid)
  and ((storage.foldername(name))[2] in ('photos', 'documents') or ((storage.foldername(name))[2] = 'receipts' and public.is_staff()))
);
create policy "project files delete" on storage.objects for delete to authenticated using (
  bucket_id = 'project-files' and public.is_admin()
);
