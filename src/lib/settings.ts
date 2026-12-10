import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { DoctorSettings } from "@/lib/types";
import { SITE_BUCKET } from "./constants";

export const getSettings = cache(async (): Promise<DoctorSettings> => {
  const supabase = await createClient();
  const { data } = await supabase.from("doctor_settings").select("*").maybeSingle();
  return (data ?? {
    doctor_name: "Dr. Your Name", designation: "Dental Surgeon", specialization: "General Dentistry", intro: "",
    bio: "", qualifications: [], specializations: [], achievements: [], experience_years: null, portrait_path: null,
    clinic_name: "Dental Care", contact_phone: null, contact_whatsapp: null, contact_email: null, timezone: "Asia/Dhaka",
    booking_enabled: true, auto_confirm: false, booking_window_days: 30, same_day_cutoff_minutes: 0,
    patient_uploads_enabled: true, max_upload_mb: 10,
  }) as DoctorSettings;
});

export function portraitUrl(path: string | null) {
  if (!path) return null;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${SITE_BUCKET}/${path}`;
}
