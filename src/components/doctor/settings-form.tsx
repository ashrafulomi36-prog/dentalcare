"use client";
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ImagePlus, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Card, Switch } from "@/components/ui/misc";
import { createClient } from "@/lib/supabase/client";
import { saveSettings } from "@/actions/clinic";
import { SITE_BUCKET } from "@/lib/constants";
import type { DoctorSettings, Qualification } from "@/lib/types";

const TZ = ["Asia/Dhaka", "Asia/Kolkata", "Asia/Karachi", "Asia/Dubai", "Europe/London", "America/New_York", "UTC"];

export function SettingsForm({ initial, portraitUrl }: { initial: DoctorSettings; portraitUrl: string | null }) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [s, setS] = useState(initial);
  const [lines, setLines] = useState({ spec: initial.specializations.join("\n"), ach: initial.achievements.join("\n") });
  const [photo, setPhoto] = useState<string | null>(portraitUrl);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof DoctorSettings>(k: K, v: DoctorSettings[K]) => setS((p) => ({ ...p, [k]: v }));
  const nul = (v: string) => (v.trim() ? v.trim() : null);

  async function uploadPortrait(f: File) {
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) return toast.error("Use a JPG, PNG or WEBP image");
    if (f.size > 5 * 1048576) return toast.error("Image must be under 5 MB");
    setUploading(true);
    const path = `portrait-${Date.now()}.${f.type.split("/")[1].replace("jpeg", "jpg")}`;
    const { error } = await supabase.storage.from(SITE_BUCKET).upload(path, f, { contentType: f.type, upsert: false });
    setUploading(false);
    if (error) return toast.error("Upload failed");
    set("portrait_path", path);
    setPhoto(URL.createObjectURL(f));
    toast.success("Portrait uploaded — remember to save");
  }

  async function save() {
    setBusy(true);
    const r = await saveSettings({
      ...s, contact_phone: nul(s.contact_phone ?? ""), contact_whatsapp: nul(s.contact_whatsapp ?? ""), contact_email: nul(s.contact_email ?? ""),
      qualifications: s.qualifications.filter((q) => q.degree.trim()),
      specializations: lines.spec.split("\n").map((x) => x.trim()).filter(Boolean),
      achievements: lines.ach.split("\n").map((x) => x.trim()).filter(Boolean),
    });
    setBusy(false);
    if (r.ok) { toast.success("Settings saved"); router.refresh(); } else toast.error(r.error);
  }

  const updQ = (i: number, p: Partial<Qualification>) => set("qualifications", s.qualifications.map((q, j) => (j === i ? { ...q, ...p } : q)));
  const Row = ({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) => (
    <div className="flex items-center justify-between gap-4 py-3"><div><p className="text-sm font-medium">{title}</p>{hint && <p className="text-xs text-mute">{hint}</p>}</div>{children}</div>
  );

  return (
    <div className="space-y-6">
      <Card className="space-y-5 p-5">
        <h2 className="text-lg text-navy">Public profile</h2>
        <div className="flex items-center gap-4">
          <div className="relative h-24 w-20 shrink-0 overflow-hidden rounded-md border border-line bg-navy-50">{photo && <Image src={photo} alt="Portrait" fill className="object-cover" unoptimized />}</div>
          <div><Button variant="outline" size="sm" loading={uploading} onClick={() => fileRef.current?.click()}><ImagePlus className="h-4 w-4" />{photo ? "Replace portrait" : "Upload portrait"}</Button>
            <p className="mt-1.5 text-xs text-mute">Shown on the homepage. Use a professional, well-lit photo (4:5 works best).</p></div>
          <input ref={fileRef} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => e.target.files?.[0] && uploadPortrait(e.target.files[0])} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Doctor name"><Input value={s.doctor_name} onChange={(e) => set("doctor_name", e.target.value)} /></Field>
          <Field label="Clinic name"><Input value={s.clinic_name} onChange={(e) => set("clinic_name", e.target.value)} /></Field>
          <Field label="Professional designation"><Input value={s.designation} onChange={(e) => set("designation", e.target.value)} /></Field>
          <Field label="Dental specialization"><Input value={s.specialization} onChange={(e) => set("specialization", e.target.value)} /></Field>
        </div>
        <Field label="Short introduction" hint="Shown under your name in the hero section"><Textarea rows={2} maxLength={400} value={s.intro} onChange={(e) => set("intro", e.target.value)} /></Field>
        <Field label="Biography" hint="Separate paragraphs with a blank line"><Textarea rows={6} value={s.bio} onChange={(e) => set("bio", e.target.value)} /></Field>
        <Field label="Years of experience" optional><Input type="number" min={0} max={80} value={s.experience_years ?? ""} onChange={(e) => set("experience_years", e.target.value ? Number(e.target.value) : null)} /></Field>
      </Card>

      <Card className="space-y-4 p-5">
        <div className="flex items-center justify-between"><h2 className="text-lg text-navy">Qualifications & degrees</h2>
          <Button variant="soft" size="sm" onClick={() => set("qualifications", [...s.qualifications, { degree: "", institution: "", year: "" }])}><Plus className="h-4 w-4" />Add</Button></div>
        {s.qualifications.map((q, i) => (
          <div key={i} className="grid grid-cols-[1fr_auto] items-end gap-2 sm:grid-cols-[1.2fr_1.5fr_90px_auto]">
            <Field label="Degree"><Input value={q.degree} onChange={(e) => updQ(i, { degree: e.target.value })} placeholder="BDS, MSc…" /></Field>
            <Field label="Institution" className="col-span-2 sm:col-span-1 sm:order-none order-last"><Input value={q.institution} onChange={(e) => updQ(i, { institution: e.target.value })} /></Field>
            <Field label="Year" className="order-none"><Input value={q.year} onChange={(e) => updQ(i, { year: e.target.value })} maxLength={10} /></Field>
            <Button variant="ghost" size="icon" aria-label="Remove" onClick={() => set("qualifications", s.qualifications.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button>
          </div>
        ))}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Specializations" hint="One per line"><Textarea rows={4} value={lines.spec} onChange={(e) => setLines({ ...lines, spec: e.target.value })} /></Field>
          <Field label="Professional achievements" hint="One per line"><Textarea rows={4} value={lines.ach} onChange={(e) => setLines({ ...lines, ach: e.target.value })} /></Field>
        </div>
      </Card>

      <Card className="space-y-4 p-5">
        <h2 className="text-lg text-navy">Clinic contact</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Phone" optional><Input type="tel" value={s.contact_phone ?? ""} onChange={(e) => set("contact_phone", e.target.value)} /></Field>
          <Field label="WhatsApp" optional><Input type="tel" value={s.contact_whatsapp ?? ""} onChange={(e) => set("contact_whatsapp", e.target.value)} /></Field>
          <Field label="Email" optional><Input type="email" value={s.contact_email ?? ""} onChange={(e) => set("contact_email", e.target.value)} /></Field>
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="text-lg text-navy">Booking & uploads</h2>
        <div className="divide-y divide-line">
          <Row title="Online booking" hint="Turn off to pause all website bookings"><Switch checked={s.booking_enabled} onChange={(v) => set("booking_enabled", v)} label="Online booking" /></Row>
          <Row title="Auto-confirm bookings" hint="Otherwise new bookings start as Pending"><Switch checked={s.auto_confirm} onChange={(v) => set("auto_confirm", v)} label="Auto-confirm" /></Row>
          <Row title="Patients may upload documents"><Switch checked={s.patient_uploads_enabled} onChange={(v) => set("patient_uploads_enabled", v)} label="Patient uploads" /></Row>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Book up to (days ahead)"><Input type="number" min={1} max={180} value={s.booking_window_days} onChange={(e) => set("booking_window_days", Number(e.target.value))} /></Field>
          <Field label="Stop same-day booking (min before close)"><Input type="number" min={0} max={600} value={s.same_day_cutoff_minutes} onChange={(e) => set("same_day_cutoff_minutes", Number(e.target.value))} /></Field>
          <Field label="Max upload size (MB, ≤15)"><Input type="number" min={1} max={15} value={s.max_upload_mb} onChange={(e) => set("max_upload_mb", Number(e.target.value))} /></Field>
          <Field label="Clinic timezone"><Select value={s.timezone} onChange={(e) => set("timezone", e.target.value)}>{[...new Set([s.timezone, ...TZ])].map((t) => <option key={t}>{t}</option>)}</Select></Field>
        </div>
      </Card>

      <div className="sticky bottom-20 z-10 lg:bottom-4"><Button size="lg" className="w-full shadow-lift sm:w-auto" loading={busy} onClick={save}>Save all settings</Button></div>
    </div>
  );
}
