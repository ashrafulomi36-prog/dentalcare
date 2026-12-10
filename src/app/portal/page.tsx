import Link from "next/link";
import { CalendarPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProfileSetup } from "@/components/portal/profile-setup";
import { PortalAppointments, type PortalAppt } from "@/components/portal/appointments-list";
import { EditPatientButton } from "@/components/portal/profile-edit";
import { DocumentSection } from "@/components/shared/document-section";
import { createClient } from "@/lib/supabase/server";
import { getMyPatient, requirePatientUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { ageOf, formatDate } from "@/lib/dates";
import type { PatientDocument } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function PortalPage() {
  const session = await requirePatientUser();
  const patient = await getMyPatient();
  if (!patient) return <ProfileSetup defaultName={session.fullName ?? ""} email={session.user.email ?? ""} />;

  const supabase = await createClient();
  const settings = await getSettings();
  const [{ data: appts }, { data: docs }] = await Promise.all([
    supabase.from("appointments").select("*, chambers(name)").eq("patient_id", patient.id).order("appointment_date", { ascending: false }).order("queue_number", { ascending: false }).limit(30),
    supabase.from("patient_documents").select("*").eq("patient_id", patient.id).order("created_at", { ascending: false }),
  ]);
  const items: PortalAppt[] = await Promise.all((appts ?? []).map(async (a: any) => {
    let ahead: number | null = null;
    if (["pending", "confirmed", "waiting"].includes(a.status)) {
      const { data } = await supabase.rpc("my_queue_ahead", { p_appointment: a.id });
      ahead = typeof data === "number" ? data : null;
    }
    return { ...a, chamber_name: a.chambers?.name ?? "", ahead };
  }));
  const age = ageOf(patient);

  return (
    <div className="space-y-10">
      <section className="rounded-lg border border-line bg-surface p-6 shadow-soft">
        <p className="eyebrow">Your Patient ID</p>
        <p className="mt-1 font-display text-3xl tracking-tight text-navy sm:text-4xl" data-testid="patient-code">{patient.patient_code}</p>
        <p className="mt-1 text-xs text-mute">Quote this ID when you visit or call the clinic. It cannot be changed.</p>
        <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4 text-sm sm:grid-cols-4">
          <div><dt className="text-mute">Name</dt><dd className="font-medium">{patient.full_name}</dd></div>
          <div><dt className="text-mute">Age</dt><dd className="font-medium">{age ?? "—"}</dd></div>
          <div><dt className="text-mute">Mobile</dt><dd className="font-medium">{patient.mobile}</dd></div>
          <div><dt className="text-mute">Registered</dt><dd className="font-medium">{formatDate(patient.created_at)}</dd></div>
        </dl>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button asChild><Link href="/portal/book"><CalendarPlus className="h-4 w-4" />Book appointment</Link></Button>
          <EditPatientButton patient={patient} />
        </div>
      </section>

      <section>
        <h2 className="mb-4 text-xl text-navy">My appointments</h2>
        <PortalAppointments items={items} />
      </section>

      <DocumentSection patientId={patient.id} docs={(docs ?? []) as PatientDocument[]} viewerRole="patient" viewerId={session.user.id}
        maxMb={settings.max_upload_mb} canUpload={settings.patient_uploads_enabled} />
      {!settings.patient_uploads_enabled && <p className="-mt-6 text-xs text-mute">Document uploads by patients are currently turned off by the clinic.</p>}
    </div>
  );
}
