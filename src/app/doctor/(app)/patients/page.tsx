import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { EmptyState, PageHeader } from "@/components/ui/misc";
import { formatDate } from "@/lib/dates";

export const metadata = { title: "Patients" };
const PAGE = 25;

export default async function PatientsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const supabase = await createClient();
  const { data, count } = await supabase.from("patients").select("id, patient_code, full_name, mobile, gender, created_at", { count: "exact" })
    .order("created_at", { ascending: false }).order("id").range((page - 1) * PAGE, page * PAGE - 1);
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE));

  return (
    <>
      <PageHeader title="Patients" description={`${count ?? 0} registered · newest first. Use the search bar above to find anyone instantly.`}
        actions={<Button asChild size="sm"><Link href="/doctor/patients/new"><Plus className="h-4 w-4" />New patient</Link></Button>} />
      {!data?.length ? <EmptyState icon={<Users className="h-8 w-8" />} title="No patients yet">Patients appear here after booking or registration.</EmptyState> : (
        <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface shadow-soft">
          {data.map((p) => (
            <li key={p.id}>
              <Link href={`/doctor/patients/${p.id}`} className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-navy-50/60">
                <span className="min-w-0"><span className="block truncate font-medium text-ink">{p.full_name}</span><span className="block text-xs tabular-nums text-mute">{p.mobile} · registered {formatDate(p.created_at, { day: "numeric", month: "short", year: "numeric" })}</span></span>
                <span className="shrink-0 rounded bg-navy-50 px-2 py-1 text-xs font-medium tabular-nums text-navy">{p.patient_code}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav className="mt-5 flex items-center justify-between text-sm" aria-label="Pagination">
          <Button asChild variant="outline" size="sm" className={page <= 1 ? "pointer-events-none opacity-40" : ""}><Link href={`?page=${page - 1}`}><ChevronLeft className="h-4 w-4" />Previous</Link></Button>
          <span className="text-mute">Page {page} of {pages}</span>
          <Button asChild variant="outline" size="sm" className={page >= pages ? "pointer-events-none opacity-40" : ""}><Link href={`?page=${page + 1}`}>Next<ChevronRight className="h-4 w-4" /></Link></Button>
        </nav>
      )}
    </>
  );
}
