"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { assertDoctor, getSessionUser } from "@/lib/auth";
import { allow } from "@/lib/rate-limit";
import { patientFormSchema } from "@/lib/validators";
import type { ActionResult, Patient } from "@/lib/types";

export interface SearchHit { id: string; patient_code: string; full_name: string; mobile: string; gender: string | null; last_visit: string | null }

/** Doctor-only. Enforced three times: here, inside the SQL function, and by RLS on `patients`. */
export async function searchPatients(query: string): Promise<ActionResult<SearchHit[]>> {
  const g = await assertDoctor();
  if (!g.ok) return g;
  const q = (query ?? "").trim().slice(0, 80);
  if (!q) return { ok: true, data: [] };
  const session = await getSessionUser();
  if (!(await allow(`search:${session!.user.id}`, 240, 60))) return { ok: false, error: "Searching too quickly — pause a moment." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("search_patients", { p_q: q, p_limit: 20, p_offset: 0 });
  if (error) return { ok: false, error: "Search failed. Please try again." };
  return { ok: true, data: (data ?? []) as SearchHit[] };
}

export async function createPatient(input: unknown, force = false): Promise<ActionResult<{ id: string; patientCode: string; duplicate: boolean }>> {
  const g = await assertDoctor();
  if (!g.ok) return g;
  const p = patientFormSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message, field: String(p.error.issues[0].path[0]) };
  const v = p.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("doctor_create_patient", {
    p_full_name: v.fullName, p_dob: v.dob ?? null, p_age: v.age ?? null, p_gender: v.gender ?? null, p_mobile: v.mobile,
    p_email: v.email ?? null, p_address: v.address ?? null, p_ec_name: v.emergencyName ?? null, p_ec_phone: v.emergencyPhone ?? null,
    p_force: force,
  });
  if (error) return { ok: false, error: "Could not create the patient." };
  const r = data as { id: string; patient_code: string; duplicate: boolean };
  if (!r.duplicate) revalidatePath("/doctor/patients");
  return { ok: true, data: { id: r.id, patientCode: r.patient_code, duplicate: r.duplicate } };
}

/** Used by both the doctor and a patient editing their own profile. RLS decides who may update what. */
export async function updatePatient(id: string, input: unknown): Promise<ActionResult> {
  const session = await getSessionUser();
  if (!session) return { ok: false, error: "Please sign in." };
  const p = patientFormSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message, field: String(p.error.issues[0].path[0]) };
  const v = p.data;
  const supabase = await createClient();
  const { data, error } = await supabase.from("patients").update({
    full_name: v.fullName, dob: v.dob ?? null, approx_age: v.dob ? null : v.age ?? null,
    age_recorded_on: new Date().toISOString().slice(0, 10), gender: v.gender ?? null, mobile: v.mobile,
    email: v.email ?? null, address: v.address ?? null,
    emergency_contact_name: v.emergencyName ?? null, emergency_contact_phone: v.emergencyPhone ?? null,
  }).eq("id", id).select("id");
  if (error) return { ok: false, error: "Could not save changes." };
  if (!data?.length) return { ok: false, error: "You don't have access to that record." };
  revalidatePath(`/doctor/patients/${id}`);
  revalidatePath("/portal");
  return { ok: true, message: "Saved" };
}

export type { Patient };
