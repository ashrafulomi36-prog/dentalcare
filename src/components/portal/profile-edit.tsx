"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { PatientForm } from "@/components/shared/patient-form";
import { updatePatient } from "@/actions/patients";
import type { Patient } from "@/lib/types";

export function EditPatientButton({ patient, label = "Edit information", variant = "outline" }: { patient: Patient; label?: string; variant?: "outline" | "ghost" | "soft" }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  return (
    <>
      <Button variant={variant} size="sm" onClick={() => setOpen(true)}><Pencil className="h-4 w-4" />{label}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Edit information" description={`Patient ID ${patient.patient_code} cannot be changed.`}>
          <PatientForm initial={patient} submitLabel="Save changes" onSubmit={async (v) => {
            const r = await updatePatient(patient.id, v);
            if (r.ok) { toast.success("Saved"); setOpen(false); router.refresh(); }
            return r.ok ? undefined : r;
          }} />
        </DialogContent>
      </Dialog>
    </>
  );
}
