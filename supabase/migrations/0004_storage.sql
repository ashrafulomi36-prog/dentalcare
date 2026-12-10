-- =====================================================================
-- 0004_storage.sql — Buckets and storage policies
--  * patient-documents : PRIVATE. Path = {patient_uuid}/{random}.{ext}
--  * site-assets       : PUBLIC (doctor's website portrait only)
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('patient-documents', 'patient-documents', false, 15728640,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
                               allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-assets', 'site-assets', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
                               allowed_mime_types = excluded.allowed_mime_types;

-- A patient may touch only objects whose first folder is THEIR patient uuid.
create or replace function public.owns_patient_folder(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.patients p
                  where p.id::text = split_part(p_name, '/', 1) and p.user_id = auth.uid()) $$;
revoke all on function public.owns_patient_folder(text) from public, anon;
grant execute on function public.owns_patient_folder(text) to authenticated;

create policy "docs read"   on storage.objects for select to authenticated
  using (bucket_id = 'patient-documents' and ((select public.is_doctor()) or public.owns_patient_folder(name)));

create policy "docs insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'patient-documents' and (
      (select public.is_doctor())
      or (public.owns_patient_folder(name)
          and (select patient_uploads_enabled from public.doctor_settings limit 1))));

create policy "docs delete" on storage.objects for delete to authenticated
  using (bucket_id = 'patient-documents' and ((select public.is_doctor())
         or (public.owns_patient_folder(name) and owner_id = (select auth.uid())::text)));
-- No UPDATE policy: stored files are immutable (no overwrite / upsert).

create policy "assets read"   on storage.objects for select to anon, authenticated using (bucket_id = 'site-assets');
create policy "assets write"  on storage.objects for insert to authenticated
  with check (bucket_id = 'site-assets' and (select public.is_doctor()));
create policy "assets update" on storage.objects for update to authenticated
  using (bucket_id = 'site-assets' and (select public.is_doctor()))
  with check (bucket_id = 'site-assets' and (select public.is_doctor()));
create policy "assets delete" on storage.objects for delete to authenticated
  using (bucket_id = 'site-assets' and (select public.is_doctor()));
