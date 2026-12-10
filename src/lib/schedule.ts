import { WEEKDAYS } from "./constants";
import { formatRange } from "./dates";
import type { ChamberSchedule } from "./types";

const SHORT = WEEKDAYS.map((d) => d.slice(0, 3));
const ORDER = [6, 0, 1, 2, 3, 4, 5]; // Saturday-first week

/** Groups days that share identical hours: [{ days: "Sat, Sun", range: "10:00 AM – 2:00 PM", mode: "Walk-in queue" }] */
export function summarizeSchedule(rows: ChamberSchedule[]) {
  const groups = new Map<string, { days: number[]; range: string; mode: string }>();
  for (const r of rows.filter((x) => x.is_active)) {
    const range = formatRange(r.start_time, r.end_time);
    const mode = r.slot_minutes ? `${r.slot_minutes}-min appointments` : "First-come queue";
    const key = `${range}|${mode}`;
    const g = groups.get(key) ?? { days: [], range, mode };
    g.days.push(r.weekday);
    groups.set(key, g);
  }
  return [...groups.values()].map((g) => ({
    days: g.days.sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).map((d) => SHORT[d]).join(", "),
    range: g.range,
    mode: g.mode,
  }));
}
