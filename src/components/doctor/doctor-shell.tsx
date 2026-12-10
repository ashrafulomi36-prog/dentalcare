"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, LayoutDashboard, MapPin, Settings, Users } from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { SignOutButton } from "@/components/shared/sign-out-button";
import { PatientSearch } from "./patient-search";
import { cn } from "@/lib/utils";

const nav = [
  { href: "/doctor", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/doctor/patients", label: "Patients", icon: Users },
  { href: "/doctor/appointments", label: "Appointments", icon: CalendarDays },
  { href: "/doctor/chambers", label: "Chambers", icon: MapPin },
  { href: "/doctor/settings", label: "Settings", icon: Settings },
];

export function DoctorShell({ clinicName, doctorName, children }: { clinicName: string; doctorName: string; children: React.ReactNode }) {
  const path = usePathname();
  const isActive = (n: (typeof nav)[number]) => (n.exact ? path === n.href : path.startsWith(n.href));
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface lg:flex">
        <div className="px-5 py-5"><Logo name={clinicName} href="/doctor" /></div>
        <nav className="flex-1 space-y-0.5 px-3" aria-label="Doctor">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className={cn("flex items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors", isActive(n) ? "bg-navy text-white" : "text-mute hover:bg-navy-50 hover:text-navy")}>
              <n.icon className="h-[18px] w-[18px]" />{n.label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-line p-4">
          <p className="truncate text-sm font-medium text-ink">{doctorName}</p>
          <SignOutButton to="/doctor/login" className="-ml-3 mt-1" />
        </div>
      </aside>

      <div className="min-w-0 pb-24 lg:pb-0">
        <header className="sticky top-0 z-30 border-b border-line bg-paper/95 px-4 py-3 backdrop-blur lg:px-8" style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}>
          <div className="mx-auto max-w-5xl"><PatientSearch /></div>
        </header>
        <main className="mx-auto max-w-5xl px-4 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-surface/95 backdrop-blur lg:hidden" aria-label="Doctor mobile">
        {nav.map((n) => (
          <Link key={n.href} href={n.href} className={cn("flex flex-col items-center gap-1 py-2.5 text-[11px]", isActive(n) ? "font-medium text-navy" : "text-mute")}>
            <n.icon className={cn("h-5 w-5", isActive(n) && "text-teal")} />{n.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
