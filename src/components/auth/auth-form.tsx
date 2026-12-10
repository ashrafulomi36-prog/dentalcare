"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { loginSchema, registerSchema } from "@/lib/validators";
import { loginDoctor, loginPatient, registerPatient } from "@/actions/auth";

type Mode = "login" | "register" | "doctor";
type Values = { fullName?: string; email: string; password: string };

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const { register, handleSubmit, formState: { errors }, setError } = useForm<Values>({
    resolver: zodResolver(mode === "register" ? registerSchema : loginSchema) as never,
  });

  async function onSubmit(v: Values) {
    setBusy(true); setFormError(null);
    const res = mode === "register" ? await registerPatient(v) : mode === "doctor" ? await loginDoctor(v) : await loginPatient(v);
    setBusy(false);
    if (!res.ok) {
      if (res.field && res.field in v) setError(res.field as keyof Values, { message: res.error }); else setFormError(res.error);
      return;
    }
    if (mode === "register") {
      const d = res.data as { needsConfirmation: boolean };
      if (d.needsConfirmation) setConfirm(true); else { toast.success("Account created"); router.replace("/portal"); router.refresh(); }
    } else {
      router.replace((res.data as { redirectTo: string }).redirectTo); router.refresh();
    }
  }

  if (confirm) {
    return (
      <div className="text-center">
        <MailCheck className="mx-auto h-10 w-10 text-teal" />
        <h2 className="mt-3 text-2xl text-navy">Check your email</h2>
        <p className="mt-2 text-sm text-mute">We sent a confirmation link. After confirming, sign in to complete your patient profile.</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {formError && <p role="alert" className="rounded-md bg-danger-bg px-3 py-2 text-sm text-danger">{formError}</p>}
      {mode === "register" && <Field label="Full name" error={errors.fullName?.message}><Input autoComplete="name" {...register("fullName")} /></Field>}
      <Field label="Email" error={errors.email?.message}><Input type="email" autoComplete="email" inputMode="email" {...register("email")} /></Field>
      <Field label="Password" error={errors.password?.message} hint={mode === "register" ? "At least 8 characters" : undefined}>
        <Input type="password" autoComplete={mode === "register" ? "new-password" : "current-password"} {...register("password")} />
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={busy}>{mode === "register" ? "Create account" : "Sign in"}</Button>
    </form>
  );
}
