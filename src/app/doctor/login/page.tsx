import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { AuthForm } from "@/components/auth/auth-form";
import { getSettings } from "@/lib/settings";
import { getSessionUser } from "@/lib/auth";

export const metadata = { title: "Doctor sign in", robots: { index: false } };

export default async function DoctorLoginPage() {
  const [s, session] = await Promise.all([getSettings(), getSessionUser()]);
  if (session?.role === "doctor") redirect("/doctor");
  return (
    <AuthShell clinicName={s.clinic_name} title="Doctor sign in" subtitle="Authorised clinic staff only.">
      <AuthForm mode="doctor" />
    </AuthShell>
  );
}
