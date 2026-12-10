"use client";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { patientFormSchema, type PatientFormInput } from "@/lib/validators";
import type { Patient } from "@/lib/types";

export function PatientForm({ initial, submitLabel, onSubmit, lockContact }: {
  initial?: Patient | null; submitLabel: string; lockContact?: boolean;
  onSubmit: (v: PatientFormInput) => Promise<{ ok: boolean; error?: string; field?: string } | void>;
}) {
  const [useDob, setUseDob] = useState(initial ? !!initial.dob : false);
  const [busy, setBusy] = useState(false);
  const { register, handleSubmit, formState: { errors }, setError } = useForm<PatientFormInput>({
    resolver: zodResolver(patientFormSchema),
    defaultValues: {
      fullName: initial?.full_name ?? "", mobile: initial?.mobile ?? "", gender: initial?.gender ?? "", email: initial?.email ?? "",
      address: initial?.address ?? "", emergencyName: initial?.emergency_contact_name ?? "", emergencyPhone: initial?.emergency_contact_phone ?? "",
      dob: initial?.dob ?? "", age: initial?.approx_age ?? undefined,
    },
  });

  async function submit(v: PatientFormInput) {
    setBusy(true);
    const res = await onSubmit({ ...v, dob: useDob ? v.dob : undefined, age: useDob ? undefined : v.age });
    setBusy(false);
    if (res && !res.ok) {
      if (res.field && res.field in v) setError(res.field as keyof PatientFormInput, { message: res.error });
      else toast.error(res.error ?? "Something went wrong");
    }
  }

  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-4" noValidate>
      <Field label="Full name" error={errors.fullName?.message}><Input autoComplete="off" {...register("fullName")} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Mobile number" error={errors.mobile?.message}><Input type="tel" inputMode="tel" placeholder="01XXXXXXXXX" disabled={lockContact} {...register("mobile")} /></Field>
        <Field label="Gender" optional><Select {...register("gender")}><option value="">Not specified</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option></Select></Field>
      </div>
      <div>
        <div className="mb-1.5 flex items-center justify-between text-[13px] font-medium"><span>{useDob ? "Date of birth" : "Age"}</span>
          <button type="button" className="text-xs font-normal text-teal-700 hover:underline" onClick={() => setUseDob(!useDob)}>{useDob ? "Use age instead" : "Use date of birth instead"}</button></div>
        {useDob ? <Input type="date" max={new Date().toISOString().slice(0, 10)} {...register("dob")} /> : <Input type="number" inputMode="numeric" min={0} max={120} {...register("age")} />}
        {(errors.age?.message || errors.dob?.message) && <p role="alert" className="mt-1.5 text-xs text-danger">{errors.age?.message || errors.dob?.message}</p>}
      </div>
      <Field label="Email" optional error={errors.email?.message}><Input type="email" inputMode="email" {...register("email")} /></Field>
      <Field label="Address" optional error={errors.address?.message}><Textarea rows={2} {...register("address")} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Emergency contact name" optional><Input {...register("emergencyName")} /></Field>
        <Field label="Emergency contact phone" optional error={errors.emergencyPhone?.message}><Input type="tel" inputMode="tel" {...register("emergencyPhone")} /></Field>
      </div>
      <Button type="submit" size="lg" className="w-full" loading={busy}>{submitLabel}</Button>
    </form>
  );
}
