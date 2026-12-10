-- =====================================================================
-- 0002_functions.sql — helpers, patient ID generation, booking & queue
-- Every function pins search_path. Internal helpers are revoked from
-- anon/authenticated at the bottom of this file.
-- =====================================================================

-- ---------- helpers ----------------------------------------------------
create or replace function public.clinic_tz() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select timezone from public.doctor_settings limit 1), 'Asia/Dhaka') $$;

create or replace function public.clinic_today() returns date
language sql stable security definer set search_path = public as $$
  select (now() at time zone public.clinic_tz())::date $$;

create or replace function public.clinic_now_time() returns time
language sql stable security definer set search_path = public as $$
  select (now() at time zone public.clinic_tz())::time $$;

create or replace function public.is_doctor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'doctor') $$;

-- Canonical mobile format. Bangladeshi numbers -> 01XXXXXXXXX; others keep leading "+".
create or replace function public.normalize_mobile(p text) returns text
language plpgsql immutable set search_path = public as $$
declare v text := regexp_replace(coalesce(p, ''), '[^0-9+]', '', 'g');
begin
  v := regexp_replace(v, '^(\+|00)?88(01[0-9]{9})$', '\2');
  return v;
end $$;

-- ---------- new auth user -> profile (ALWAYS role = patient) ----------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, role, full_name)
  values (new.id, 'patient', left(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), 120))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- immutability guards ------------------------------------------
create or replace function public.guard_patient_update() returns trigger
language plpgsql as $$
begin
  if new.patient_code is distinct from old.patient_code then
    raise exception 'PATIENT_CODE_IMMUTABLE';
  end if;
  return new;
end $$;
create trigger trg_patients_guard before update on public.patients
  for each row execute function public.guard_patient_update();

-- Server-side upload limits (cannot be bypassed by a modified client)
create or replace function public.guard_document_insert() returns trigger
language plpgsql security definer set search_path = public as $$
declare s public.doctor_settings;
begin
  select * into s from public.doctor_settings limit 1;
  if new.size_bytes > s.max_upload_mb::bigint * 1048576 then
    raise exception 'FILE_TOO_LARGE';
  end if;
  if new.storage_path not like new.patient_id::text || '/%' then
    raise exception 'INVALID_PATH';
  end if;
  -- the file must already exist in the private bucket
  if not exists (select 1 from storage.objects where bucket_id = 'patient-documents' and name = new.storage_path) then
    raise exception 'FILE_NOT_FOUND_IN_STORAGE';
  end if;
  return new;
end $$;
create trigger trg_documents_guard before insert on public.patient_documents
  for each row execute function public.guard_document_insert();

-- ---------- patient ID generation (concurrency-safe) -----------------
-- INSERT .. ON CONFLICT DO UPDATE takes a row lock on the year row, so
-- simultaneous registrations are serialised and can never share a number.
-- Rolled-back transactions also roll back the counter, so there are no gaps.
create or replace function public._next_patient_code() returns text
language plpgsql security definer set search_path = public as $$
declare
  y int := extract(year from (now() at time zone public.clinic_tz()))::int;
  n int;
begin
  insert into public.patient_id_counters as c (year, last_value) values (y, 1)
  on conflict (year) do update set last_value = c.last_value + 1
  returning last_value into n;
  return 'DNT-' || y || '-' || lpad(n::text, 6, '0');
end $$;

create or replace function public._create_patient(
  p_full_name text, p_dob date, p_age int, p_gender text, p_mobile text,
  p_email text, p_address text, p_ec_name text, p_ec_phone text,
  p_user_id uuid, p_created_by uuid
) returns public.patients
language plpgsql security definer set search_path = public as $$
declare r public.patients;
begin
  insert into public.patients (patient_code, user_id, full_name, dob, approx_age, gender, mobile, email,
                               address, emergency_contact_name, emergency_contact_phone, created_by)
  values (public._next_patient_code(), p_user_id, btrim(p_full_name), p_dob,
          case when p_dob is null then p_age end, nullif(p_gender, ''),
          public.normalize_mobile(p_mobile), nullif(btrim(p_email), ''), nullif(btrim(p_address), ''),
          nullif(btrim(p_ec_name), ''), nullif(public.normalize_mobile(p_ec_phone), ''), p_created_by)
  returning * into r;
  return r;
end $$;

-- Patient (signed-in) creates their own profile
create or replace function public.create_my_patient(
  p_full_name text, p_dob date, p_age int, p_gender text, p_mobile text,
  p_email text default null, p_address text default null,
  p_ec_name text default null, p_ec_phone text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r public.patients;
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if public.is_doctor() then raise exception 'DOCTOR_CANNOT_BE_PATIENT'; end if;
  if exists (select 1 from public.patients where user_id = uid) then raise exception 'PROFILE_EXISTS'; end if;
  r := public._create_patient(p_full_name, p_dob, p_age, p_gender, p_mobile, p_email, p_address, p_ec_name, p_ec_phone, uid, uid);
  return jsonb_build_object('id', r.id, 'patient_code', r.patient_code);
end $$;

-- Doctor creates a patient; refuses exact duplicates (same mobile + same name) unless forced
create or replace function public.doctor_create_patient(
  p_full_name text, p_dob date, p_age int, p_gender text, p_mobile text,
  p_email text default null, p_address text default null,
  p_ec_name text default null, p_ec_phone text default null, p_force boolean default false
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.patients; dup public.patients;
begin
  if not public.is_doctor() then raise exception 'FORBIDDEN'; end if;
  if not p_force then
    select * into dup from public.patients
     where mobile = public.normalize_mobile(p_mobile) and lower(btrim(full_name)) = lower(btrim(p_full_name)) limit 1;
    if found then
      return jsonb_build_object('duplicate', true, 'id', dup.id, 'patient_code', dup.patient_code);
    end if;
  end if;
  r := public._create_patient(p_full_name, p_dob, p_age, p_gender, p_mobile, p_email, p_address, p_ec_name, p_ec_phone, null, auth.uid());
  insert into public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, patient_id)
  values (auth.uid(), 'doctor', 'patient.create', 'patient', r.id, r.id);
  return jsonb_build_object('duplicate', false, 'id', r.id, 'patient_code', r.patient_code);
end $$;

-- Signed-in patient links an existing (front-desk / public-booking) record: needs ID + mobile
create or replace function public.claim_patient(p_code text, p_mobile text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); r public.patients;
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if public.is_doctor() then raise exception 'DOCTOR_CANNOT_BE_PATIENT'; end if;
  if exists (select 1 from public.patients where user_id = uid) then raise exception 'PROFILE_EXISTS'; end if;
  select * into r from public.patients
   where patient_code = upper(btrim(p_code)) and mobile = public.normalize_mobile(p_mobile) and user_id is null
   for update;
  if not found then raise exception 'CLAIM_FAILED'; end if;
  update public.patients set user_id = uid where id = r.id;
  insert into public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, patient_id)
  values (uid, 'patient', 'patient.claim', 'patient', r.id, r.id);
  return jsonb_build_object('id', r.id, 'patient_code', r.patient_code);
end $$;

-- ---------- schedule logic -------------------------------------------------
-- Effective opening info for one chamber on one date.
create or replace function public.chamber_day_info(p_chamber uuid, p_date date)
returns table (is_open boolean, start_time time, end_time time, slot_minutes int, max_patients int, note text)
language plpgsql stable security definer set search_path = public as $$
declare ex public.chamber_exceptions; sc public.chamber_schedules;
begin
  if not exists (select 1 from public.chambers where id = p_chamber and is_active) then
    return query select false, null::time, null::time, null::int, null::int, 'Chamber unavailable'::text; return;
  end if;
  select * into ex from public.chamber_exceptions where chamber_id = p_chamber and exception_date = p_date;
  if found then
    if ex.is_closed then
      return query select false, null::time, null::time, null::int, null::int, ex.note; return;
    end if;
    return query select true, ex.start_time, ex.end_time, ex.slot_minutes::int, ex.max_patients::int, ex.note; return;
  end if;
  select * into sc from public.chamber_schedules
   where chamber_id = p_chamber and weekday = extract(dow from p_date)::int and is_active;
  if not found then
    return query select false, null::time, null::time, null::int, null::int, null::text; return;
  end if;
  return query select true, sc.start_time, sc.end_time, sc.slot_minutes::int, sc.max_patients::int, null::text;
end $$;

-- number of bookings that still occupy capacity
create or replace function public._active_count(p_chamber uuid, p_date date) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.appointments
   where chamber_id = p_chamber and appointment_date = p_date and status not in ('cancelled', 'no_show') $$;

-- Public: schedule for a day (default today) across all active chambers
create or replace function public.public_schedule(p_date date default null)
returns table (chamber_id uuid, ordinal smallint, name text, address text, phone text, map_url text,
               is_open boolean, start_time time, end_time time, slot_minutes int, note text, is_full boolean)
language sql stable security definer set search_path = public as $$
  select c.id, c.ordinal, c.name, c.address, c.phone, c.map_url,
         i.is_open, i.start_time, i.end_time, i.slot_minutes, i.note,
         case when not i.is_open then false
              when i.slot_minutes is not null then
                public._active_count(c.id, d.day) >= greatest(
                  (extract(epoch from (i.end_time - i.start_time)) / 60 / i.slot_minutes)::int, 1)
              when i.max_patients is not null then public._active_count(c.id, d.day) >= i.max_patients
              else false end
    from public.chambers c
   cross join (select coalesce(p_date, public.clinic_today()) as day) d
   cross join lateral public.chamber_day_info(c.id, d.day) i
   where c.is_active
   order by c.ordinal $$;

-- Public: bookable dates for a chamber within the booking window
create or replace function public.bookable_dates(p_chamber uuid)
returns table (day date, start_time time, end_time time, slot_minutes int, remaining int, is_full boolean)
language plpgsql stable security definer set search_path = public as $$
declare s public.doctor_settings; today date := public.clinic_today(); d date; i record; cap int; used int;
begin
  select * into s from public.doctor_settings limit 1;
  if not s.booking_enabled then return; end if;
  for d in select g::date from generate_series(today, today + s.booking_window_days, interval '1 day') g loop
    select * into i from public.chamber_day_info(p_chamber, d);
    continue when not i.is_open;
    if d = today and public.clinic_now_time() >= (i.end_time - make_interval(mins => s.same_day_cutoff_minutes)) then
      continue;
    end if;
    used := public._active_count(p_chamber, d);
    cap := case when i.slot_minutes is not null
                then greatest((extract(epoch from (i.end_time - i.start_time)) / 60 / i.slot_minutes)::int, 1)
                else i.max_patients end;
    day := d; start_time := i.start_time; end_time := i.end_time; slot_minutes := i.slot_minutes;
    remaining := case when cap is null then null else greatest(cap - used, 0) end;
    is_full := cap is not null and used >= cap;
    return next;
  end loop;
end $$;

-- Public: slots for one date
create or replace function public.available_slots(p_chamber uuid, p_date date)
returns table (slot_time time, available boolean)
language plpgsql stable security definer set search_path = public as $$
declare i record; t time; today date := public.clinic_today(); nowt time := public.clinic_now_time();
begin
  select * into i from public.chamber_day_info(p_chamber, p_date);
  if not coalesce(i.is_open, false) or i.slot_minutes is null then return; end if;
  t := i.start_time;
  while t + make_interval(mins => i.slot_minutes) <= i.end_time loop
    slot_time := t;
    available := not exists (select 1 from public.appointments a
                              where a.chamber_id = p_chamber and a.appointment_date = p_date
                                and a.slot_time = t and a.status not in ('cancelled', 'no_show'))
                 and not (p_date = today and t <= nowt)
                 and p_date >= today;
    return next;
    t := t + make_interval(mins => i.slot_minutes);
  end loop;
end $$;

-- ---------- booking core -----------------------------------------------------
-- All business rules live here, inside one transaction, serialised per (chamber, date)
-- with an advisory lock. Queue numbers are assigned inside the lock => strictly
-- first-come-first-served and independent for each chamber + date.
create or replace function public._book_appointment(
  p_chamber uuid, p_date date, p_slot time,
  p_full_name text, p_dob date, p_age int, p_gender text, p_mobile text, p_patient_code text,
  p_known_patient uuid, p_source text, p_idem text, p_reason text, p_override boolean
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s public.doctor_settings; i record; pat public.patients; ch public.chambers; ap public.appointments;
  today date := public.clinic_today(); is_new boolean := false; matched_by text := 'new';
  cap int; qn int; slot time := p_slot; mob text := public.normalize_mobile(p_mobile);
begin
  select * into s from public.doctor_settings limit 1;

  -- Idempotency: an identical retry returns the original result instead of a duplicate
  if p_idem is not null then
    select * into ap from public.appointments where idempotency_key = p_idem;
    if found then
      select * into pat from public.patients where id = ap.patient_id;
      select * into ch from public.chambers where id = ap.chamber_id;
      return jsonb_build_object('appointment_id', ap.id, 'appointment_code', ap.appointment_code, 'status', ap.status,
        'queue_number', ap.queue_number, 'chamber_name', ch.name, 'appointment_date', ap.appointment_date,
        'slot_time', ap.slot_time, 'booked_at', ap.created_at, 'patient_name', pat.full_name,
        'patient_code', pat.patient_code, 'is_new_patient', false, 'idempotent', true);
    end if;
  end if;

  select * into ch from public.chambers where id = p_chamber and is_active;
  if not found then raise exception 'CHAMBER_NOT_FOUND'; end if;

  -- serialise bookings for this chamber + date
  perform pg_advisory_xact_lock(hashtextextended(p_chamber::text || p_date::text, 0));

  if not p_override then
    if not s.booking_enabled then raise exception 'BOOKING_DISABLED'; end if;
    if p_date < today or p_date > today + s.booking_window_days then raise exception 'DATE_OUT_OF_RANGE'; end if;
  end if;

  select * into i from public.chamber_day_info(p_chamber, p_date);
  if not i.is_open and not p_override then raise exception 'CHAMBER_CLOSED'; end if;

  if i.is_open then
    if p_date = today and not p_override
       and public.clinic_now_time() >= (i.end_time - make_interval(mins => s.same_day_cutoff_minutes)) then
      raise exception 'DAY_ENDED';
    end if;
    if i.slot_minutes is not null then
      if slot is null then raise exception 'SLOT_REQUIRED'; end if;
      if slot < i.start_time or slot + make_interval(mins => i.slot_minutes) > i.end_time
         or (extract(epoch from (slot - i.start_time)) / 60)::int % i.slot_minutes <> 0 then
        raise exception 'SLOT_INVALID';
      end if;
      if p_date = today and slot <= public.clinic_now_time() and not p_override then raise exception 'SLOT_PAST'; end if;
      if exists (select 1 from public.appointments where chamber_id = p_chamber and appointment_date = p_date
                  and slot_time = slot and status not in ('cancelled', 'no_show')) then
        raise exception 'SLOT_TAKEN';
      end if;
    else
      slot := null;
      if i.max_patients is not null and not p_override and public._active_count(p_chamber, p_date) >= i.max_patients then
        raise exception 'DAY_FULL';
      end if;
    end if;
  else
    slot := null; -- doctor override on a closed day => walk-in entry
  end if;

  -- Resolve the patient
  if p_known_patient is not null then
    select * into pat from public.patients where id = p_known_patient;
    if not found then raise exception 'PATIENT_NOT_FOUND'; end if;
    matched_by := 'known';
  elsif p_patient_code is not null and btrim(p_patient_code) <> '' then
    select * into pat from public.patients where patient_code = upper(btrim(p_patient_code)) and mobile = mob;
    if not found then raise exception 'PATIENT_MISMATCH'; end if;
    matched_by := 'code';
  else
    select * into pat from public.patients
     where mobile = mob and lower(btrim(full_name)) = lower(btrim(p_full_name))
     order by created_at limit 1;
    if found then
      matched_by := 'name_mobile';
    else
      pat := public._create_patient(p_full_name, p_dob, p_age, p_gender, mob, null, null, null, null, null, null);
      is_new := true;
    end if;
  end if;

  if exists (select 1 from public.appointments where patient_id = pat.id and chamber_id = p_chamber
              and appointment_date = p_date and status in ('pending', 'confirmed', 'waiting', 'in_progress')) then
    raise exception 'DUPLICATE_APPOINTMENT';
  end if;

  select coalesce(max(queue_number), 0) + 1 into qn from public.appointments
   where chamber_id = p_chamber and appointment_date = p_date;

  begin
    insert into public.appointments (patient_id, chamber_id, appointment_date, slot_time, queue_number, status,
                                     source, reason, idempotency_key, created_at)
    values (pat.id, p_chamber, p_date, slot, qn,
            (case when p_source = 'doctor' or s.auto_confirm then 'confirmed' else 'pending' end)::public.appointment_status,
            p_source, nullif(btrim(p_reason), ''), p_idem, clock_timestamp())
    returning * into ap;
  exception when unique_violation then
    raise exception 'SLOT_TAKEN';
  end;

  return jsonb_build_object(
    'appointment_id', ap.id, 'appointment_code', ap.appointment_code, 'status', ap.status,
    'queue_number', ap.queue_number, 'chamber_name', ch.name, 'appointment_date', ap.appointment_date,
    'slot_time', ap.slot_time, 'booked_at', ap.created_at, 'patient_name', pat.full_name,
    -- never reveal an existing patient's full ID to an unauthenticated booker who matched by name+mobile
    'patient_code', case when matched_by = 'name_mobile' and p_source = 'public'
                         then 'DNT-' || split_part(pat.patient_code, '-', 2) || '-••••' || right(pat.patient_code, 2)
                         else pat.patient_code end,
    'is_new_patient', is_new, 'idempotent', false);
end $$;

-- Public booking entry point: callable ONLY with the service role (from our server action,
-- after validation + rate limiting). Anonymous clients cannot call it directly.
create or replace function public.book_appointment(
  p_chamber uuid, p_date date, p_slot time, p_full_name text, p_dob date, p_age int, p_gender text,
  p_mobile text, p_patient_code text, p_known_patient uuid, p_source text, p_idem text, p_reason text
) returns jsonb
language sql security definer set search_path = public as $$
  select public._book_appointment(p_chamber, p_date, p_slot, p_full_name, p_dob, p_age, p_gender, p_mobile,
                                  p_patient_code, p_known_patient, p_source, p_idem, p_reason, false) $$;

-- Doctor books for an existing patient (profile page / walk-ins). Rules may be overridden.
create or replace function public.doctor_book_appointment(
  p_patient uuid, p_chamber uuid, p_date date, p_slot time, p_reason text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_doctor() then raise exception 'FORBIDDEN'; end if;
  return public._book_appointment(p_chamber, p_date, p_slot, null, null, null, null, null, null,
                                  p_patient, 'doctor', null, p_reason, true);
end $$;

-- Patient cancels their own not-yet-started appointment
create or replace function public.cancel_my_appointment(p_appointment uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.appointments a set status = 'cancelled', status_changed_at = now()
   where a.id = p_appointment and a.status in ('pending', 'confirmed')
     and a.patient_id in (select id from public.patients where user_id = auth.uid());
  if not found then raise exception 'CANNOT_CANCEL'; end if;
end $$;

-- Patient sees only a COUNT of people ahead (never identities)
create or replace function public.my_queue_ahead(p_appointment uuid) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from public.appointments o
   join public.appointments me on me.id = p_appointment
   join public.patients p on p.id = me.patient_id and p.user_id = auth.uid()
  where o.chamber_id = me.chamber_id and o.appointment_date = me.appointment_date
    and o.queue_number < me.queue_number and o.status in ('pending', 'confirmed', 'waiting', 'in_progress') $$;

-- Status transitions: timestamps maintained server-side
create or replace function public.appointment_status_guard() returns trigger
language plpgsql as $$
begin
  if new.status is distinct from old.status then
    new.status_changed_at := now();
    if new.status = 'in_progress' and new.started_at is null then new.started_at := now(); end if;
    if new.status = 'completed' then new.completed_at := now(); end if;
  end if;
  return new;
end $$;
create trigger trg_appointment_status before update on public.appointments
  for each row execute function public.appointment_status_guard();

-- ---------- doctor-only search & stats -------------------------------------
create or replace function public.search_patients(p_q text, p_limit int default 20, p_offset int default 0)
returns table (id uuid, patient_code text, full_name text, mobile text, gender text, last_visit date)
language plpgsql stable security invoker set search_path = public, extensions as $$
declare t text; digits text;
begin
  if not public.is_doctor() then raise exception 'FORBIDDEN'; end if;
  t := btrim(coalesce(p_q, ''));
  if char_length(t) < 1 then return; end if;
  t := replace(replace(replace(t, '\', '\\'), '%', '\%'), '_', '\_');
  digits := regexp_replace(regexp_replace(coalesce(p_q, ''), '\D', '', 'g'), '^88(?=01)', '');
  return query
    select p.id, p.patient_code, p.full_name, p.mobile, p.gender,
           (select max(a.appointment_date) from public.appointments a where a.patient_id = p.id and a.status = 'completed')
      from public.patients p
     where p.full_name ilike '%' || t || '%'
        or p.patient_code ilike '%' || t || '%'
        or (char_length(digits) >= 3 and p.mobile like '%' || digits || '%')
     order by (upper(p.patient_code) = upper(btrim(p_q))) desc,
              (p.full_name ilike t || '%') desc,
              similarity(p.full_name, btrim(p_q)) desc,
              p.full_name
     limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0);
end $$;

create or replace function public.doctor_dashboard(p_date date default null) returns jsonb
language plpgsql stable security invoker set search_path = public as $$
declare d date := coalesce(p_date, public.clinic_today());
begin
  if not public.is_doctor() then raise exception 'FORBIDDEN'; end if;
  return jsonb_build_object(
    'date', d,
    'total_patients', (select count(*) from public.patients),
    'today_total',  (select count(*) from public.appointments where appointment_date = d and status <> 'cancelled'),
    'pending',      (select count(*) from public.appointments where appointment_date = d and status = 'pending'),
    'confirmed',    (select count(*) from public.appointments where appointment_date = d and status = 'confirmed'),
    'waiting',      (select count(*) from public.appointments where appointment_date = d and status = 'waiting'),
    'in_progress',  (select count(*) from public.appointments where appointment_date = d and status = 'in_progress'),
    'completed',    (select count(*) from public.appointments where appointment_date = d and status = 'completed'),
    'last_7_days',  (select coalesce(jsonb_agg(jsonb_build_object('day', g::date,
                       'count', (select count(*) from public.appointments a where a.appointment_date = g::date and a.status <> 'cancelled'))
                       order by g), '[]'::jsonb)
                     from generate_series(d - 6, d, interval '1 day') g)
  );
end $$;

-- ---------- audit logging -------------------------------------------------
create or replace function public._audit() returns trigger
language plpgsql security definer set search_path = public as $$
declare role_txt text; d public.patient_documents;
begin
  select role::text into role_txt from public.profiles where id = auth.uid();
  if tg_table_name = 'patient_documents' then
    if tg_op = 'DELETE' then d := old; else d := new; end if;
    insert into public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, patient_id, metadata)
    values (auth.uid(), coalesce(role_txt, 'system'), 'document.' || lower(tg_op), 'document', d.id, d.patient_id,
            jsonb_build_object('category', d.category, 'file_name', d.file_name));
  elsif tg_table_name = 'patients' then
    insert into public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, patient_id, metadata)
    values (auth.uid(), coalesce(role_txt, 'system'), 'patient.update', 'patient', new.id, new.id,
            jsonb_build_object('changed', (select coalesce(jsonb_agg(key), '[]'::jsonb)
               from jsonb_each(to_jsonb(new)) n join jsonb_each(to_jsonb(old)) o using (key)
              where n.value is distinct from o.value and key <> 'updated_at')));
  elsif tg_table_name = 'appointments' then
    insert into public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, patient_id, metadata)
    values (auth.uid(), coalesce(role_txt, 'system'), 'appointment.status', 'appointment', new.id, new.patient_id,
            jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  return null;
end $$;

create trigger trg_audit_documents after insert or delete on public.patient_documents
  for each row execute function public._audit();
create trigger trg_audit_patients after update on public.patients
  for each row when (old.* is distinct from new.*) execute function public._audit();
create trigger trg_audit_appointments after update on public.appointments
  for each row when (old.status is distinct from new.status) execute function public._audit();

-- ---------- rate limiting (service role only) ------------------------------
create or replace function public.rate_limit_hit(p_key text, p_max int, p_window_seconds int) returns boolean
language plpgsql security definer set search_path = public as $$
declare c int;
begin
  insert into public.rate_limits as r (key, window_start, count) values (p_key, now(), 1)
  on conflict (key) do update set
    window_start = case when r.window_start < now() - make_interval(secs => p_window_seconds) then now() else r.window_start end,
    count        = case when r.window_start < now() - make_interval(secs => p_window_seconds) then 1 else r.count + 1 end
  returning count into c;
  if random() < 0.01 then delete from public.rate_limits where window_start < now() - interval '1 day'; end if;
  return c <= p_max;
end $$;

-- ---------- function privileges ------------------------------------------------
-- Start from nothing, then grant exactly what each caller needs.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.prokind = 'f' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
  end loop;
end $$;

-- anonymous website visitors (read-only public data)
grant execute on function public.public_schedule(date)         to anon, authenticated;
grant execute on function public.bookable_dates(uuid)           to anon, authenticated;
grant execute on function public.available_slots(uuid, date)    to anon, authenticated;
-- RLS helper used inside policies
grant execute on function public.is_doctor()                    to anon, authenticated;
grant execute on function public.clinic_today()                 to anon, authenticated;
-- signed-in users
grant execute on function public.create_my_patient(text, date, int, text, text, text, text, text, text) to authenticated;
grant execute on function public.claim_patient(text, text)       to authenticated;
grant execute on function public.cancel_my_appointment(uuid)     to authenticated;
grant execute on function public.my_queue_ahead(uuid)            to authenticated;
-- doctor (each function re-checks is_doctor())
grant execute on function public.doctor_create_patient(text, date, int, text, text, text, text, text, text, boolean) to authenticated;
grant execute on function public.doctor_book_appointment(uuid, uuid, date, time, text) to authenticated;
grant execute on function public.search_patients(text, int, int) to authenticated;
grant execute on function public.doctor_dashboard(date)          to authenticated;
-- service role only (called from server actions)
grant execute on function public.book_appointment(uuid, date, time, text, date, int, text, text, text, uuid, text, text, text) to service_role;
grant execute on function public.rate_limit_hit(text, int, int)  to service_role;
