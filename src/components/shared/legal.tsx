import Link from "next/link";
import { Logo } from "./logo";

export function LegalPage({ clinicName, title, children }: { clinicName: string; title: string; children: React.ReactNode }) {
  return (
    <main className="container max-w-2xl py-12">
      <Logo name={clinicName} />
      <h1 className="mt-10 text-4xl text-navy">{title}</h1>
      <div className="mt-6 space-y-4 leading-relaxed text-mute [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:text-navy">{children}</div>
      <Link href="/" className="mt-10 inline-block text-sm text-teal-700 hover:underline">← Back to website</Link>
    </main>
  );
}
