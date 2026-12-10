-- =====================================================================
-- 0001_schema.sql  —  Tables, constraints, indexes
-- Dental Clinic Platform. Run migrations in numeric order.
-- =====================================================================
create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------- Enums ----------------------------------------------------
create type public.user_role as enum ('patient', 'doctor');
create type public.appointment_status as enum
  ('pending', 'confirmed', 'waiting', 'in_progress', 'completed', 'cancelled', 'no_show');
create type public.document_category as enum
  ('prescription', 'xray', 'medical_report', 'lab_report', 'treatment', 'other');

-- ---------- Generic trigger: updated_at -------------------------------
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

-- ---------- profiles (1:1 with auth.users) ---------------------------
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  role        public.user_role not null default 'patient',
  full_name   text check (full_name is null or char_length(full_name) <= 120),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger trg_profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ---------- patient ID counter (one row per year) --------------------
create table public.patient_id_counters (
  year        int primary key,
  last_value  int not null check (last_value >= 0)
);

-- ---------- patients ---------------------------------------------------
create table public.patients (
  id                       uuid primary key default gen_random_uuid(),
  patient_code             text not null unique
                             check (patient_code ~ '^DNT-[0-9]{4}-[0-9]{6,}$'),
  user_id                  uuid unique references auth.users(id) on delete set null,
  full_name                text not null check (char_length(btrim(full_name)) between 2 and 120),
  dob                      date check (dob is null or (dob <= current_date and dob > date '1900-01-01')),
  approx_age               smallint check (approx_age between 0 and 120),
  age_recorded_on          date not null default current_date,
  gender                   text check (gender in ('male', 'female', 'other')),
  mobile                   text not null check (mobile ~ '^\+?[0-9]{8,15}$'),
  email                    text check (email is null or char_length(email) <= 254),
  address                  text check (address is null or char_length(address) <= 500),
  emergency_contact_name   text check (emergency_contact_name is null or char_length(emergency_contact_name) <= 120),
  emergency_contact_phone  text check (emergency_contact_phone is null or emergency_contact_phone ~ '^\+?[0-9]{8,15}$'),
  created_by               uuid references auth.users(id) on delete set null,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now(),
  constraint patients_age_or_dob check (dob is not null or approx_age is not null)
);
create index patients_name_trgm   on public.patients using gin (full_name extensions.gin_trgm_ops);
create index patients_code_trgm   on public.patients using gin (patient_code extensions.gin_trgm_ops);
create index patients_mobile_trgm on public.patients using gin (mobile extensions.gin_trgm_ops);
create index patients_mobile_idx  on public.patients (mobile);
create index patients_created_idx on public.patients (created_at desc, id);
create trigger trg_patients_touch before update on public.patients
  for each row execute function public.touch_updated_at();

-- ---------- chambers (the clinic locations; exactly 3 positions) ------
create table public.chambers (
  id          uuid primary key default gen_random_uuid(),
  ordinal    smallint not null unique check (ordinal between 1 and 3),
  name        text not null check (char_length(name) between 1 and 120),
  address     text not null default '' check (char_length(address) <= 500),
  phone       text check (phone is null or char_length(phone) <= 30),
  map_url     text check (map_url is null or map_url ~* '^https?://'),
  notes       text check (notes is null or char_length(notes) <= 500),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger trg_chambers_touch before update on public.chambers
  for each row execute function public.touch_updated_at();

-- Weekly schedule. weekday: 0 = Sunday ... 6 = Saturday.
-- slot_minutes NULL  => walk-in / first-come-first-served queue (no time slots)
-- slot_minutes set   => bookable time slots
create table public.chamber_schedules (
  id            uuid primary key default gen_random_uuid(),
  chamber_id    uuid not null references public.chambers(id) on delete cascade,
  weekday       smallint not null check (weekday between 0 and 6),
  start_time    time not null,
  end_time      time not null,
  slot_minutes  smallint check (slot_minutes between 5 and 240),
  max_patients  smallint check (max_patients > 0),
  is_active     boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (chamber_id, weekday),
  check (end_time > start_time)
);
create trigger trg_schedules_touch before update on public.chamber_schedules
  for each row execute function public.touch_updated_at();

-- Temporary unavailability / holidays / special-hours days.
create table public.chamber_exceptions (
  id              uuid primary key default gen_random_uuid(),
  chamber_id      uuid not null references public.chambers(id) on delete cascade,
  exception_date  date not null,
  is_closed       boolean not null default true,
  start_time      time,
  end_time        time,
  slot_minutes    smallint check (slot_minutes between 5 and 240),
  max_patients    smallint check (max_patients > 0),
  note            text check (note is null or char_length(note) <= 200),
  created_at      timestamptz not null default now(),
  unique (chamber_id, exception_date),
  check (is_closed or (start_time is not null and end_time is not null and end_time > start_time))
);

-- ---------- doctor_settings (singleton) ------------------------------
-- Holds ONLY information that is public on the website plus booking rules.
create table public.doctor_settings (
  singleton                 boolean primary key default true check (singleton),
  doctor_name               text not null default 'Dr. Your Name',
  designation               text not null default 'Dental Surgeon',
  specialization            text not null default 'General & Cosmetic Dentistry',
  intro                     text not null default 'Gentle, precise dental care across three convenient chambers.',
  bio                       text not null default '',
  qualifications            jsonb not null default '[]'::jsonb,   -- [{ "degree": "", "institution": "", "year": "" }]
  specializations           text[] not null default '{}',
  achievements              text[] not null default '{}',
  experience_years          smallint check (experience_years between 0 and 80),
  portrait_path             text,                                  -- path inside public bucket "site-assets"
  clinic_name               text not null default 'Dental Care',
  contact_phone             text,
  contact_whatsapp          text,
  contact_email             text,
  timezone                  text not null default 'Asia/Dhaka',
  booking_enabled           boolean not null default true,
  auto_confirm              boolean not null default false,
  booking_window_days       smallint not null default 30 check (booking_window_days between 1 and 180),
  same_day_cutoff_minutes   smallint not null default 0 check (same_day_cutoff_minutes between 0 and 600),
  patient_uploads_enabled   boolean not null default true,
  max_upload_mb             smallint not null default 10 check (max_upload_mb between 1 and 15),
  updated_at                timestamptz not null default now()
);
create trigger trg_settings_touch before update on public.doctor_settings
  for each row execute function public.touch_updated_at();

-- ---------- appointments ----------------------------------------------
create sequence public.appointment_code_seq;

create table public.appointments (
  id                uuid primary key default gen_random_uuid(),
  appointment_code  text not null unique
                      default ('APT-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.appointment_code_seq')::text, 6, '0')),
  patient_id        uuid not null references public.patients(id) on delete restrict,
  chamber_id        uuid not null references public.chambers(id) on delete restrict,
  appointment_date  date not null,
  slot_time         time,                      -- NULL for walk-in queue
  queue_number      int not null check (queue_number > 0),
  status            public.appointment_status not null default 'pending',
  source            text not null default 'public' check (source in ('public', 'portal', 'doctor')),
  reason            text check (reason is null or char_length(reason) <= 500),
  idempotency_key   text unique check (idempotency_key is null or char_length(idempotency_key) <= 100),
  created_at        timestamptz not null default now(),   -- booking time: drives first-come-first-served
  updated_at        timestamptz not null default now(),
  status_changed_at timestamptz not null default now(),
  started_at        timestamptz,
  completed_at      timestamptz,
  constraint appointments_queue_unique unique (chamber_id, appointment_date, queue_number)
);
-- Race-condition safety nets (the booking function also takes an advisory lock):
create unique index appointments_slot_unique on public.appointments (chamber_id, appointment_date, slot_time)
  where slot_time is not null and status not in ('cancelled', 'no_show');
create unique index appointments_active_dup on public.appointments (patient_id, chamber_id, appointment_date)
  where status in ('pending', 'confirmed', 'waiting', 'in_progress');
create index appointments_queue_idx   on public.appointments (appointment_date, chamber_id, queue_number);
create index appointments_created_idx on public.appointments (appointment_date, created_at);
create index appointments_patient_idx on public.appointments (patient_id, appointment_date desc);
create index appointments_status_idx  on public.appointments (appointment_date, status);
create trigger trg_appointments_touch before update on public.appointments
  for each row execute function public.touch_updated_at();

-- ---------- patient_documents -----------------------------------------
create table public.patient_documents (
  id             uuid primary key default gen_random_uuid(),
  patient_id     uuid not null references public.patients(id) on delete cascade,
  category       public.document_category not null,
  title          text check (title is null or char_length(title) <= 150),
  description    text check (description is null or char_length(description) <= 1000),
  clinical_notes text check (clinical_notes is null or char_length(clinical_notes) <= 4000),
  storage_path   text not null unique,
  file_name      text not null check (char_length(file_name) <= 255),
  mime_type      text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size_bytes     bigint not null check (size_bytes > 0 and size_bytes <= 15728640),
  appointment_id uuid references public.appointments(id) on delete set null,
  uploaded_by    uuid references auth.users(id) on delete set null,
  uploader_role  public.user_role not null,
  created_at     timestamptz not null default now(),
  check (storage_path like patient_id::text || '/%')
);
create index documents_patient_idx on public.patient_documents (patient_id, category, created_at desc);

-- ---------- audit_logs -------------------------------------------------
create table public.audit_logs (
  id           bigint generated always as identity primary key,
  actor_id     uuid,
  actor_role   text,
  action       text not null,
  entity_type  text not null,
  entity_id    uuid,
  patient_id   uuid,
  metadata     jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now()
);
create index audit_patient_idx on public.audit_logs (patient_id, created_at desc);
create index audit_created_idx on public.audit_logs (created_at desc);

-- ---------- rate_limits (used by server actions, service role only) ---
create table public.rate_limits (
  key           text primary key,
  window_start  timestamptz not null default now(),
  count         int not null default 0
);
