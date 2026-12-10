"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Switch } from "@/components/ui/misc";
import { addException, deleteException, saveChamber, saveWeeklySchedule } from "@/actions/clinic";
import { WEEKDAYS } from "@/lib/constants";
import { formatDate, formatRange } from "@/lib/dates";
import type { Chamber, ChamberException, ChamberSchedule } from "@/lib/types";

const hhmm = (t: string | null | undefined, d: string) => (t ? t.slice(0, 5) : d);
const ORDER = [6, 0, 1, 2, 3, 4, 5];

interface Row { weekday: number; enabled: boolean; start: string; end: string; mode: "queue" | "slots"; slotMinutes: number | null; maxPatients: number | null }

export function ChamberEditor({ chamber, schedules, exceptions }: { chamber: Chamber; schedules: ChamberSchedule[]; exceptions: ChamberException[] }) {
  const router = useRouter();
  const [c, setC] = useState({ name: chamber.name, address: chamber.address, phone: chamber.phone ?? "", mapUrl: chamber.map_url ?? "", notes: chamber.notes ?? "", isActive: chamber.is_active });
  const [rows, setRows] = useState<Row[]>(ORDER.map((d) => {
    const s = schedules.find((x) => x.weekday === d);
    return { weekday: d, enabled: !!s, start: hhmm(s?.start_time, "10:00"), end: hhmm(s?.end_time, "14:00"), mode: s?.slot_minutes ? "slots" : "queue", slotMinutes: s?.slot_minutes ?? 20, maxPatients: s?.max_patients ?? null };
  }));
  const [busy, setBusy] = useState<string | null>(null);
  const [ex, setEx] = useState({ date: "", closed: true, start: "10:00", end: "14:00", note: "" });

  async function run(key: string, fn: () => Promise<{ ok: boolean; error?: string; message?: string }>) {
    setBusy(key);
    const r = await fn();
    setBusy(null);
    if (r.ok) { toast.success(r.message ?? "Saved"); router.refresh(); } else toast.error(r.error ?? "Failed");
  }
  const upd = (i: number, p: Partial<Row>) => setRows((l) => l.map((r, j) => (j === i ? { ...r, ...p } : r)));

  return (
    <article className="rounded-lg border border-line bg-surface shadow-soft">
      <header className="flex items-center justify-between border-b border-line px-5 py-4">
        <div><p className="eyebrow">Chamber {String(chamber.ordinal).padStart(2, "0")}</p><h2 className="text-xl text-navy">{chamber.name}</h2></div>
        <label className="flex items-center gap-2 text-sm text-mute">Active <Switch checked={c.isActive} onChange={(v) => setC({ ...c, isActive: v })} label="Chamber active" /></label>
      </header>

      <div className="space-y-8 p-5">
        <section className="space-y-4">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-mute">Details</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Chamber name"><Input value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} /></Field>
            <Field label="Contact phone" optional><Input type="tel" value={c.phone} onChange={(e) => setC({ ...c, phone: e.target.value })} /></Field>
          </div>
          <Field label="Full address"><Textarea rows={2} value={c.address} onChange={(e) => setC({ ...c, address: e.target.value })} /></Field>
          <Field label="Google Maps link" optional hint="Paste the share link from Google Maps"><Input type="url" inputMode="url" value={c.mapUrl} onChange={(e) => setC({ ...c, mapUrl: e.target.value })} placeholder="https://maps.app.goo.gl/…" /></Field>
          <Field label="Public note" optional><Input value={c.notes} onChange={(e) => setC({ ...c, notes: e.target.value })} placeholder="e.g. 2nd floor, near the bus stand" /></Field>
          <Button loading={busy === "details"} onClick={() => run("details", () => saveChamber(chamber.id, c))}>Save details</Button>
        </section>

        <section>
          <h3 className="text-sm font-semibold uppercase tracking-wider text-mute">Weekly schedule</h3>
          <p className="mb-3 mt-1 text-xs text-mute">“Queue” = walk-in, first-come-first-served (optionally capped). “Slots” = patients pick an exact time.</p>
          <ul className="divide-y divide-line rounded-md border border-line">
            {rows.map((r, i) => (
              <li key={r.weekday} className="p-3.5">
                <div className="flex items-center justify-between"><span className="font-medium">{WEEKDAYS[r.weekday]}</span><Switch checked={r.enabled} onChange={(v) => upd(i, { enabled: v })} label={`${WEEKDAYS[r.weekday]} open`} /></div>
                {r.enabled && (
                  <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <Field label="Opens"><Input type="time" value={r.start} onChange={(e) => upd(i, { start: e.target.value })} /></Field>
                    <Field label="Closes"><Input type="time" value={r.end} onChange={(e) => upd(i, { end: e.target.value })} /></Field>
                    <Field label="Booking mode"><Select value={r.mode} onChange={(e) => upd(i, { mode: e.target.value as Row["mode"] })}><option value="queue">Queue</option><option value="slots">Time slots</option></Select></Field>
                    {r.mode === "slots"
                      ? <Field label="Slot (min)"><Input type="number" min={5} max={240} step={5} value={r.slotMinutes ?? 20} onChange={(e) => upd(i, { slotMinutes: Number(e.target.value) })} /></Field>
                      : <Field label="Max patients" optional><Input type="number" min={1} value={r.maxPatients ?? ""} onChange={(e) => upd(i, { maxPatients: e.target.value ? Number(e.target.value) : null })} placeholder="No limit" /></Field>}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <Button className="mt-4" loading={busy === "sched"} onClick={() => run("sched", () => saveWeeklySchedule(chamber.id, rows))}>Save schedule</Button>
        </section>

        <section>
          <h3 className="text-sm font-semibold uppercase tracking-wider text-mute">Holidays, closures & special hours</h3>
          {exceptions.length > 0 && (
            <ul className="mt-3 divide-y divide-line rounded-md border border-line">
              {exceptions.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                  <span><span className="font-medium">{formatDate(e.exception_date, { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</span> — {e.is_closed ? <span className="text-danger">Closed</span> : <span className="text-teal-700">{formatRange(e.start_time, e.end_time)}</span>}{e.note ? <span className="text-mute"> · {e.note}</span> : null}</span>
                  <button aria-label="Remove" className="rounded p-2 text-mute hover:bg-danger-bg hover:text-danger" onClick={() => run("del" + e.id, () => deleteException(e.id))}><Trash2 className="h-4 w-4" /></button>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 grid gap-3 rounded-md bg-paper p-4 sm:grid-cols-2">
            <Field label="Date"><Input type="date" value={ex.date} onChange={(e) => setEx({ ...ex, date: e.target.value })} /></Field>
            <Field label="Type"><Select value={ex.closed ? "closed" : "special"} onChange={(e) => setEx({ ...ex, closed: e.target.value === "closed" })}><option value="closed">Closed (holiday / unavailable)</option><option value="special">Special opening hours</option></Select></Field>
            {!ex.closed && (<><Field label="Opens"><Input type="time" value={ex.start} onChange={(e) => setEx({ ...ex, start: e.target.value })} /></Field><Field label="Closes"><Input type="time" value={ex.end} onChange={(e) => setEx({ ...ex, end: e.target.value })} /></Field></>)}
            <Field label="Note" optional className="sm:col-span-2"><Input value={ex.note} onChange={(e) => setEx({ ...ex, note: e.target.value })} placeholder="e.g. Eid holiday" /></Field>
            <Button className="sm:col-span-2" variant="soft" loading={busy === "ex"} onClick={() => run("ex", async () => { const r = await addException(chamber.id, { date: ex.date, closed: ex.closed, start: ex.start, end: ex.end, note: ex.note }); if (r.ok) setEx({ ...ex, date: "", note: "" }); return r; })}>Add</Button>
          </div>
        </section>
      </div>
    </article>
  );
}
