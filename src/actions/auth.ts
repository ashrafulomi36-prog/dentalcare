"use server";

import { createClient } from "@/lib/supabase/server";
import { limitByClient } from "@/lib/rate-limit";
import { loginSchema, registerSchema, patientFormSchema, mobileSchema } from "@/lib/validators";
import { getSessionUser } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import type { ActionResult } from "@/lib/types";

const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export async function registerPatient(input: unknown): Promise<ActionResult<{ needsConfirmation: boolean }>> {
  const p = registerSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message, field: String(p.error.issues[0].path[0]) };
  if (!(await limitByClient("register", 5, 3600))) return { ok: false, error: "Too many attempts. Please try again later." };
  const supabase = await createClient();
  // NOTE: the role is never read from user input. The DB trigger always creates role = 'patient'.
  const { data, error } = await supabase.auth.signUp({
    email: p.data.email,
    password: p.data.password,
    options: { data: { full_name: p.data.fullName }, emailRedirectTo: `${siteUrl()}/auth/callback?next=/portal` },
  });
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: { needsConfirmation: !data.session } };
}

async function signIn(input: unknown, expect: "patient" | "doctor"): Promise<ActionResult<{ redirectTo: string }>> {
  const p = loginSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message, field: String(p.error.issues[0].path[0]) };
  if (!(await limitByClient(`login-${expect}`, 10, 600))) return { ok: false, error: "Too many attempts. Please wait a few minutes." };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(p.data);
  if (error || !data.user) return { ok: false, error: "Incorrect email or password." };
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
  const role = profile?.role ?? "patient";
  if (expect === "doctor" && role !== "doctor") {
    await supabase.auth.signOut();
    return { ok: false, error: "Incorrect email or password." };
  }
  if (expect === "patient" && role === "doctor") {
    await supabase.auth.signOut();
    return { ok: false, error: "Doctors sign in from the doctor login page." };
  }
  return { ok: true, data: { redirectTo: expect === "doctor" ? "/doctor" : "/portal" } };
}
export const loginPatient = async (input: unknown) => signIn(input, "patient");
export const loginDoctor = async (input: unknown) => signIn(input, "doctor");

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
}

const RPC_ERRORS: Record<string, string> = {
  PROFILE_EXISTS: "Your profile already exists.",
  CLAIM_FAILED: "We couldn't match that Patient ID with that mobile number.",
  NOT_AUTHENTICATED: "Please sign in again.",
};
const rpcMessage = (m: string) => Object.entries(RPC_ERRORS).find(([k]) => m.includes(k))?.[1] ?? "Something went wrong. Please try again.";

export async function completeProfile(input: unknown): Promise<ActionResult<{ patientCode: string }>> {
  const session = await getSessionUser();
  if (!session || session.role !== "patient") return { ok: false, error: "Please sign in." };
  const p = patientFormSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message, field: String(p.error.issues[0].path[0]) };
  const v = p.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_my_patient", {
    p_full_name: v.fullName, p_dob: v.dob ?? null, p_age: v.age ?? null, p_gender: v.gender ?? null, p_mobile: v.mobile,
    p_email: v.email ?? session.user.email ?? null, p_address: v.address ?? null,
    p_ec_name: v.emergencyName ?? null, p_ec_phone: v.emergencyPhone ?? null,
  });
  if (error) return { ok: false, error: rpcMessage(error.message) };
  revalidatePath("/portal");
  return { ok: true, data: { patientCode: (data as { patient_code: string }).patient_code } };
}

export async function claimProfile(input: { code: string; mobile: string }): Promise<ActionResult> {
  const session = await getSessionUser();
  if (!session || session.role !== "patient") return { ok: false, error: "Please sign in." };
  const mobile = mobileSchema.safeParse(input.mobile);
  if (!mobile.success) return { ok: false, error: mobile.error.issues[0].message, field: "mobile" };
  if (!/^DNT-\d{4}-\d{6,}$/i.test(input.code.trim())) return { ok: false, error: "ID looks like DNT-2026-000123", field: "code" };
  if (!(await limitByClient("claim", 5, 3600))) return { ok: false, error: "Too many attempts. Please try again later." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("claim_patient", { p_code: input.code, p_mobile: mobile.data });
  if (error) return { ok: false, error: rpcMessage(error.message) };
  revalidatePath("/portal");
  return { ok: true };
}
