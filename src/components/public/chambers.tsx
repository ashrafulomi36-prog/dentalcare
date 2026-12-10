import { ExternalLink, MapPin, Phone } from "lucide-react";
import { Reveal } from "@/components/shared/reveal";
import { summarizeSchedule } from "@/lib/schedule";
import { telHref } from "@/lib/utils";
import type { Chamber, ChamberSchedule } from "@/lib/types";

export function Chambers({ chambers, schedules }: { chambers: Chamber[]; schedules: ChamberSchedule[] }) {
  return (
    <section id="chambers" className="container scroll-mt-20 py-14 sm:py-24">
      <Reveal>
        <p className="eyebrow">Chamber locations</p>
        <h2 className="mt-2 text-3xl text-navy sm:text-4xl">Three chambers, one standard of care</h2>
      </Reveal>
      <div className="mt-10 grid gap-5 lg:grid-cols-3">
        {chambers.map((c, i) => {
          const groups = summarizeSchedule(schedules.filter((s) => s.chamber_id === c.id));
          return (
            <Reveal key={c.id} delay={i * 0.06}>
              <article className="flex h-full flex-col rounded-lg border border-line bg-surface p-6 shadow-soft">
                <p className="eyebrow">Chamber {String(c.ordinal).padStart(2, "0")}</p>
                <h3 className="mt-1 text-xl text-navy">{c.name}</h3>
                <p className="mt-3 flex gap-2 text-[15px] text-mute"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-teal" aria-hidden />{c.address}</p>
                <div className="mt-5 border-t border-line pt-4">
                  <p className="text-xs font-medium uppercase tracking-wider text-mute">Visiting hours</p>
                  {groups.length ? (
                    <ul className="mt-2 space-y-2">
                      {groups.map((g) => (
                        <li key={g.days + g.range} className="text-[15px]"><span className="font-medium text-ink">{g.days}</span><br /><span className="text-mute">{g.range} · {g.mode}</span></li>
                      ))}
                    </ul>
                  ) : <p className="mt-2 text-sm text-mute">Schedule to be announced.</p>}
                </div>
                {c.notes && <p className="mt-4 text-sm text-mute">{c.notes}</p>}
                <div className="mt-auto flex flex-wrap gap-4 pt-5 text-sm font-medium text-teal-700">
                  {c.map_url && <a href={c.map_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 hover:underline">Google Maps <ExternalLink className="h-3.5 w-3.5" /></a>}
                  {c.phone && <a href={telHref(c.phone)} className="inline-flex items-center gap-1.5 hover:underline"><Phone className="h-3.5 w-3.5" />{c.phone}</a>}
                </div>
              </article>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}
