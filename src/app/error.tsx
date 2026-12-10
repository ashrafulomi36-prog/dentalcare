"use client";
import { Button } from "@/components/ui/button";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="flex min-h-[60dvh] flex-col items-center justify-center px-4 text-center">
      <h1 className="text-3xl text-navy">Something went wrong</h1>
      <p className="mt-2 text-mute">Please try again. If it keeps happening, contact the clinic.</p>
      <Button className="mt-6" onClick={reset}>Try again</Button>
    </main>
  );
}
