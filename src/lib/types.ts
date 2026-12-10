export type AppointmentStatus = "pending" | "confirmed" | "waiting" | "in_progress" | "completed" | "cancelled" | "no_show";
export type DocumentCategory = "prescription" | "xray" | "medical_report" | "lab_report" | "treatment" | "other";

export interface Patient {
  id: string;
  patient_code: string;
  user_id: string | null;
  full_name: string;
  dob: string | null;
  approx_age: number | null;
  age_recorded_on: string;
  gender: "male" | "female" | "other" | null;
  mobile: string;
  email: string | null;
  address: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  created_at: string;
}

export interface Chamber {
  id: string;
  ordinal: number;
  name: string;
  address: string;
  phone: string | null;
  map_url: string | null;
  notes: string | null;
  is_active: boolean;
}

export interface ChamberSchedule {
  id: string;
  chamber_id: string;
  weekday: number;
  start_time: string;
  end_time: string;
  slot_minutes: number | null;
  max_patients: number | null;
  is_active: boolean;
}

export interface ChamberException {
  id: string;
  chamber_id: string;
  exception_date: string;
  is_closed: boolean;
  start_time: string | null;
  end_time: string | null;
  slot_minutes: number | null;
  max_patients: number | null;
  note: string | null;
}

export interface Qualification { degree: string; institution: string; year: string }

export interface DoctorSettings {
  doctor_name: string;
  designation: string;
  specialization: string;
  intro: string;
  bio: string;
  qualifications: Qualification[];
  specializations: string[];
  achievements: string[];
  experience_years: number | null;
  portrait_path: string | null;
  clinic_name: string;
  contact_phone: string | null;
  contact_whatsapp: string | null;
  contact_email: string | null;
  timezone: string;
  booking_enabled: boolean;
  auto_confirm: boolean;
  booking_window_days: number;
  same_day_cutoff_minutes: number;
  patient_uploads_enabled: boolean;
  max_upload_mb: number;
}

export interface Appointment {
  id: string;
  appointment_code: string;
  patient_id: string;
  chamber_id: string;
  appointment_date: string;
  slot_time: string | null;
  queue_number: number;
  status: AppointmentStatus;
  source: "public" | "portal" | "doctor";
  reason: string | null;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
}

export interface AppointmentWithRefs extends Appointment {
  patients: Pick<Patient, "id" | "full_name" | "patient_code" | "mobile"> | null;
  chambers: Pick<Chamber, "id" | "name" | "ordinal"> | null;
}

export interface PatientDocument {
  id: string;
  patient_id: string;
  category: DocumentCategory;
  title: string | null;
  description: string | null;
  clinical_notes: string | null;
  storage_path: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  uploaded_by: string | null;
  uploader_role: "patient" | "doctor";
  created_at: string;
}

export interface PublicScheduleRow {
  chamber_id: string;
  ordinal: number;
  name: string;
  address: string;
  phone: string | null;
  map_url: string | null;
  is_open: boolean;
  start_time: string | null;
  end_time: string | null;
  slot_minutes: number | null;
  note: string | null;
  is_full: boolean;
}

export interface BookableDate {
  day: string;
  start_time: string;
  end_time: string;
  slot_minutes: number | null;
  remaining: number | null;
  is_full: boolean;
}

export type ActionResult<T = undefined> = { ok: true; data?: T; message?: string } | { ok: false; error: string; field?: string };
