import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 text-center">
      <p className="eyebrow">404</p>
      <h1 className="mt-2 text-4xl text-navy">Page not found</h1>
      <p className="mt-2 text-mute">The page you’re looking for doesn’t exist or you don’t have access to it.</p>
      <Button asChild className="mt-6"><Link href="/">Back to home</Link></Button>
    </main>
  );
}
