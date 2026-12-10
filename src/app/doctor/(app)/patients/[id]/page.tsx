import { notFound } from "next/navigation";
import Link from "next/link";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireDoctor } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { ageOf, formatDate, todayISO } from "@/lib/dates";
import { PatientWorkspace } from "@/components/doctor/patient-workspace";
import type { Patient, PatientDocument, Appointment } from "@/lib/types";

export default async function PatientProfile({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const session = await requireDoctor();
  const supabase = await createClient();
  const settings = await getSettings();
  const { data: patient } = await supabase.from("patients").select("*").eq("id", id).maybeSingle();
  if (!patient) notFound();

  const [{ data: docs }, { data: history }, { data: chambers }] = await Promise.all([
    supabase.from("patient_documents").select("*").eq("patient_id", id).order("created_at", { ascending: false }),
    supabase.from("appointments").select("*, chambers(name)").eq("patient_id", id).order("appointment_date", { ascending: false }).order("queue_number", { ascending: false }).limit(100),
    supabase.from("chambers").select("id, name").eq("is_active", true).order("ordinal"),
  ]);
  const p = patient as Patient;
  const hist = (history ?? []) as (Appointment & { chambers: { name: string } | null })[];
  const completed = hist.filter((a) => a.status === "completed");
  const age = ageOf(p);

  const facts: [string, string][] = [
    ["Age", age != null ? `${age} yrs` : "—"], ["Gender", p.gender ? p.gender[0].toUpperCase() + p.gender.slice(1) : "—"], ["Mobile", p.mobile],
    ["Registered", formatDate(p.created_at, { day: "numeric", month: "short", year: "numeric" })], ["Total visits", String(completed.length)],
    ["Last visit", completed.length ? formatDate(completed[0].appointment_date, { day: "numeric", month: "short", year: "numeric" }) : "—"],
  ];

  return (
    <>
      <Link href="/doctor/patients" className="text-sm text-mute hover:text-navy">← Patients</Link>
      <header className="mb-6 mt-3 rounded-lg border border-line bg-surface p-5 shadow-soft sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-3xl text-navy">{p.full_name}</h1>
            <p className="mt-2 inline-block rounded-md bg-navy px-3 py-1.5 font-display text-lg tracking-wide text-white tabular-nums" data-testid="patient-code">{p.patient_code}</p>
          </div>
          {p.user_id && <span className="rounded-full bg-teal-100 px-2.5 py-1 text-xs font-medium text-teal-700">Has portal account</span>}
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-4 sm:grid-cols-3 lg:grid-cols-6">
          {facts.map(([k, v]) => <div key={k}><dt className="text-xs text-mute">{k}</dt><dd className="text-sm font-medium text-ink">{v}</dd></div>)}
        </dl>
        {(p.address || p.email || p.emergency_contact_name) && (
          <p className="mt-4 border-t border-line pt-3 text-xs text-mute">
            {[p.email, p.address, p.emergency_contact_name && `Emergency: ${p.emergency_contact_name} ${p.emergency_contact_phone ?? ""}`].filter(Boolean).join(" · ")}
          </p>
        )}
      </header>
      <PatientWorkspace patient={p} docs={(docs ?? []) as PatientDocument[]} history={hist} chambers={chambers ?? []} today={todayISO(settings.timezone)} doctorId={session.user.id} maxMb={settings.max_upload_mb} />
    </>
  );
}
