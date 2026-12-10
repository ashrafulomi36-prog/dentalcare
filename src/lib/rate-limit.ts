import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";

export async function clientFingerprint(): Promise<string> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
  return createHash("sha256").update(`${process.env.RATE_LIMIT_SALT ?? ""}|${ip}`).digest("hex").slice(0, 32);
}

/** Atomic, database-backed rate limit (works across serverless instances). Fails CLOSED. */
export async function allow(key: string, max: number, windowSeconds: number): Promise<boolean> {
  try {
    const { data, error } = await createAdminClient().rpc("rate_limit_hit", { p_key: key, p_max: max, p_window_seconds: windowSeconds });
    if (error) return false;
    return data === true;
  } catch {
    return false;
  }
}

export async function limitByClient(action: string, max: number, windowSeconds: number): Promise<boolean> {
  return allow(`${action}:${await clientFingerprint()}`, max, windowSeconds);
}
