import { NewPatientForm } from "@/components/doctor/new-patient-form";
import { PageHeader } from "@/components/ui/misc";

export const metadata = { title: "New patient" };

export default function NewPatient() {
  return (
    <div className="max-w-2xl">
      <PageHeader title="New patient" description="A unique Patient ID is generated automatically." />
      <NewPatientForm />
    </div>
  );
}
