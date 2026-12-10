"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarX2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { StatusBadge } from "@/components/shared/status-badge";
import { cancelMyAppointment } from "@/actions/appointments";
import { formatDate, formatTime } from "@/lib/dates";
import type { Appointment } from "@/lib/types";

export type PortalAppt = Appointment & { chamber_name: string; ahead: number | null };

export function PortalAppointments({ items }: { items: PortalAppt[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  if (!items.length) return <EmptyState icon={<CalendarX2 className="h-8 w-8" />} title="No appointments yet">Book your first visit from the button above.</EmptyState>;
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
      {items.map((a) => (
        <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="font-medium text-ink">{formatDate(a.appointment_date, { weekday: "short", day: "numeric", month: "long", year: "numeric" })}</p>
            <p className="text-sm text-mute">{a.chamber_name} · {a.slot_time ? formatTime(a.slot_time) : "Walk-in queue"} · Queue #{String(a.queue_number).padStart(2, "0")}</p>
            {a.ahead != null && ["pending", "confirmed", "waiting"].includes(a.status) && <p className="mt-0.5 text-xs text-teal-700">{a.ahead === 0 ? "You're next in the queue" : `${a.ahead} patient${a.ahead > 1 ? "s" : ""} ahead of you`}</p>}
            <p className="mt-0.5 text-xs text-mute">Ref {a.appointment_code}</p>
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge status={a.status} />
            {["pending", "confirmed"].includes(a.status) && (
              <Button variant="outline" size="sm" disabled={pending} onClick={() => { if (!confirm("Cancel this appointment?")) return; start(async () => { const r = await cancelMyAppointment(a.id); if (r.ok) { toast.success("Appointment cancelled"); router.refresh(); } else toast.error(r.error); }); }}>Cancel</Button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
