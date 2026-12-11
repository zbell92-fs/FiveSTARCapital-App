-- Portal files: bucket and service-role grants (live Supabase only; see 20261207003200).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sub-documents', 'sub-documents', false, 15728640, array['application/pdf', 'image/jpeg', 'image/png', 'image/heic', 'image/heif', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists "sub documents read" on storage.objects;
create policy "sub documents read" on storage.objects for select to authenticated
  using (bucket_id = 'sub-documents' and public.is_office());

grant execute on function public.portal_shared_photos(uuid) to service_role;
grant execute on function public.sub_portal_whoami(uuid) to service_role;
grant execute on function public.sub_portal_record_upload(uuid, text, text, text) to service_role;
