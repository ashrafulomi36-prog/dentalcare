import Link from "next/link";
import { BookingWizard } from "@/components/public/booking-wizard";
import { createClient } from "@/lib/supabase/server";
import { getMyPatient, requirePatientUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Book appointment" };

export default async function PortalBook() {
  await requirePatientUser();
  const patient = await getMyPatient();
  const supabase = await createClient();
  const [s, { data: chambers }] = await Promise.all([getSettings(), supabase.from("chambers").select("id, ordinal, name, address").eq("is_active", true).order("ordinal")]);
  return (
    <div>
      <Link href="/portal" className="text-sm text-mute hover:text-navy">← My profile</Link>
      <h1 className="mb-6 mt-2 text-3xl text-navy">Book an appointment</h1>
      <BookingWizard chambers={chambers ?? []} bookingEnabled={s.booking_enabled} timezone={s.timezone} signedInPatient={!!patient}
        prefill={patient ? { fullName: patient.full_name, mobile: patient.mobile, dob: patient.dob, age: patient.approx_age } : undefined} />
    </div>
  );
}
