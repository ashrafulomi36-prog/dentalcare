import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/auth-shell";
import { AuthForm } from "@/components/auth/auth-form";
import { getSettings } from "@/lib/settings";
import { getSessionUser } from "@/lib/auth";

export const metadata = { title: "Patient login" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const [s, session, sp] = await Promise.all([getSettings(), getSessionUser(), searchParams]);
  if (session) redirect(session.role === "doctor" ? "/doctor" : "/portal");
  return (
    <AuthShell clinicName={s.clinic_name} title="Patient login" subtitle="Access your profile, documents and appointments."
      footer={<>New here? <Link href="/register" className="font-medium text-teal-700 hover:underline">Create an account</Link><br />You don’t need an account to book an appointment.</>}>
      {sp.error === "confirmation" && <p className="mb-4 rounded-md bg-warn-bg px-3 py-2 text-sm text-warn">That confirmation link is invalid or expired. Try signing in, or register again.</p>}
      <AuthForm mode="login" />
    </AuthShell>
  );
}
