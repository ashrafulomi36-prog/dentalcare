"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { PatientForm } from "@/components/shared/patient-form";
import { claimProfile, completeProfile } from "@/actions/auth";
import { cn } from "@/lib/utils";

export function ProfileSetup({ defaultName, email }: { defaultName: string; email: string }) {
  const router = useRouter();
  const [tab, setTab] = useState<"new" | "claim">("new");
  const [code, setCode] = useState("");
  const [mobile, setMobile] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-3xl text-navy">Welcome{defaultName ? `, ${defaultName.split(" ")[0]}` : ""}</h1>
      <p className="mt-1 text-mute">Set up your patient profile to receive your unique Patient ID.</p>
      <div className="mt-6 grid grid-cols-2 rounded-md bg-navy-100/60 p-1 text-sm">
        {(["new", "claim"] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={cn("rounded py-2 font-medium transition", tab === t ? "bg-surface text-navy shadow-soft" : "text-mute")}>
            {t === "new" ? "I'm a new patient" : "I've visited before"}
          </button>
        ))}
      </div>
      <div className="mt-5 rounded-lg border border-line bg-surface p-5 shadow-soft sm:p-6">
        {tab === "new" ? (
          <PatientForm initial={{ full_name: defaultName, email } as never} submitLabel="Create my profile"
            onSubmit={async (v) => {
              const r = await completeProfile(v);
              if (r.ok) { toast.success(`Your Patient ID is ${r.data?.patientCode}`); router.refresh(); }
              return r.ok ? undefined : r;
            }} />
        ) : (
          <form className="space-y-4" onSubmit={async (e) => {
            e.preventDefault(); setBusy(true); setErr(null);
            const r = await claimProfile({ code, mobile });
            setBusy(false);
            if (r.ok) { toast.success("Profile linked"); router.refresh(); } else setErr(r.error);
          }}>
            <p className="text-sm text-mute">Already have a Patient ID from a previous visit or booking? Enter it with the mobile number you gave the clinic to link your history to this account.</p>
            {err && <p role="alert" className="rounded-md bg-danger-bg px-3 py-2 text-sm text-danger">{err}</p>}
            <Field label="Patient ID"><Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="DNT-2026-000123" required /></Field>
            <Field label="Mobile number on file"><Input type="tel" inputMode="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} placeholder="01XXXXXXXXX" required /></Field>
            <Button type="submit" size="lg" className="w-full" loading={busy}>Link my record</Button>
          </form>
        )}
      </div>
    </div>
  );
}
