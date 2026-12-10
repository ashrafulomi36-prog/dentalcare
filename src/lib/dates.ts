/** Date helpers. Appointment dates are plain "YYYY-MM-DD" strings in the clinic's timezone. */

export function todayISO(tz = "Asia/Dhaka"): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function formatDate(iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" }): string {
  if (!iso) return "—";
  const d = new Date(iso.length <= 10 ? `${iso}T00:00:00Z` : iso);
  return new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: iso.length <= 10 ? "UTC" : undefined }).format(d);
}

export function formatDateShort(iso: string) {
  return formatDate(iso, { weekday: "short", day: "numeric", month: "short" });
}

/** "16:00:00" -> "4:00 PM" */
export function formatTime(t: string | null | undefined): string {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function formatRange(a: string | null, b: string | null) {
  return a && b ? `${formatTime(a)} – ${formatTime(b)}` : "";
}

export function formatDateTime(iso: string, tz = "Asia/Dhaka") {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: tz }).format(new Date(iso));
}

export function ageOf(p: { dob: string | null; approx_age: number | null; age_recorded_on: string }): number | null {
  const now = new Date();
  if (p.dob) {
    const d = new Date(p.dob);
    let age = now.getUTCFullYear() - d.getUTCFullYear();
    const m = now.getUTCMonth() - d.getUTCMonth();
    if (m < 0 || (m === 0 && now.getUTCDate() < d.getUTCDate())) age--;
    return age;
  }
  if (p.approx_age == null) return null;
  const rec = new Date(p.age_recorded_on);
  return p.approx_age + Math.max(0, Math.floor((now.getTime() - rec.getTime()) / (365.25 * 86400000)));
}
