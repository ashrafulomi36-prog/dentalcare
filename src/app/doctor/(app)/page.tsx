import Link from "next/link";
import { Activity, CalendarCheck, CheckCircle2, Clock, Hourglass, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSettings } from "@/lib/settings";
import { formatDate, todayISO } from "@/lib/dates";
import { AppointmentList } from "@/components/doctor/appointment-list";
import { WeekChartLazy } from "@/components/doctor/week-chart-lazy";
import { Card, PageHeader } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import type { AppointmentWithRefs } from "@/lib/types";

interface Stats { total_patients: number; today_total: number; pending: number; confirmed: number; waiting: number; in_progress: number; completed: number; last_7_days: { day: string; count: number }[] }

export default async function Dashboard() {
  const supabase = await createClient();
  const settings = await getSettings();
  const today = todayISO(settings.timezone);
  const [{ data: stats }, { data: appts }, { data: chambers }] = await Promise.all([
    supabase.rpc("doctor_dashboard", { p_date: today }),
    supabase.from("appointments").select("*, patients(id, full_name, patient_code, mobile), chambers(id, name, ordinal)").eq("appointment_date", today).order("created_at", { ascending: true }).order("queue_number", { ascending: true }),
    supabase.from("chambers").select("id, name, ordinal").eq("is_active", true).order("ordinal"),
  ]);
  const s = (stats ?? {}) as Stats;
  const cards = [
    { label: "Registered patients", value: s.total_patients, icon: Users },
    { label: "Today's appointments", value: s.today_total, icon: CalendarCheck },
    { label: "Waiting", value: (s.waiting ?? 0) + (s.confirmed ?? 0), icon: Hourglass, hint: "confirmed + waiting" },
    { label: "In progress", value: s.in_progress, icon: Activity },
    { label: "Completed", value: s.completed, icon: CheckCircle2 },
    { label: "Pending requests", value: s.pending, icon: Clock, accent: (s.pending ?? 0) > 0 },
  ];

  return (
    <>
      <PageHeader title="Today" description={formatDate(today, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
        actions={<Button asChild variant="outline" size="sm"><Link href="/doctor/patients/new">New patient</Link></Button>} />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {cards.map((c) => (
          <Card key={c.label} className="p-3.5">
            <c.icon className={`h-4 w-4 ${c.accent ? "text-warn" : "text-teal"}`} aria-hidden />
            <p className="mt-2 font-display text-3xl tabular-nums text-navy">{c.value ?? 0}</p>
            <p className="text-xs leading-tight text-mute">{c.label}</p>
          </Card>
        ))}
      </div>

      <h2 className="mb-3 mt-9 text-xl text-navy">Patient queue <span className="text-sm font-normal text-mute">· first come, first served</span></h2>
      <AppointmentList items={(appts ?? []) as unknown as AppointmentWithRefs[]} chambers={chambers ?? []} liveDate={today} timezone={settings.timezone} />

      <h2 className="mb-3 mt-10 text-xl text-navy">Last 7 days</h2>
      <Card className="p-4"><WeekChartLazy data={s.last_7_days ?? []} /></Card>
    </>
  );
}
