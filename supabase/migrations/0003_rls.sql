-- =====================================================================
-- 0003_rls.sql — Row Level Security + table/column privileges
-- Principle: deny by default. Patients see only rows tied to their own
-- auth.uid(); the doctor (profiles.role = 'doctor') sees everything.
-- =====================================================================
alter table public.profiles            enable row level security;
alter table public.patients            enable row level security;
alter table public.chambers            enable row level security;
alter table public.chamber_schedules   enable row level security;
alter table public.chamber_exceptions  enable row level security;
alter table public.doctor_settings     enable row level security;
alter table public.appointments        enable row level security;
alter table public.patient_documents   enable row level security;
alter table public.audit_logs          enable row level security;
alter table public.rate_limits         enable row level security;
alter table public.patient_id_counters enable row level security;

-- ---------- table privileges (defence in depth beside RLS) --------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- public website data
grant select on public.chambers, public.chamber_schedules, public.chamber_exceptions, public.doctor_settings
  to anon, authenticated;
-- signed-in
grant select on public.profiles, public.patients, public.appointments, public.patient_documents, public.audit_logs
  to authenticated;
-- column-level writes: role, patient_code, user_id can never be updated by a client
grant update (full_name) on public.profiles to authenticated;
grant update (full_name, dob, approx_age, age_recorded_on, gender, mobile, email, address,
              emergency_contact_name, emergency_contact_phone) on public.patients to authenticated;
grant update (status, reason) on public.appointments to authenticated;
grant insert (patient_id, category, title, description, clinical_notes, storage_path, file_name, mime_type,
              size_bytes, appointment_id, uploaded_by, uploader_role) on public.patient_documents to authenticated;
grant update (category, title, description, clinical_notes) on public.patient_documents to authenticated;
grant delete on public.patient_documents to authenticated;
grant insert, update, delete on public.chambers, public.chamber_schedules, public.chamber_exceptions to authenticated;
grant update on public.doctor_settings to authenticated;
-- rate_limits / patient_id_counters: no grants at all (service role / definer functions only)

-- ---------- profiles ---------------------------------------------------------
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_doctor()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ---------- patients -----------------------------------------------------------
create policy patients_select on public.patients for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_doctor()));
create policy patients_update on public.patients for update to authenticated
  using (user_id = (select auth.uid()) or (select public.is_doctor()))
  with check (user_id = (select auth.uid()) or (select public.is_doctor()));
-- No INSERT / DELETE policy: creation only through create_my_patient / doctor_create_patient / booking.

-- ---------- chambers & schedules (public read, doctor write) --------------------
create policy chambers_read on public.chambers for select to anon, authenticated
  using (is_active or (select public.is_doctor()));
create policy chambers_write on public.chambers for all to authenticated
  using ((select public.is_doctor())) with check ((select public.is_doctor()));

create policy schedules_read on public.chamber_schedules for select to anon, authenticated
  using (exists (select 1 from public.chambers c where c.id = chamber_id and c.is_active) or (select public.is_doctor()));
create policy schedules_write on public.chamber_schedules for all to authenticated
  using ((select public.is_doctor())) with check ((select public.is_doctor()));

create policy exceptions_read on public.chamber_exceptions for select to anon, authenticated
  using (exists (select 1 from public.chambers c where c.id = chamber_id and c.is_active) or (select public.is_doctor()));
create policy exceptions_write on public.chamber_exceptions for all to authenticated
  using ((select public.is_doctor())) with check ((select public.is_doctor()));

-- ---------- doctor_settings -------------------------------------------------------
create policy settings_read on public.doctor_settings for select to anon, authenticated using (true);
create policy settings_update on public.doctor_settings for update to authenticated
  using ((select public.is_doctor())) with check ((select public.is_doctor()));

-- ---------- appointments -----------------------------------------------------------
create policy appointments_select on public.appointments for select to authenticated
  using ((select public.is_doctor())
         or patient_id in (select id from public.patients where user_id = (select auth.uid())));
create policy appointments_update_doctor on public.appointments for update to authenticated
  using ((select public.is_doctor())) with check ((select public.is_doctor()));
-- No INSERT policy: bookings are created only by the booking functions.

-- ---------- patient_documents ------------------------------------------------------
create policy documents_select on public.patient_documents for select to authenticated
  using ((select public.is_doctor())
         or patient_id in (select id from public.patients where user_id = (select auth.uid())));
create policy documents_insert_doctor on public.patient_documents for insert to authenticated
  with check ((select public.is_doctor()) and uploaded_by = (select auth.uid()) and uploader_role = 'doctor');
create policy documents_insert_patient on public.patient_documents for insert to authenticated
  with check (
    uploaded_by = (select auth.uid()) and uploader_role = 'patient'
    and patient_id in (select id from public.patients where user_id = (select auth.uid()))
    and (select patient_uploads_enabled from public.doctor_settings limit 1));
create policy documents_update_doctor on public.patient_documents for update to authenticated
  using ((select public.is_doctor())) with check ((select public.is_doctor()));
create policy documents_delete on public.patient_documents for delete to authenticated
  using ((select public.is_doctor())
         or (uploaded_by = (select auth.uid()) and uploader_role = 'patient'
             and patient_id in (select id from public.patients where user_id = (select auth.uid()))));

-- ---------- audit_logs (read: doctor only; writes only via definer triggers) ----------
create policy audit_select on public.audit_logs for select to authenticated
  using ((select public.is_doctor()));
