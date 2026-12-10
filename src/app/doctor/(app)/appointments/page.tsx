import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getSettings } from "@/lib/settings";
import { todayISO } from "@/lib/dates";
import { AppointmentList } from "@/components/doctor/appointment-list";
import { PageHeader } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import type { AppointmentWithRefs } from "@/lib/types";

export const metadata = { title: "Appointments" };

export default async function AppointmentsPage({ searchParams }: { searchParams: Promise<{ view?: string; date?: string }> }) {
  const sp = await searchParams;
  const settings = await getSettings();
  const today = todayISO(settings.timezone);
  const view = sp.view === "pending" || sp.view === "upcoming" ? sp.view : "date";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") ? sp.date! : today;
  const supabase = await createClient();

  let q = supabase.from("appointments").select("*, patients(id, full_name, patient_code, mobile), chambers(id, name, ordinal)").order("appointment_date").order("created_at").order("queue_number").limit(300);
  if (view === "pending") q = q.eq("status", "pending").gte("appointment_date", today);
  else if (view === "upcoming") q = q.gte("appointment_date", today).in("status", ["pending", "confirmed"]);
  else q = q.eq("appointment_date", date);
  const [{ data }, { data: chambers }] = await Promise.all([q, supabase.from("chambers").select("id, name, ordinal").eq("is_active", true).order("ordinal")]);

  const tab = (href: string, label: string, on: boolean) => <Link key={label} href={href} className={cn("whitespace-nowrap rounded-md px-3.5 py-2 text-sm", on ? "bg-navy text-white" : "text-mute hover:bg-navy-50")}>{label}</Link>;

  return (
    <>
      <PageHeader title="Appointments" description="Requests, upcoming bookings and history." />
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <div className="flex gap-1 overflow-x-auto rounded-lg border border-line bg-surface p-1">
          {tab("/doctor/appointments?view=pending", "Pending requests", view === "pending")}
          {tab("/doctor/appointments?view=upcoming", "Upcoming", view === "upcoming")}
          {tab(`/doctor/appointments?date=${today}`, "By date", view === "date")}
        </div>
        {view === "date" && (
          <form className="flex items-center gap-2"><input type="date" name="date" defaultValue={date} className="h-11 rounded-md border border-line bg-surface px-3 text-[16px]" aria-label="Date" />
            <button className="h-11 rounded-md border border-line bg-surface px-4 text-sm hover:bg-navy-50">Go</button></form>
        )}
      </div>
      <AppointmentList items={(data ?? []) as unknown as AppointmentWithRefs[]} chambers={chambers ?? []} liveDate={view === "date" ? date : undefined} showDate={view !== "date"} timezone={settings.timezone} />
    </>
  );
}
