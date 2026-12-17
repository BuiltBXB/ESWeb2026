-- Storage buckets. Both are PRIVATE: files are only ever served through short-lived
-- signed links that the server creates after checking the photo is approved.
insert into storage.buckets (id, name, public)
values ('photos', 'photos', false), ('id-documents', 'id-documents', false)
on conflict (id) do nothing;

-- Each user uploads into a folder named after their own user id.
create policy "upload own photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "read own photos" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
create policy "delete own photos" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- ID documents: the owner can upload; only admins can read; nobody can change or delete
-- them through the API (removal is done by the scheduled clean-up after review).
create policy "upload own id documents" on storage.objects for insert to authenticated
  with check (bucket_id = 'id-documents' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "admins read id documents" on storage.objects for select to authenticated
  using (bucket_id = 'id-documents' and public.is_admin());
