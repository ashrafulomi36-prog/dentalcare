"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarX2, MoreHorizontal, Play, CheckCheck, Check, Hourglass } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { StatusBadge } from "@/components/shared/status-badge";
import { createClient } from "@/lib/supabase/client";
import { setAppointmentStatus } from "@/actions/appointments";
import { formatDate, formatDateTime, formatTime } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { AppointmentStatus, AppointmentWithRefs } from "@/lib/types";

const FLOW: Record<AppointmentStatus, { primary?: { to: AppointmentStatus; label: string; icon: React.ReactNode }; more: { to: AppointmentStatus; label: string }[] }> = {
  pending:     { primary: { to: "confirmed", label: "Confirm", icon: <Check className="h-4 w-4" /> }, more: [{ to: "waiting", label: "Mark waiting" }, { to: "cancelled", label: "Cancel" }, { to: "no_show", label: "No show" }] },
  confirmed:   { primary: { to: "in_progress", label: "Start consultation", icon: <Play className="h-4 w-4" /> }, more: [{ to: "waiting", label: "Mark waiting" }, { to: "cancelled", label: "Cancel" }, { to: "no_show", label: "No show" }] },
  waiting:     { primary: { to: "in_progress", label: "Start consultation", icon: <Play className="h-4 w-4" /> }, more: [{ to: "cancelled", label: "Cancel" }, { to: "no_show", label: "No show" }] },
  in_progress: { primary: { to: "completed", label: "Mark completed", icon: <CheckCheck className="h-4 w-4" /> }, more: [{ to: "waiting", label: "Back to waiting" }] },
  completed:   { more: [{ to: "waiting", label: "Reopen" }] },
  cancelled:   { more: [{ to: "pending", label: "Restore" }] },
  no_show:     { more: [{ to: "waiting", label: "Mark arrived (waiting)" }, { to: "pending", label: "Restore" }] },
};

export function AppointmentList({ items, chambers, liveDate, showDate, timezone }: {
  items: AppointmentWithRefs[]; chambers: { id: string; name: string; ordinal: number }[]; liveDate?: string; showDate?: boolean; timezone: string;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<string>("all");
  const [override, setOverride] = useState<Record<string, AppointmentStatus>>({});
  const [openMore, setOpenMore] = useState<string | null>(null);
  const [, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // --- live updates: Supabase Realtime (RLS-filtered) + 45 s polling safety net ---
  const refresh = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => router.refresh(), 400);
  }, [router]);
  useEffect(() => {
    if (!liveDate) return;
    const supabase = createClient();
    const ch = supabase.channel(`queue-${liveDate}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "appointments", filter: `appointment_date=eq.${liveDate}` }, refresh)
      .subscribe();
    const poll = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 45000);
    return () => { void supabase.removeChannel(ch); clearInterval(poll); if (timer.current) clearTimeout(timer.current); };
  }, [liveDate, refresh, router]);
  useEffect(() => setOverride({}), [items]);

  const rows = useMemo(() => {
    const filtered = tab === "all" ? items : items.filter((i) => i.chamber_id === tab);
    // FIRST COME, FIRST SERVED: booking time (server timestamp), then per-chamber queue number. Never by name or ID.
    return [...filtered].sort((a, b) =>
      tab === "all"
        ? a.appointment_date.localeCompare(b.appointment_date) || +new Date(a.created_at) - +new Date(b.created_at) || a.queue_number - b.queue_number
        : a.appointment_date.localeCompare(b.appointment_date) || a.queue_number - b.queue_number);
  }, [items, tab]);

  function change(a: AppointmentWithRefs, to: AppointmentStatus) {
    setOpenMore(null);
    setOverride((o) => ({ ...o, [a.id]: to }));
    start(async () => {
      const r = await setAppointmentStatus(a.id, to);
      if (!r.ok) { toast.error(r.error); setOverride((o) => { const n = { ...o }; delete n[a.id]; return n; }); }
      else router.refresh();
    });
  }

  const counts = (id: string) => items.filter((i) => i.chamber_id === id && !["cancelled", "no_show", "completed"].includes(i.status)).length;

  return (
    <div>
      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Chambers">
        {[{ id: "all", name: "All chambers", n: items.filter((i) => !["cancelled", "no_show", "completed"].includes(i.status)).length }, ...chambers.map((c) => ({ id: c.id, name: c.name, n: counts(c.id) }))].map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={cn("whitespace-nowrap rounded-full border px-4 py-2 text-sm transition", tab === t.id ? "border-navy bg-navy text-white" : "border-line bg-surface text-mute hover:border-navy/30")}>
            {t.name} <span className={cn("ml-1 text-xs", tab === t.id ? "text-white/70" : "text-mute")}>{t.n}</span>
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <EmptyState icon={<CalendarX2 className="h-8 w-8" />} title="Nothing in the queue">New bookings appear here automatically.</EmptyState>
      ) : (
        <ol className="space-y-2.5">
          {rows.map((a) => {
            const status = override[a.id] ?? a.status;
            const flow = FLOW[status];
            const done = ["completed", "cancelled", "no_show"].includes(status);
            return (
              <li key={a.id} className={cn("rounded-lg border bg-surface p-3.5 shadow-soft transition-colors sm:p-4", status === "in_progress" ? "border-navy ring-1 ring-navy/20" : "border-line", done && "opacity-70")}>
                <div className="flex items-start gap-3.5">
                  <div className="flex w-12 shrink-0 flex-col items-center rounded-md bg-navy-50 py-1.5">
                    <span className="text-[9px] uppercase tracking-wider text-mute">Queue</span>
                    <span className="font-display text-2xl leading-none text-navy tabular-nums">{String(a.queue_number).padStart(2, "0")}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      {a.patients ? <Link href={`/doctor/patients/${a.patients.id}`} className="truncate text-[16px] font-medium text-navy hover:underline">{a.patients.full_name}</Link> : <span>Unknown</span>}
                      <StatusBadge status={status} />
                    </div>
                    <p className="mt-0.5 text-xs tabular-nums text-mute">{a.patients?.patient_code} · {a.patients?.mobile}</p>
                    <p className="mt-1 text-xs text-mute">
                      <span className="font-medium text-ink">{a.chambers?.name}</span>
                      {showDate && <> · {formatDate(a.appointment_date, { weekday: "short", day: "numeric", month: "short" })}</>}
                      {" · "}{a.slot_time ? <>Time {formatTime(a.slot_time)}</> : "Walk-in"}
                      {" · "}booked {formatDateTime(a.created_at, timezone).replace(/^.*?, ?/, "")}
                    </p>
                    {a.reason && <p className="mt-1 truncate text-xs italic text-mute">“{a.reason}”</p>}
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-2 pl-[62px]">
                  {flow.primary && <Button size="sm" onClick={() => change(a, flow.primary!.to)}>{flow.primary.icon}{flow.primary.label}</Button>}
                  <div className="relative">
                    <Button size="sm" variant="outline" aria-label="More actions" aria-expanded={openMore === a.id} onClick={() => setOpenMore(openMore === a.id ? null : a.id)}>{flow.primary ? <MoreHorizontal className="h-4 w-4" /> : <><Hourglass className="h-4 w-4" />Options</>}</Button>
                    {openMore === a.id && (
                      <div className="absolute left-0 top-[calc(100%+4px)] z-20 min-w-[170px] rounded-md border border-line bg-surface p-1 shadow-lift">
                        {flow.more.map((m) => (
                          <button key={m.to + m.label} onClick={() => change(a, m.to)} className={cn("block w-full rounded px-3 py-2.5 text-left text-sm hover:bg-navy-50", (m.to === "cancelled" || m.to === "no_show") && "text-danger")}>{m.label}</button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
