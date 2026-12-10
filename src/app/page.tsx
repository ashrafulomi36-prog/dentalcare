import { createClient } from "@/lib/supabase/server";
import { getSettings, portraitUrl } from "@/lib/settings";
import { todayISO } from "@/lib/dates";
import { SiteHeader } from "@/components/public/site-header";
import { Hero } from "@/components/public/hero";
import { TodaySchedule } from "@/components/public/today-schedule";
import { About } from "@/components/public/about";
import { Chambers } from "@/components/public/chambers";
import { BookingWizard } from "@/components/public/booking-wizard";
import { Contact, Footer } from "@/components/public/contact-footer";
import { Reveal } from "@/components/shared/reveal";
import type { Chamber, ChamberSchedule, PublicScheduleRow } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const supabase = await createClient();
  const settings = await getSettings();
  const [{ data: chambers }, { data: schedules }, { data: today }] = await Promise.all([
    supabase.from("chambers").select("*").eq("is_active", true).order("ordinal"),
    supabase.from("chamber_schedules").select("*").eq("is_active", true),
    supabase.rpc("public_schedule", { p_date: null }),
  ]);
  const ch = (chambers ?? []) as Chamber[];

  return (
    <>
      <SiteHeader clinicName={settings.clinic_name} />
      <main>
        <Hero s={settings} portrait={portraitUrl(settings.portrait_path)} />
        <TodaySchedule rows={(today ?? []) as PublicScheduleRow[]} todayISO={todayISO(settings.timezone)} />
        <About s={settings} />
        <Chambers chambers={ch} schedules={(schedules ?? []) as ChamberSchedule[]} />
        <section id="book" className="scroll-mt-20 border-t border-line bg-surface">
          <div className="container grid gap-10 py-14 sm:py-24 lg:grid-cols-[0.8fr_1.2fr]">
            <Reveal>
              <p className="eyebrow">Appointments</p>
              <h2 className="mt-2 text-3xl text-navy sm:text-4xl">Book in under a minute</h2>
              <p className="mt-4 text-mute">Choose a chamber and date, then enter your name, age and mobile number. No account or password needed.</p>
              <ul className="mt-6 space-y-3 text-sm text-mute">
                <li>• Walk-in chambers follow a fair first-come, first-served queue.</li>
                <li>• Slot chambers reserve your exact time.</li>
                <li>• Returning patient? Add your Patient ID to keep your records together.</li>
              </ul>
            </Reveal>
            <BookingWizard chambers={ch.map(({ id, ordinal, name, address }) => ({ id, ordinal, name, address }))} bookingEnabled={settings.booking_enabled} timezone={settings.timezone} />
          </div>
        </section>
        <Contact s={settings} chambers={ch} />
      </main>
      <Footer s={settings} />
    </>
  );
}
