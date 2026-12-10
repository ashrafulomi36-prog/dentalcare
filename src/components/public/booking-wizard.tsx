"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, ChevronLeft, Clock, Loader2, MapPin, Printer, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { createClient } from "@/lib/supabase/client";
import { submitBooking, type BookingConfirmation } from "@/actions/booking";
import { bookingInfoSchema, type BookingInfoInput } from "@/lib/validators";
import { formatDate, formatDateShort, formatDateTime, formatRange, formatTime } from "@/lib/dates";
import { STATUS_META } from "@/lib/constants";
import type { AppointmentStatus, BookableDate } from "@/lib/types";
import { cn } from "@/lib/utils";

interface ChamberLite { id: string; ordinal: number; name: string; address: string }
interface Prefill { fullName?: string; mobile?: string; dob?: string | null; age?: number | null }
interface Slot { slot_time: string; available: boolean }

const steps = ["Chamber", "Date", "Time", "Your details", "Confirm"];

export function BookingWizard({ chambers, bookingEnabled = true, prefill, signedInPatient, timezone = "Asia/Dhaka" }: {
  chambers: ChamberLite[]; bookingEnabled?: boolean; prefill?: Prefill; signedInPatient?: boolean; timezone?: string;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [step, setStep] = useState(0);
  const [chamber, setChamber] = useState<ChamberLite | null>(null);
  const [dates, setDates] = useState<BookableDate[] | null>(null);
  const [date, setDate] = useState<BookableDate | null>(null);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [useDob, setUseDob] = useState(!!prefill?.dob);
  const [result, setResult] = useState<BookingConfirmation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const idem = useRef<string>(crypto.randomUUID());
  const topRef = useRef<HTMLDivElement>(null);

  const form = useForm<BookingInfoInput>({
    resolver: zodResolver(bookingInfoSchema),
    defaultValues: { fullName: prefill?.fullName ?? "", mobile: prefill?.mobile ?? "", age: prefill?.age ?? undefined, dob: prefill?.dob ?? "", patientCode: "", reason: "", website: "" },
    mode: "onTouched",
  });
  const { register, handleSubmit, formState: { errors }, getValues, trigger } = form;

  const hasSlots = !!date?.slot_minutes;
  const visibleSteps = hasSlots ? steps : steps.filter((s) => s !== "Time");
  const current = steps[step];

  const firstRender = useRef(true);
useEffect(() => {
  if (firstRender.current) { firstRender.current = false; return; }
  topRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
}, [step]);

  async function pickChamber(c: ChamberLite) {
    setChamber(c); setDate(null); setSlot(null); setDates(null); setError(null); setStep(1);
    const { data, error } = await supabase.rpc("bookable_dates", { p_chamber: c.id });
    if (error) { setDates([]); setError("Could not load dates. Please try again."); return; }
    setDates((data ?? []).map((d: BookableDate) => ({ ...d, day: String(d.day).slice(0, 10) })));
  }

  async function pickDate(d: BookableDate) {
    if (d.is_full) return;
    setDate(d); setSlot(null); setError(null);
    if (d.slot_minutes) {
      setSlots(null); setStep(2);
      const { data, error } = await supabase.rpc("available_slots", { p_chamber: chamber!.id, p_date: d.day });
      if (error) { setSlots([]); setError("Could not load time slots."); return; }
      setSlots(data as Slot[]);
    } else setStep(3);
  }

  const goBack = () => setStep((s) => (s === 3 && !hasSlots ? 1 : Math.max(0, s - 1)));

  async function toConfirm() {
    if (await trigger()) setStep(4);
  }

  function confirm() {
    setError(null);
    const v = getValues();
    start(async () => {
      const res = await submitBooking({
        chamberId: chamber!.id, date: date!.day, slot: slot ?? "", fullName: v.fullName, mobile: v.mobile,
        dob: useDob ? v.dob : undefined, age: useDob ? undefined : v.age, patientCode: v.patientCode, reason: v.reason,
        idempotencyKey: idem.current, website: v.website,
      });
      if (res.ok && res.data) { setResult(res.data); toast.success("Appointment request received"); }
      else if (!res.ok) {
        setError(res.error);
        if (/slot|date|chamber|booked|closed/i.test(res.error)) { setStep(hasSlots ? 2 : 1); if (chamber) void pickChamber(chamber); }
      }
    });
  }

  function reset() {
    idem.current = crypto.randomUUID();
    setResult(null); setStep(0); setChamber(null); setDate(null); setSlot(null); form.reset();
  }

  if (!bookingEnabled) {
    return <div className="rounded-lg border border-line bg-surface p-8 text-center text-mute">Online booking is paused at the moment. Please call the clinic to book.</div>;
  }

  if (result) return <Confirmation r={result} onReset={reset} tz={timezone} />;

  return (
    <div ref={topRef} className="scroll-mt-24 overflow-hidden rounded-lg border border-line bg-surface shadow-soft">
      <ol className="flex items-center gap-1 overflow-x-auto border-b border-line px-4 py-3 text-xs" aria-label="Progress">
        {visibleSteps.map((s, i) => {
          const idx = steps.indexOf(s);
          const done = idx < step, active = idx === step;
          return (
            <li key={s} className="flex items-center gap-1 whitespace-nowrap">
              <span className={cn("flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold", active ? "bg-navy text-white" : done ? "bg-teal text-white" : "bg-navy-100 text-mute")}>{done ? "✓" : i + 1}</span>
              <span className={cn("mr-2", active ? "font-medium text-navy" : "text-mute")}>{s}</span>
            </li>
          );
        })}
      </ol>

      <div className="p-5 sm:p-7">
        {step > 0 && <button onClick={goBack} className="mb-4 inline-flex items-center gap-1 text-sm text-mute hover:text-navy"><ChevronLeft className="h-4 w-4" />Back</button>}
        {error && <p role="alert" className="mb-4 rounded-md bg-danger-bg px-3 py-2 text-sm text-danger">{error}</p>}

        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
            {current === "Chamber" && (
              <div>
                <h3 className="text-xl text-navy">Select a chamber</h3>
                <div className="mt-4 grid gap-3 sm:grid-cols-3">
                  {chambers.map((c) => (
                    <button key={c.id} onClick={() => pickChamber(c)} className="rounded-md border border-line p-4 text-left transition hover:border-teal hover:bg-teal-50/50">
                      <p className="font-display text-lg text-navy">{c.name}</p>
                      <p className="mt-1 flex gap-1.5 text-sm text-mute"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />{c.address}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {current === "Date" && (
              <div>
                <h3 className="text-xl text-navy">Choose a date at {chamber?.name}</h3>
                {dates === null ? <div className="mt-6 flex items-center gap-2 text-sm text-mute"><Loader2 className="h-4 w-4 animate-spin" />Loading available dates…</div>
                  : dates.length === 0 ? <p className="mt-4 text-sm text-mute">No dates are open for booking at this chamber right now. Please try another chamber or call the clinic.</p>
                  : (
                    <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                      {dates.map((d) => (
                        <button key={d.day} disabled={d.is_full} onClick={() => pickDate(d)}
                          className={cn("rounded-md border p-3 text-left transition", d.is_full ? "cursor-not-allowed border-line bg-paper text-mute/60" : "border-line hover:border-teal hover:bg-teal-50/50")}>
                          <p className="text-sm font-medium text-ink">{formatDateShort(d.day)}</p>
                          <p className="mt-0.5 text-xs text-mute">{formatRange(d.start_time, d.end_time)}</p>
                          <p className={cn("mt-1 text-[11px]", d.is_full ? "text-danger" : "text-teal-700")}>
                            {d.is_full ? "Fully booked" : d.remaining != null ? `${d.remaining} left` : d.slot_minutes ? "Time slots" : "Walk-in queue"}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
              </div>
            )}

            {current === "Time" && (
              <div>
                <h3 className="text-xl text-navy">Pick a time · {date && formatDate(date.day, { weekday: "long", day: "numeric", month: "long" })}</h3>
                {slots === null ? <div className="mt-6 flex items-center gap-2 text-sm text-mute"><Loader2 className="h-4 w-4 animate-spin" />Loading time slots…</div> : (
                  <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
                    {slots.map((s) => (
                      <button key={s.slot_time} disabled={!s.available} onClick={() => { setSlot(s.slot_time); setStep(3); }}
                        className={cn("rounded-md border py-3 text-sm tabular-nums transition", !s.available ? "cursor-not-allowed border-line bg-paper text-mute/50 line-through" : slot === s.slot_time ? "border-navy bg-navy text-white" : "border-line hover:border-teal hover:bg-teal-50/50")}>
                        {formatTime(s.slot_time)}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {current === "Your details" && (
              <form onSubmit={(e) => { e.preventDefault(); void toConfirm(); }} className="space-y-4" noValidate>
                <h3 className="text-xl text-navy">Patient details</h3>
                {!hasSlots && (
                  <p className="flex gap-2 rounded-md bg-teal-50 px-3 py-2.5 text-sm text-teal-700"><Users className="mt-0.5 h-4 w-4 shrink-0" />This chamber works on a first-come, first-served queue. You’ll receive a queue number when you book.</p>
                )}
                <Field label="Full name" error={errors.fullName?.message}><Input autoComplete="name" {...register("fullName")} /></Field>
                <Field label="Mobile number" error={errors.mobile?.message} hint="We use this to find your existing record and to contact you.">
                  <Input type="tel" inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" {...register("mobile")} />
                </Field>
                <div>
                  <div className="mb-1.5 flex items-center justify-between text-[13px] font-medium"><span>{useDob ? "Date of birth" : "Age"}</span>
                    <button type="button" className="text-xs font-normal text-teal-700 hover:underline" onClick={() => setUseDob(!useDob)}>{useDob ? "Enter age instead" : "Enter date of birth instead"}</button></div>
                  {useDob ? <Input type="date" max={new Date().toISOString().slice(0, 10)} {...register("dob")} /> : <Input type="number" inputMode="numeric" min={0} max={120} placeholder="e.g. 34" {...register("age")} />}
                  {(errors.age?.message || errors.dob?.message) && <p role="alert" className="mt-1.5 text-xs text-danger">{errors.age?.message || errors.dob?.message}</p>}
                </div>
                {!signedInPatient && (
                  <Field label="Existing Patient ID" optional error={errors.patientCode?.message} hint="Visited before? Enter your ID (DNT-2026-000123) so we attach this booking to your record.">
                    <Input autoCapitalize="characters" placeholder="DNT-2026-000123" {...register("patientCode")} />
                  </Field>
                )}
                <Field label="Reason for visit" optional><Textarea rows={2} placeholder="e.g. toothache, check-up" {...register("reason")} /></Field>
                {/* honeypot: hidden from people, tempting to bots */}
                <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden>
                  <label>Website<input tabIndex={-1} autoComplete="off" {...register("website")} /></label>
                </div>
                <Button type="submit" size="lg" className="w-full">Review request</Button>
              </form>
            )}

            {current === "Confirm" && chamber && date && (
              <div>
                <h3 className="text-xl text-navy">Confirm your appointment request</h3>
                <dl className="mt-4 divide-y divide-line rounded-md border border-line text-sm">
                  {[
                    ["Chamber", chamber.name], ["Date", formatDate(date.day, { weekday: "long", day: "numeric", month: "long", year: "numeric" })],
                    ["Time", slot ? formatTime(slot) : "Walk-in queue (first come, first served)"],
                    ["Patient", getValues("fullName")], ["Mobile", getValues("mobile")],
                  ].map(([k, v]) => <div key={k} className="flex justify-between gap-4 px-4 py-3"><dt className="text-mute">{k}</dt><dd className="text-right font-medium text-ink">{v}</dd></div>)}
                </dl>
                <Button size="lg" className="mt-5 w-full" loading={pending} onClick={confirm}>Confirm appointment</Button>
                <p className="mt-3 text-center text-xs text-mute">No account needed. The clinic may confirm your request by phone.</p>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

function Confirmation({ r, onReset, tz }: { r: BookingConfirmation; onReset: () => void; tz: string }) {
  const status = STATUS_META[r.status as AppointmentStatus] ?? STATUS_META.pending;
  const rows: [string, string][] = [
    ["Appointment ID", r.appointment_code], ["Patient ID", r.patient_code], ["Patient", r.patient_name], ["Chamber", r.chamber_name],
    ["Appointment date", formatDate(r.appointment_date, { weekday: "long", day: "numeric", month: "long", year: "numeric" })],
    ["Appointment time", r.slot_time ? formatTime(r.slot_time) : "Walk-in queue"],
    ["Booked at", formatDateTime(r.booked_at, tz)], ["Status", status.label],
  ];
  return (
    <div className="overflow-hidden rounded-lg border border-line bg-surface shadow-soft print:shadow-none">
      <div className="bg-ok-bg px-6 py-5 text-center">
        <CheckCircle2 className="mx-auto h-9 w-9 text-ok" aria-hidden />
        <h3 className="mt-2 text-2xl text-navy">Request received</h3>
        <p className="text-sm text-mute">Please keep this confirmation. Your Patient ID is needed on your next visit.</p>
      </div>
      <div className="p-5 sm:p-7">
        <div className="mb-5 flex items-center justify-center gap-4 rounded-md border border-teal/30 bg-teal-50 py-4">
          <div className="text-center"><p className="text-[11px] uppercase tracking-wider text-teal-700">Queue number</p><p className="font-display text-4xl text-navy">{String(r.queue_number).padStart(2, "0")}</p></div>
          <p className="max-w-[180px] text-xs text-mute"><Clock className="mr-1 inline h-3 w-3" />Your queue position at {r.chamber_name} for that day. It follows booking order and is separate from appointment time.</p>
        </div>
        <dl className="divide-y divide-line text-sm">
          {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2.5"><dt className="text-mute">{k}</dt><dd className="text-right font-medium text-ink">{v}</dd></div>)}
        </dl>
        {r.patient_code.includes("•") && <p className="mt-3 text-xs text-mute">We found your existing record. For privacy, your full Patient ID is partially hidden here.</p>}
        <div className="mt-6 flex flex-col gap-2 sm:flex-row print:hidden">
          <Button variant="outline" className="flex-1" onClick={() => window.print()}><Printer className="h-4 w-4" />Print / save</Button>
          <Button className="flex-1" onClick={onReset}>Book another</Button>
        </div>
      </div>
    </div>
  );
}
