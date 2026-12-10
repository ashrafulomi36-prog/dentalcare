import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { AuthForm } from "@/components/auth/auth-form";
import { getSettings } from "@/lib/settings";
import { getSessionUser } from "@/lib/auth";

export const metadata = { title: "Create patient account" };

export default async function RegisterPage() {
  const [s, session] = await Promise.all([getSettings(), getSessionUser()]);
  if (session) redirect(session.role === "doctor" ? "/doctor" : "/portal");
  return (
    <AuthShell clinicName={s.clinic_name} title="Create your account" subtitle="Optional — lets you keep records and upload documents."
      footer={<>Already registered? <Link href="/login" className="font-medium text-teal-700 hover:underline">Sign in</Link></>}>
      <AuthForm mode="register" />
    </AuthShell>
  );
}
