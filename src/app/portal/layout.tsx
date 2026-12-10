import Link from "next/link";
import { Logo } from "@/components/shared/logo";
import { SignOutButton } from "@/components/shared/sign-out-button";
import { requirePatientUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "My profile", robots: { index: false } };

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const [s, session] = await Promise.all([getSettings(), requirePatientUser()]);
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-surface">
        <div className="container flex h-16 items-center justify-between">
          <Logo name={s.clinic_name} />
          <nav className="flex items-center gap-1 text-sm">
            <Link href="/portal" className="rounded-md px-3 py-2 text-mute hover:bg-navy-50 hover:text-navy">Overview</Link>
            <Link href="/portal/book" className="rounded-md px-3 py-2 text-mute hover:bg-navy-50 hover:text-navy">Book</Link>
            <SignOutButton />
          </nav>
        </div>
      </header>
      <div className="container max-w-3xl py-8" data-user={session.user.id}>{children}</div>
    </div>
  );
}
