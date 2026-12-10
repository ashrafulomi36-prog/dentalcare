import Link from "next/link";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/shared/logo";
import { telHref, waHref } from "@/lib/utils";
import type { Chamber, DoctorSettings } from "@/lib/types";

export function Contact({ s, chambers }: { s: DoctorSettings; chambers: Chamber[] }) {
  return (
    <section id="contact" className="scroll-mt-20 bg-navy text-white">
      <div className="container grid gap-10 py-16 sm:py-20 lg:grid-cols-2">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-teal-100">Contact</p>
          <h2 className="mt-2 text-3xl sm:text-4xl">We’re here to help</h2>
          <p className="mt-3 max-w-md text-white/70">Call or message us to ask about treatment, timing or which chamber is best for you.</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            {s.contact_phone && <Button asChild variant="outline" className="border-white/20 bg-white/10 text-white hover:bg-white/20 hover:border-white/30"><a href={telHref(s.contact_phone)}><Phone className="h-4 w-4" />{s.contact_phone}</a></Button>}
            {s.contact_whatsapp && <Button asChild variant="outline" className="border-white/20 bg-white/10 text-white hover:bg-white/20 hover:border-white/30"><a href={waHref(s.contact_whatsapp)} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-4 w-4" />WhatsApp</a></Button>}
            {s.contact_email && <Button asChild variant="outline" className="border-white/20 bg-white/10 text-white hover:bg-white/20 hover:border-white/30"><a href={`mailto:${s.contact_email}`}><Mail className="h-4 w-4" />{s.contact_email}</a></Button>}
          </div>
        </div>
        <ul className="space-y-5">
          {chambers.map((c) => (
            <li key={c.id} className="border-l border-white/20 pl-5">
              <p className="font-display text-lg">{c.name}</p>
              <p className="text-sm text-white/70">{c.address}</p>
              {c.phone && <a href={telHref(c.phone)} className="text-sm text-teal-100 hover:underline">{c.phone}</a>}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function Footer({ s }: { s: DoctorSettings }) {
  return (
    <footer className="border-t border-white/10 bg-navy-900 text-white/70">
      <div className="container flex flex-col items-start justify-between gap-6 py-8 sm:flex-row sm:items-center">
        <Logo name={s.clinic_name} light />
        <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm" aria-label="Footer">
          <Link href="/privacy" className="hover:text-white">Privacy policy</Link>
          <Link href="/terms" className="hover:text-white">Terms</Link>
          <Link href="/login" className="hover:text-white">Patient login</Link>
          <Link href="/doctor/login" className="hover:text-white">Doctor</Link>
        </nav>
        <p className="text-xs">© {new Date().getFullYear()} {s.clinic_name}. All rights reserved.</p>
      </div>
    </footer>
  );
}
