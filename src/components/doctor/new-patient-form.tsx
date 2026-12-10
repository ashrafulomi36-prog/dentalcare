"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PatientForm } from "@/components/shared/patient-form";
import { createPatient } from "@/actions/patients";
import type { PatientFormInput } from "@/lib/validators";

export function NewPatientForm() {
  const router = useRouter();
  const [dup, setDup] = useState<{ id: string; code: string } | null>(null);
  const [last, setLast] = useState<PatientFormInput | null>(null);

  async function submit(v: PatientFormInput, force = false) {
    setLast(v);
    const r = await createPatient(v, force);
    if (!r.ok) return r;
    if (r.data!.duplicate) { setDup({ id: r.data!.id, code: r.data!.patientCode }); return; }
    toast.success(`Patient created: ${r.data!.patientCode}`);
    router.push(`/doctor/patients/${r.data!.id}`);
  }

  return (
    <div className="space-y-4">
      {dup && (
        <div className="rounded-lg border border-warn/40 bg-warn-bg p-4 text-sm">
          <p className="flex items-center gap-2 font-medium text-warn"><AlertTriangle className="h-4 w-4" />A patient with this name and mobile already exists</p>
          <p className="mt-1 text-mute">Open the existing record ({dup.code}) to avoid duplicates, or create a separate record anyway.</p>
          <div className="mt-3 flex gap-2">
            <Button asChild size="sm"><Link href={`/doctor/patients/${dup.id}`}>Open existing</Link></Button>
            <Button size="sm" variant="outline" onClick={() => last && submit(last, true)}>Create anyway</Button>
          </div>
        </div>
      )}
      <div className="rounded-lg border border-line bg-surface p-5 shadow-soft sm:p-6">
        <PatientForm submitLabel="Create patient & generate ID" onSubmit={(v) => submit(v)} />
      </div>
    </div>
  );
}
