import { Award, GraduationCap } from "lucide-react";
import { Reveal } from "@/components/shared/reveal";
import type { DoctorSettings } from "@/lib/types";

export function About({ s }: { s: DoctorSettings }) {
  const hasQuals = s.qualifications.length > 0;
  return (
    <section id="about" className="container scroll-mt-20 py-14 sm:py-24">
      <div className="grid gap-12 lg:grid-cols-[1fr_1.1fr]">
        <Reveal>
          <p className="eyebrow">About the doctor</p>
          <h2 className="mt-2 text-3xl text-navy sm:text-4xl">{s.doctor_name}</h2>
          {s.bio ? <div className="mt-5 space-y-4 text-[17px] leading-relaxed text-mute">{s.bio.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>
                 : <p className="mt-5 text-mute">Biography coming soon.</p>}
          {s.specializations.length > 0 && (
            <ul className="mt-6 flex flex-wrap gap-2">
              {s.specializations.map((x) => <li key={x} className="rounded-full border border-line bg-surface px-3 py-1 text-sm text-navy">{x}</li>)}
            </ul>
          )}
        </Reveal>
        <div className="space-y-6">
          {hasQuals && (
            <Reveal delay={0.05}>
              <div className="rounded-lg border border-line bg-surface p-6 shadow-soft">
                <h3 className="flex items-center gap-2 text-lg text-navy"><GraduationCap className="h-5 w-5 text-teal" aria-hidden /> Qualifications</h3>
                <ul className="mt-4 divide-y divide-line">
                  {s.qualifications.map((q, i) => (
                    <li key={i} className="flex items-baseline justify-between gap-4 py-3">
                      <div><p className="font-medium text-ink">{q.degree}</p><p className="text-sm text-mute">{q.institution}</p></div>
                      {q.year && <span className="text-sm tabular-nums text-mute">{q.year}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            </Reveal>
          )}
          {s.achievements.length > 0 && (
            <Reveal delay={0.1}>
              <div className="rounded-lg border border-line bg-surface p-6 shadow-soft">
                <h3 className="flex items-center gap-2 text-lg text-navy"><Award className="h-5 w-5 text-teal" aria-hidden /> Professional achievements</h3>
                <ul className="mt-4 space-y-2.5 text-[15px] text-mute">
                  {s.achievements.map((a, i) => <li key={i} className="flex gap-3"><span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-teal" />{a}</li>)}
                </ul>
              </div>
            </Reveal>
          )}
        </div>
      </div>
    </section>
  );
}
