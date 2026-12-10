import { DoctorShell } from "@/components/doctor/doctor-shell";
import { requireDoctor } from "@/lib/auth";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Doctor dashboard", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function DoctorLayout({ children }: { children: React.ReactNode }) {
  const [session, settings] = await Promise.all([requireDoctor(), getSettings()]);
  return <DoctorShell clinicName={settings.clinic_name} doctorName={settings.doctor_name || session.fullName || "Doctor"}>{children}</DoctorShell>;
}
