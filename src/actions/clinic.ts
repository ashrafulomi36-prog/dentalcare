"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { assertDoctor } from "@/lib/auth";
import type { ActionResult } from "@/lib/types";

const time = z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Use HH:MM");
const refreshAll = () => { revalidatePath("/"); revalidatePath("/doctor/chambers"); revalidatePath("/doctor"); };

export async function saveChamber(id: string, input: unknown): Promise<ActionResult> {
  const g = await assertDoctor(); if (!g.ok) return g;
  const p = z.object({
    name: z.string().trim().min(1, "Name is required").max(120),
    address: z.string().trim().max(500),
    phone: z.string().trim().max(30).optional().or(z.literal("")),
    mapUrl: z.string().trim().url("Enter a valid map link").regex(/^https?:\/\//).optional().or(z.literal("")),
    notes: z.string().trim().max(500).optional().or(z.literal("")),
    isActive: z.boolean(),
  }).safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.from("chambers").update({
    name: p.data.name, address: p.data.address, phone: p.data.phone || null, map_url: p.data.mapUrl || null,
    notes: p.data.notes || null, is_active: p.data.isActive,
  }).eq("id", id);
  if (error) return { ok: false, error: "Could not save the chamber." };
  refreshAll();
  return { ok: true, message: "Chamber saved" };
}

const scheduleRow = z.object({
  weekday: z.number().int().min(0).max(6),
  enabled: z.boolean(),
  start: time, end: time,
  mode: z.enum(["queue", "slots"]),
  slotMinutes: z.number().int().min(5).max(240).nullable(),
  maxPatients: z.number().int().min(1).max(500).nullable(),
}).refine((r) => !r.enabled || r.end > r.start, { message: "Closing time must be after opening time" })
  .refine((r) => !r.enabled || r.mode !== "slots" || r.slotMinutes !== null, { message: "Choose a slot length" });

export async function saveWeeklySchedule(chamberId: string, rows: unknown): Promise<ActionResult> {
  const g = await assertDoctor(); if (!g.ok) return g;
  const p = z.array(scheduleRow).length(7).safeParse(rows);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const supabase = await createClient();
  const enabled = p.data.filter((r) => r.enabled);
  const off = p.data.filter((r) => !r.enabled).map((r) => r.weekday);
  if (off.length) {
    const { error } = await supabase.from("chamber_schedules").delete().eq("chamber_id", chamberId).in("weekday", off);
    if (error) return { ok: false, error: "Could not save the schedule." };
  }
  if (enabled.length) {
    const { error } = await supabase.from("chamber_schedules").upsert(enabled.map((r) => ({
      chamber_id: chamberId, weekday: r.weekday, start_time: r.start, end_time: r.end, is_active: true,
      slot_minutes: r.mode === "slots" ? r.slotMinutes : null, max_patients: r.mode === "queue" ? r.maxPatients : null,
    })), { onConflict: "chamber_id,weekday" });
    if (error) return { ok: false, error: "Could not save the schedule." };
  }
  refreshAll();
  return { ok: true, message: "Schedule saved" };
}

export async function addException(chamberId: string, input: unknown): Promise<ActionResult> {
  const g = await assertDoctor(); if (!g.ok) return g;
  const p = z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date"),
    closed: z.boolean(),
    start: time.optional().or(z.literal("")), end: time.optional().or(z.literal("")),
    slotMinutes: z.number().int().min(5).max(240).nullable().optional(),
    maxPatients: z.number().int().min(1).max(500).nullable().optional(),
    note: z.string().trim().max(200).optional().or(z.literal("")),
  }).refine((v) => v.closed || (v.start && v.end && v.end > v.start), { message: "Enter valid opening and closing times" }).safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const v = p.data;
  const supabase = await createClient();
  const { error } = await supabase.from("chamber_exceptions").upsert({
    chamber_id: chamberId, exception_date: v.date, is_closed: v.closed,
    start_time: v.closed ? null : v.start, end_time: v.closed ? null : v.end,
    slot_minutes: v.closed ? null : v.slotMinutes ?? null, max_patients: v.closed ? null : v.maxPatients ?? null, note: v.note || null,
  }, { onConflict: "chamber_id,exception_date" });
  if (error) return { ok: false, error: "Could not save." };
  refreshAll();
  return { ok: true, message: v.closed ? "Closure added" : "Special hours added" };
}

export async function deleteException(id: string): Promise<ActionResult> {
  const g = await assertDoctor(); if (!g.ok) return g;
  const supabase = await createClient();
  const { error } = await supabase.from("chamber_exceptions").delete().eq("id", id);
  if (error) return { ok: false, error: "Could not remove." };
  refreshAll();
  return { ok: true };
}

export async function saveSettings(input: unknown): Promise<ActionResult> {
  const g = await assertDoctor(); if (!g.ok) return g;
  const p = z.object({
    doctor_name: z.string().trim().min(2).max(120),
    designation: z.string().trim().max(160),
    specialization: z.string().trim().max(160),
    intro: z.string().trim().max(400),
    bio: z.string().trim().max(4000),
    qualifications: z.array(z.object({ degree: z.string().trim().max(120), institution: z.string().trim().max(160), year: z.string().trim().max(10) })).max(15),
    specializations: z.array(z.string().trim().min(1).max(80)).max(20),
    achievements: z.array(z.string().trim().min(1).max(200)).max(20),
    experience_years: z.number().int().min(0).max(80).nullable(),
    portrait_path: z.string().max(200).nullable().optional(),
    clinic_name: z.string().trim().min(1).max(120),
    contact_phone: z.string().trim().max(30).nullable(),
    contact_whatsapp: z.string().trim().max(30).nullable(),
    contact_email: z.string().trim().email().max(254).nullable().or(z.literal("").transform(() => null)),
    timezone: z.string().refine((tz) => { try { new Intl.DateTimeFormat("en", { timeZone: tz }); return true; } catch { return false; } }, "Unknown timezone"),
    booking_enabled: z.boolean(), auto_confirm: z.boolean(),
    booking_window_days: z.number().int().min(1).max(180),
    same_day_cutoff_minutes: z.number().int().min(0).max(600),
    patient_uploads_enabled: z.boolean(),
    max_upload_mb: z.number().int().min(1).max(15),
  }).partial().safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.from("doctor_settings").update(p.data).eq("singleton", true);
  if (error) return { ok: false, error: "Could not save settings." };
  revalidatePath("/", "layout");
  return { ok: true, message: "Settings saved" };
}
