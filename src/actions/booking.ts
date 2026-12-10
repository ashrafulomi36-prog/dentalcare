"use server";

import { bookingSchema } from "@/lib/validators";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { allow, limitByClient } from "@/lib/rate-limit";
import { getSessionUser } from "@/lib/auth";
import type { ActionResult } from "@/lib/types";

export interface BookingConfirmation {
  appointment_id: string;
  appointment_code: string;
  status: string;
  queue_number: number;
  chamber_name: string;
  appointment_date: string;
  slot_time: string | null;
  booked_at: string;
  patient_name: string;
  patient_code: string;
  is_new_patient: boolean;
}

const MESSAGES: Record<string, string> = {
  BOOKING_DISABLED: "Online booking is currently paused. Please call the clinic.",
  CHAMBER_NOT_FOUND: "That chamber is not available.",
  DATE_OUT_OF_RANGE: "That date is not open for booking.",
  CHAMBER_CLOSED: "The chamber is closed on that date. Please choose another day.",
  DAY_ENDED: "Booking for today has closed. Please choose another day.",
  DAY_FULL: "That day is fully booked. Please choose another date.",
  SLOT_REQUIRED: "Please choose a time slot.",
  SLOT_INVALID: "That time slot is not valid.",
  SLOT_PAST: "That time has already passed. Please choose a later slot.",
  SLOT_TAKEN: "Sorry, that slot was just taken. Please choose another time.",
  PATIENT_MISMATCH: "We couldn't match that Patient ID with that mobile number. Check both, or leave the ID blank.",
  DUPLICATE_APPOINTMENT: "You already have an active appointment at this chamber on that date.",
};

export async function submitBooking(input: unknown): Promise<ActionResult<BookingConfirmation>> {
  const parsed = bookingSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: issue.message, field: String(issue.path[0] ?? "") };
  }
  const v = parsed.data;
  if (v.website) return { ok: false, error: "Could not submit the request." }; // honeypot

  if (!(await limitByClient("booking", 6, 600)) || !(await allow(`booking-mobile:${v.mobile}`, 4, 3600))) {
    return { ok: false, error: "Too many attempts. Please wait a few minutes and try again." };
  }

  // A signed-in PATIENT booking from their portal is attached to their own record (never trusting a client-sent id).
  let knownPatient: string | null = null;
  let source: "public" | "portal" = "public";
  const session = await getSessionUser();
  if (session?.role === "patient") {
    const supabase = await createClient();
    const { data } = await supabase.from("patients").select("id").eq("user_id", session.user.id).maybeSingle();
    if (data?.id) { knownPatient = data.id; source = "portal"; }
  }

  const { data, error } = await createAdminClient().rpc("book_appointment", {
    p_chamber: v.chamberId,
    p_date: v.date,
    p_slot: v.slot ?? null,
    p_full_name: v.fullName,
    p_dob: v.dob ?? null,
    p_age: v.age ?? null,
    p_gender: null,
    p_mobile: v.mobile,
    p_patient_code: knownPatient ? null : v.patientCode ?? null,
    p_known_patient: knownPatient,
    p_source: source,
    p_idem: v.idempotencyKey,
    p_reason: v.reason ?? null,
  });

  if (error) {
    const code = Object.keys(MESSAGES).find((c) => error.message.includes(c));
    if (!code) console.error("[booking] unexpected error", error.message);
    return { ok: false, error: code ? MESSAGES[code] : "We couldn't complete your booking. Please try again." };
  }
  return { ok: true, data: data as BookingConfirmation };
}
