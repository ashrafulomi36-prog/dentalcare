import Link from "next/link";
import { Logo } from "@/components/shared/logo";

export function AuthShell({ title, subtitle, clinicName, children, footer }: {
  title: string; subtitle: string; clinicName: string; children: React.ReactNode; footer?: React.ReactNode;
}) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-[420px]">
        <div className="mb-8 flex justify-center"><Logo name={clinicName} /></div>
        <div className="rounded-lg border border-line bg-surface p-6 shadow-soft sm:p-8">
          <h1 className="text-2xl text-navy">{title}</h1>
          <p className="mb-6 mt-1 text-sm text-mute">{subtitle}</p>
          {children}
        </div>
        <div className="mt-5 text-center text-sm text-mute">{footer}</div>
        <p className="mt-6 text-center text-xs text-mute"><Link href="/" className="hover:text-navy">← Back to website</Link></p>
      </div>
    </main>
  );
}
