"use client";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { signOut } from "@/actions/auth";
import { Button } from "@/components/ui/button";

export function SignOutButton({ to = "/", label = "Sign out", className }: { to?: string; label?: string; className?: string }) {
  const router = useRouter();
  return (
    <Button variant="ghost" size="sm" className={className} onClick={async () => { await signOut(); router.replace(to); router.refresh(); }}>
      <LogOut className="h-4 w-4" />{label}
    </Button>
  );
}
