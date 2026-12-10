"use client";
import Link from "next/link";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";

const links = [
  { href: "/#about", label: "About" },
  { href: "/#schedule", label: "Today" },
  { href: "/#chambers", label: "Chambers" },
  { href: "/#contact", label: "Contact" },
];

export function SiteHeader({ clinicName }: { clinicName: string }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-paper/90 backdrop-blur">
      <div className="container flex h-16 items-center justify-between">
        <Logo name={clinicName} />
        <nav className="hidden items-center gap-7 md:flex" aria-label="Main">
          {links.map((l) => <Link key={l.href} href={l.href} className="text-sm text-mute transition-colors hover:text-navy">{l.label}</Link>)}
        </nav>
        <div className="hidden items-center gap-2 md:flex">
          <Button asChild variant="ghost" size="sm"><Link href="/login">Patient login</Link></Button>
          <Button asChild size="sm"><Link href="/#book">Book appointment</Link></Button>
        </div>
        <button className="-mr-2 rounded-md p-2 md:hidden" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Menu">
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>
      {open && (
        <div className="border-t border-line bg-paper md:hidden">
          <nav className="container flex flex-col py-2" aria-label="Mobile">
            {links.map((l) => <Link key={l.href} href={l.href} onClick={() => setOpen(false)} className="border-b border-line/60 py-3.5 text-[15px] text-ink">{l.label}</Link>)}
            <Link href="/login" onClick={() => setOpen(false)} className="py-3.5 text-[15px] text-ink">Patient login</Link>
            <Button asChild className="my-3"><Link href="/#book" onClick={() => setOpen(false)}>Book appointment</Link></Button>
          </nav>
        </div>
      )}
    </header>
  );
}
