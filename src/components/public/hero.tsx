import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Reveal } from "@/components/shared/reveal";
import { initials } from "@/lib/utils";
import type { DoctorSettings } from "@/lib/types";

export function Hero({ s, portrait }: { s: DoctorSettings; portrait: string | null }) {
  return (
    <section className="relative overflow-hidden">
      <div className="container grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16 lg:py-24">
        <div>
          <Reveal><p className="eyebrow">{s.specialization}</p></Reveal>
          <Reveal delay={0.05}>
            <h1 className="mt-4 text-[2.5rem] leading-[1.05] text-navy sm:text-6xl">{s.doctor_name}</h1>
          </Reveal>
          <Reveal delay={0.1}><p className="mt-3 text-lg text-teal-700">{s.designation}</p></Reveal>
          <Reveal delay={0.15}><p className="mt-6 max-w-xl text-[17px] leading-relaxed text-mute">{s.intro}</p></Reveal>
          <Reveal delay={0.2} className="mt-9 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg"><Link href="/#book">Book appointment <ArrowRight className="h-4 w-4" /></Link></Button>
            <Button asChild size="lg" variant="outline"><Link href="/#schedule"><CalendarDays className="h-4 w-4" /> View chamber schedule</Link></Button>
          </Reveal>
          {s.experience_years != null && (
            <Reveal delay={0.25} className="mt-10 flex gap-8 border-t border-line pt-6">
              <div><p className="font-display text-3xl text-navy">{s.experience_years}+</p><p className="text-xs text-mute">Years of practice</p></div>
              <div><p className="font-display text-3xl text-navy">3</p><p className="text-xs text-mute">Chambers</p></div>
            </Reveal>
          )}
        </div>
        <Reveal delay={0.1} y={24} className="mx-auto w-full max-w-sm lg:max-w-none">
          <div className="relative aspect-[4/5] overflow-hidden rounded-t-[999px] rounded-b-lg border border-line bg-gradient-to-b from-teal-50 to-navy-50 shadow-lift">
            {portrait ? (
              <Image src={portrait} alt={`Portrait of ${s.doctor_name}`} fill priority sizes="(min-width:1024px) 420px, 90vw" className="object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center">
                <span className="font-display text-7xl text-navy/25">{initials(s.doctor_name.replace(/^Dr\.?\s*/i, ""))}</span>
              </div>
            )}
          </div>
        </Reveal>
      </div>
    </section>
  );
}
