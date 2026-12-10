"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, Input, Select } from "@/components/ui/form";
import { createClient } from "@/lib/supabase/client";
import { doctorBookAppointment } from "@/actions/appointments";
import { formatTime } from "@/lib/dates";

export function BookDialog({ patientId, chambers, today }: { patientId: string; chambers: { id: string; name: string }[]; today: string }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [open, setOpen] = useState(false);
  const [chamber, setChamber] = useState(chambers[0]?.id ?? "");
  const [date, setDate] = useState(today);
  const [slots, setSlots] = useState<{ slot_time: string; available: boolean }[]>([]);
  const [slot, setSlot] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !chamber || !date) return;
    let live = true;
    supabase.rpc("available_slots", { p_chamber: chamber, p_date: date }).then(({ data }) => { if (live) { setSlots(data ?? []); setSlot(""); } });
    return () => { live = false; };
  }, [open, chamber, date, supabase]);

  return (
    <>
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}><CalendarPlus className="h-4 w-4" />Book appointment</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Book appointment" description="Uses the patient’s existing profile — no duplicate record is created.">
          <form className="space-y-4" onSubmit={async (e) => {
            e.preventDefault(); setBusy(true);
            const r = await doctorBookAppointment({ patientId, chamberId: chamber, date, slot: slot || undefined, reason });
            setBusy(false);
            if (r.ok) { toast.success(`Booked — queue #${r.data?.queueNumber}`); setOpen(false); router.refresh(); } else toast.error(r.error);
          }}>
            <Field label="Chamber"><Select value={chamber} onChange={(e) => setChamber(e.target.value)}>{chambers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
            <Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
            {slots.length > 0 ? (
              <Field label="Time slot"><Select value={slot} onChange={(e) => setSlot(e.target.value)} required>
                <option value="">Choose…</option>{slots.map((s) => <option key={s.slot_time} value={s.slot_time} disabled={!s.available}>{formatTime(s.slot_time)}{s.available ? "" : " (taken)"}</option>)}
              </Select></Field>
            ) : <p className="rounded-md bg-teal-50 px-3 py-2 text-sm text-teal-700">Walk-in queue — the patient joins the end of that day’s queue.</p>}
            <Field label="Reason" optional><Input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} /></Field>
            <Button type="submit" size="lg" className="w-full" loading={busy}>Book</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
