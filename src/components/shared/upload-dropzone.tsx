"use client";
import { useCallback, useMemo, useRef, useState } from "react";
import { Camera, CheckCircle2, FileText, ImageIcon, RotateCw, UploadCloud, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/form";
import { createClient } from "@/lib/supabase/client";
import { registerDocument } from "@/actions/documents";
import { ALLOWED_EXT, ALLOWED_MIME, CATEGORY_META, CATEGORY_ORDER, DOC_BUCKET } from "@/lib/constants";
import { formatBytes, cn } from "@/lib/utils";
import type { DocumentCategory } from "@/lib/types";

type Item = { id: string; file: File; category: DocumentCategory; progress: number; status: "ready" | "uploading" | "done" | "error"; error?: string };

async function sniffOK(file: File): Promise<boolean> {
  const b = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const is = (...x: number[]) => x.every((v, i) => b[i] === v);
  return is(0xff, 0xd8, 0xff) || is(0x89, 0x50, 0x4e, 0x47) || is(0x25, 0x50, 0x44, 0x46) || (is(0x52, 0x49, 0x46, 0x46) && b[8] === 0x57 && b[9] === 0x45);
}

function xhrUpload(url: string, token: string, anon: string, file: File, onProgress: (p: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("POST", url);
    x.setRequestHeader("Authorization", `Bearer ${token}`);
    x.setRequestHeader("apikey", anon);
    x.setRequestHeader("x-upsert", "false");
    x.setRequestHeader("cache-control", "max-age=3600");
    x.setRequestHeader("Content-Type", file.type);
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new Error(x.status >= 500 ? "network" : `rejected:${x.status}`)));
    x.onerror = () => reject(new Error("network"));
    x.ontimeout = () => reject(new Error("network"));
    x.send(file);
  });
}

export function UploadDropzone({ patientId, defaultCategory = "prescription", maxMb, onDone }: {
  patientId: string; defaultCategory?: DocumentCategory; maxMb: number; onDone: () => void;
}) {
  const supabase = useMemo(() => createClient(), []);
  const [items, setItems] = useState<Item[]>([]);
  const [category, setCategory] = useState<DocumentCategory>(defaultCategory);
  const [desc, setDesc] = useState("");
  const [notes, setNotes] = useState("");
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);

  const patch = (id: string, p: Partial<Item>) => setItems((l) => l.map((i) => (i.id === id ? { ...i, ...p } : i)));

  const add = useCallback(async (files: FileList | File[]) => {
    const next: Item[] = [];
    for (const f of Array.from(files)) {
      const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
      if (!ALLOWED_EXT.includes(ext) || !(ALLOWED_MIME as readonly string[]).includes(f.type)) { toast.error(`${f.name}: only JPG, PNG, WEBP or PDF`); continue; }
      if (f.size > maxMb * 1048576) { toast.error(`${f.name}: larger than ${maxMb} MB`); continue; }
      if (!(await sniffOK(f))) { toast.error(`${f.name}: file contents don't match its type`); continue; }
      next.push({ id: crypto.randomUUID(), file: f, category, progress: 0, status: "ready" });
    }
    setItems((l) => [...l, ...next]);
  }, [category, maxMb]);

  async function uploadOne(it: Item): Promise<boolean> {
    patch(it.id, { status: "uploading", progress: 0, error: undefined });
    const ext = it.file.name.split(".").pop()!.toLowerCase().replace("jpeg", "jpg");
    const path = `${patientId}/${crypto.randomUUID()}.${ext}`;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { patch(it.id, { status: "error", error: "Session expired — sign in again" }); return false; }
    const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/${DOC_BUCKET}/${path}`;
    let lastErr = "";
    for (let attempt = 0; attempt < 3; attempt++) {           // automatic retry on network failures
      try {
        await xhrUpload(url, session.access_token, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, it.file, (p) => patch(it.id, { progress: p }));
        lastErr = ""; break;
      } catch (e) {
        lastErr = (e as Error).message;
        if (!lastErr.startsWith("network")) break;
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
      }
    }
    if (lastErr) { patch(it.id, { status: "error", error: lastErr.startsWith("network") ? "Network problem — tap retry" : "Not allowed to upload here" }); return false; }
    const res = await registerDocument({
      patientId, category: it.category, storagePath: path, fileName: it.file.name, mimeType: it.file.type, sizeBytes: it.file.size,
      description: desc || undefined, clinicalNotes: notes || undefined,
    });
    if (!res.ok) { patch(it.id, { status: "error", error: res.error }); return false; }
    patch(it.id, { status: "done", progress: 100 });
    return true;
  }

  async function startUpload() {
    setBusy(true);
    let okCount = 0;
    for (const it of items.filter((i) => i.status === "ready" || i.status === "error")) if (await uploadOne(it)) okCount++;
    setBusy(false);
    if (okCount) { toast.success(`${okCount} document${okCount > 1 ? "s" : ""} uploaded`); onDone(); }
  }

  const pendingCount = items.filter((i) => i.status === "ready" || i.status === "error").length;

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); void add(e.dataTransfer.files); }}
        className={cn("rounded-lg border-2 border-dashed p-6 text-center transition-colors", drag ? "border-teal bg-teal-50" : "border-line bg-paper")}>
        <UploadCloud className="mx-auto h-8 w-8 text-teal" aria-hidden />
        <p className="mt-2 text-sm font-medium text-ink">Drag & drop files here</p>
        <p className="text-xs text-mute">JPG, PNG, WEBP or PDF · up to {maxMb} MB each</p>
        <div className="mt-4 flex flex-col justify-center gap-2 sm:flex-row">
          <Button type="button" variant="outline" onClick={() => fileRef.current?.click()}><FileText className="h-4 w-4" />Browse files</Button>
          <Button type="button" variant="soft" onClick={() => camRef.current?.click()}><Camera className="h-4 w-4" />Take photo</Button>
        </div>
        <input ref={fileRef} type="file" hidden multiple accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => { if (e.target.files) void add(e.target.files); e.target.value = ""; }} />
        <input ref={camRef} type="file" hidden accept="image/*" capture="environment" onChange={(e) => { if (e.target.files) void add(e.target.files); e.target.value = ""; }} />
      </div>

      <Field label="Category (for newly added files)">
        <Select value={category} onChange={(e) => setCategory(e.target.value as DocumentCategory)}>
          {CATEGORY_ORDER.map((c) => <option key={c} value={c}>{CATEGORY_META[c].label}</option>)}
        </Select>
      </Field>

      {items.length > 0 && (
        <ul className="divide-y divide-line rounded-md border border-line">
          {items.map((it) => (
            <li key={it.id} className="flex items-center gap-3 p-3">
              {it.file.type === "application/pdf" ? <FileText className="h-5 w-5 shrink-0 text-danger" /> : <ImageIcon className="h-5 w-5 shrink-0 text-teal" />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-ink">{it.file.name}</p>
                <p className="text-xs text-mute">{formatBytes(it.file.size)} · {CATEGORY_META[it.category].label}</p>
                {it.status === "uploading" && <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-navy-100"><div className="h-full bg-teal transition-all" style={{ width: `${it.progress}%` }} /></div>}
                {it.status === "error" && <p className="mt-1 text-xs text-danger">{it.error}</p>}
              </div>
              {it.status === "done" && <CheckCircle2 className="h-5 w-5 text-ok" />}
              {it.status === "error" && <button onClick={() => uploadOne(it)} aria-label="Retry" className="rounded p-2 text-teal-700 hover:bg-teal-50"><RotateCw className="h-4 w-4" /></button>}
              {(it.status === "ready" || it.status === "error") && <button onClick={() => setItems((l) => l.filter((x) => x.id !== it.id))} aria-label="Remove" className="rounded p-2 text-mute hover:bg-navy-50"><X className="h-4 w-4" /></button>}
            </li>
          ))}
        </ul>
      )}

      <Field label="Description" optional><Textarea rows={2} value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={1000} placeholder="e.g. Upper left molar, before extraction" /></Field>
      <Field label="Clinical notes" optional><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={4000} /></Field>

      <Button className="w-full" size="lg" disabled={!pendingCount} loading={busy} onClick={startUpload}>
        Upload {pendingCount > 0 ? `${pendingCount} file${pendingCount > 1 ? "s" : ""}` : ""}
      </Button>
    </div>
  );
}
