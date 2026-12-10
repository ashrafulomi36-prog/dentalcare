"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { assertDoctor, getSessionUser } from "@/lib/auth";
import type { ActionResult } from "@/lib/types";

const statusSchema = z.enum(["pending", "confirmed", "waiting", "in_progress", "completed", "cancelled", "no_show"]);

export async function setAppointmentStatus(id: string, status: string): Promise<ActionResult> {
  const g = await assertDoctor();
  if (!g.ok) return g;
  const s = statusSchema.safeParse(status);
  if (!z.string().uuid().safeParse(id).success || !s.success) return { ok: false, error: "Invalid request." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("appointments").update({ status: s.data }).eq("id", id).select("id");
  if (error || !data?.length) return { ok: false, error: "Could not update the appointment." };
  revalidatePath("/doctor");
  revalidatePath("/doctor/appointments");
  return { ok: true };
}

const ERR: Record<string, string> = {
  SLOT_TAKEN: "That slot is already taken.", SLOT_REQUIRED: "Choose a time slot.", SLOT_INVALID: "That slot is not valid.",
  DUPLICATE_APPOINTMENT: "This patient already has an active appointment at that chamber on that date.",
  CHAMBER_NOT_FOUND: "Chamber not found.",
};

export async function doctorBookAppointment(input: { patientId: string; chamberId: string; date: string; slot?: string; reason?: string }): Promise<ActionResult<{ queueNumber: number; code: string }>> {
  const g = await assertDoctor();
  if (!g.ok) return g;
  const ok = z.object({ patientId: z.string().uuid(), chamberId: z.string().uuid(), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).safeParse(input);
  if (!ok.success) return { ok: false, error: "Choose a chamber and date." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("doctor_book_appointment", {
    p_patient: input.patientId, p_chamber: input.chamberId, p_date: input.date, p_slot: input.slot || null, p_reason: input.reason?.slice(0, 500) || null,
  });
  if (error) return { ok: false, error: Object.entries(ERR).find(([k]) => error.message.includes(k))?.[1] ?? "Could not book." };
  revalidatePath("/doctor");
  revalidatePath("/doctor/appointments");
  revalidatePath(`/doctor/patients/${input.patientId}`);
  const r = data as { queue_number: number; appointment_code: string };
  return { ok: true, data: { queueNumber: r.queue_number, code: r.appointment_code } };
}

export async function cancelMyAppointment(id: string): Promise<ActionResult> {
  const s = await getSessionUser();
  if (!s) return { ok: false, error: "Please sign in." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_my_appointment", { p_appointment: id });
  if (error) return { ok: false, error: "This appointment can no longer be cancelled online." };
  revalidatePath("/portal");
  return { ok: true };
}
