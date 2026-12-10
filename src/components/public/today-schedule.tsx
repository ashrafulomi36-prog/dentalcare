import Link from "next/link";
import { Clock, MapPin } from "lucide-react";
import { Reveal } from "@/components/shared/reveal";
import { formatDate, formatRange } from "@/lib/dates";
import type { PublicScheduleRow } from "@/lib/types";
import { cn } from "@/lib/utils";

export function TodaySchedule({ rows, todayISO }: { rows: PublicScheduleRow[]; todayISO: string }) {
  return (
    <section id="schedule" className="scroll-mt-20 border-y border-line bg-surface">
      <div className="container py-14 sm:py-20">
        <Reveal>
          <p className="eyebrow">Today · {formatDate(todayISO, { weekday: "long", day: "numeric", month: "long" })}</p>
          <h2 className="mt-2 text-3xl text-navy sm:text-4xl">Where the doctor is seeing patients today</h2>
        </Reveal>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {rows.map((r, i) => {
            const state = !r.is_open ? "closed" : r.is_full ? "full" : "open";
            return (
              <Reveal key={r.chamber_id} delay={i * 0.06}>
                <div className={cn("flex h-full flex-col rounded-lg border p-5 transition-shadow hover:shadow-soft", state === "closed" ? "border-line bg-paper/60" : "border-teal/30 bg-teal-50/50")}>
                  <div className="flex items-center justify-between">
                    <p className="font-display text-lg text-navy">{r.name}</p>
                    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium", state === "open" ? "text-ok" : state === "full" ? "text-warn" : "text-mute")}>
                      <span className={cn("h-2 w-2 rounded-full", state === "open" ? "bg-ok animate-pulse" : state === "full" ? "bg-warn" : "bg-neutral-400")} />
                      {state === "open" ? "Open today" : state === "full" ? "Fully booked" : "Closed today"}
                    </span>
                  </div>
                  {state === "closed" ? (
                    <p className="mt-4 font-display text-2xl text-mute">Closed today</p>
                  ) : (
                    <p className="mt-4 flex items-center gap-2 font-display text-2xl text-navy"><Clock className="h-5 w-5 text-teal" aria-hidden />{formatRange(r.start_time, r.end_time)}</p>
                  )}
                  {r.note && <p className="mt-1 text-xs text-warn">{r.note}</p>}
                  <p className="mt-3 flex gap-2 text-sm text-mute"><MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{r.address}</p>
                  <div className="mt-auto pt-5">
                    {state !== "closed" && <Link href="/#book" className="text-sm font-medium text-teal-700 hover:underline">Book this chamber →</Link>}
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
