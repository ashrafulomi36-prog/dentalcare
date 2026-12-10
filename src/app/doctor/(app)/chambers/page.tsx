import { createClient } from "@/lib/supabase/server";
import { ChamberEditor } from "@/components/doctor/chamber-editor";
import { PageHeader } from "@/components/ui/misc";
import type { Chamber, ChamberException, ChamberSchedule } from "@/lib/types";

export const metadata = { title: "Chambers" };

export default async function ChambersPage() {
  const supabase = await createClient();
  const [{ data: chambers }, { data: schedules }, { data: exceptions }] = await Promise.all([
    supabase.from("chambers").select("*").order("ordinal"),
    supabase.from("chamber_schedules").select("*"),
    supabase.from("chamber_exceptions").select("*").gte("exception_date", new Date(Date.now() - 86400000).toISOString().slice(0, 10)).order("exception_date"),
  ]);
  return (
    <>
      <PageHeader title="Chambers" description="Everything here feeds the public website and the booking calendar." />
      <div className="space-y-6">
        {(chambers as Chamber[] | null)?.map((c) => (
          <ChamberEditor key={c.id} chamber={c} schedules={((schedules ?? []) as ChamberSchedule[]).filter((s) => s.chamber_id === c.id)} exceptions={((exceptions ?? []) as ChamberException[]).filter((e) => e.chamber_id === c.id)} />
        ))}
      </div>
    </>
  );
}
