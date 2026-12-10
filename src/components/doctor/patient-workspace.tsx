"use client";
import { useState } from "react";
import { History, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/status-badge";
import { EditPatientButton } from "@/components/portal/profile-edit";
import { DocumentSection } from "@/components/shared/document-section";
import { BookDialog } from "./book-dialog";
import { formatDate, formatTime } from "@/lib/dates";
import type { Appointment, Patient, PatientDocument } from "@/lib/types";

type Hist = Appointment & { chambers: { name: string } | null };

export function PatientWorkspace({ patient, docs, history, chambers, today, doctorId, maxMb }: {
  patient: Patient; docs: PatientDocument[]; history: Hist[]; chambers: { id: string; name: string }[]; today: string; doctorId: string; maxMb: number;
}) {
  const [signal, setSignal] = useState(0);
  return (
    <>
      <div className="mb-8 flex flex-wrap gap-2">
        <Button onClick={() => setSignal((n) => n + 1)}><UploadCloud className="h-4 w-4" />Upload document</Button>
        <BookDialog patientId={patient.id} chambers={chambers} today={today} />
        <EditPatientButton patient={patient} label="Edit patient information" />
        <Button variant="outline" size="sm" className="h-11 sm:h-9" onClick={() => document.getElementById("history")?.scrollIntoView({ behavior: "smooth" })}><History className="h-4 w-4" />Appointment history</Button>
      </div>

      <DocumentSection patientId={patient.id} docs={docs} viewerRole="doctor" viewerId={doctorId} maxMb={maxMb} openUploadSignal={signal} />

      <section id="history" className="mt-12 scroll-mt-24">
        <h2 className="mb-4 text-xl text-navy">Appointment history <span className="text-base text-mute">({history.length})</span></h2>
        {history.length === 0 ? <p className="text-sm text-mute">No appointments yet.</p> : (
          <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
            {history.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 p-3.5">
                <div>
                  <p className="text-sm font-medium text-ink">{formatDate(a.appointment_date)}</p>
                  <p className="text-xs text-mute">{a.chambers?.name} · {a.slot_time ? formatTime(a.slot_time) : "Walk-in"} · Queue #{String(a.queue_number).padStart(2, "0")}{a.reason ? ` · ${a.reason}` : ""}</p>
                </div>
                <StatusBadge status={a.status} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
