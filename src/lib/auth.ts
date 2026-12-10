import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Patient } from "@/lib/types";

export const getSessionUser = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data: profile } = await supabase.from("profiles").select("role, full_name").eq("id", user.id).maybeSingle();
  return { user, role: (profile?.role ?? "patient") as "doctor" | "patient", fullName: profile?.full_name as string | null };
});

/** Server-side guard used by every doctor page AND every doctor server action. */
export async function requireDoctor() {
  const s = await getSessionUser();
  if (!s) redirect("/doctor/login");
  if (s.role !== "doctor") redirect("/portal");
  return s;
}

export async function assertDoctor(): Promise<{ ok: true } | { ok: false; error: string }> {
  const s = await getSessionUser();
  return s?.role === "doctor" ? { ok: true } : { ok: false, error: "You are not authorised to do that." };
}

export async function requirePatientUser() {
  const s = await getSessionUser();
  if (!s) redirect("/login");
  if (s.role === "doctor") redirect("/doctor");
  return s;
}

export async function getMyPatient(): Promise<Patient | null> {
  const s = await getSessionUser();
  if (!s) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("patients").select("*").eq("user_id", s.user.id).maybeSingle();
  return (data as Patient) ?? null;
}
