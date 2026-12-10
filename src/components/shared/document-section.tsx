"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText, ImageIcon, Plus, Trash2, Eye } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/misc";
import { DocumentViewer } from "./document-viewer";
import { UploadDropzone } from "./upload-dropzone";
import { deleteDocument } from "@/actions/documents";
import { CATEGORY_META, CATEGORY_ORDER } from "@/lib/constants";
import { formatDate } from "@/lib/dates";
import { formatBytes } from "@/lib/utils";
import type { PatientDocument } from "@/lib/types";

export function DocumentSection({ patientId, docs, viewerRole, viewerId, maxMb, canUpload = true, openUploadSignal }: {
  patientId: string; docs: PatientDocument[]; viewerRole: "doctor" | "patient"; viewerId: string; maxMb: number; canUpload?: boolean; openUploadSignal?: number;
}) {
  const router = useRouter();
  const [viewing, setViewing] = useState<PatientDocument | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [lastSignal, setLastSignal] = useState(openUploadSignal ?? 0);
  const [, start] = useTransition();
  if ((openUploadSignal ?? 0) !== lastSignal) { setLastSignal(openUploadSignal ?? 0); setUploadOpen(true); }

  const canDelete = (d: PatientDocument) => viewerRole === "doctor" || (d.uploaded_by === viewerId && d.uploader_role === "patient");
  const label = (d: PatientDocument) => `${d.title || CATEGORY_META[d.category].label} — ${formatDate(d.created_at)}`;

  function remove(d: PatientDocument) {
    if (!confirm(`Delete "${label(d)}"? This cannot be undone.`)) return;
    start(async () => {
      const r = await deleteDocument(d.id);
      if (r.ok) { toast.success("Document deleted"); router.refresh(); } else toast.error(r.error);
    });
  }

  const groups = CATEGORY_ORDER.map((c) => ({ c, items: docs.filter((d) => d.category === c) })).filter((g) => g.items.length);

  return (
    <section aria-labelledby="docs-h">
      <div className="mb-4 flex items-center justify-between">
        <h2 id="docs-h" className="text-xl text-navy">Documents <span className="text-base text-mute">({docs.length})</span></h2>
        {canUpload && <Button size="sm" onClick={() => setUploadOpen(true)}><Plus className="h-4 w-4" />Upload</Button>}
      </div>

      {groups.length === 0 ? (
        <EmptyState icon={<FileText className="h-8 w-8" />} title="No documents yet" action={canUpload ? <Button onClick={() => setUploadOpen(true)}>Upload the first document</Button> : undefined}>
          Prescriptions, dental X-rays and reports will appear here.
        </EmptyState>
      ) : (
        <div className="space-y-6">
          {groups.map(({ c, items }) => (
            <div key={c}>
              <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-mute">{CATEGORY_META[c].plural}</h3>
              <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
                {items.map((d) => (
                  <li key={d.id} className="flex items-center gap-1 pr-2 hover:bg-navy-50/50">
                    <button onClick={() => setViewing(d)} className="flex min-w-0 flex-1 items-center gap-3 p-3.5 text-left">
                      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md ${d.mime_type === "application/pdf" ? "bg-danger-bg text-danger" : "bg-teal-100 text-teal-700"}`}>
                        {d.mime_type === "application/pdf" ? <FileText className="h-5 w-5" /> : <ImageIcon className="h-5 w-5" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[15px] font-medium text-ink">{label(d)}</span>
                        <span className="block truncate text-xs text-mute">Uploaded by {d.uploader_role === "doctor" ? "Doctor" : "Patient"} · {formatBytes(d.size_bytes)}{d.description ? ` · ${d.description}` : ""}</span>
                        {d.clinical_notes && viewerRole === "doctor" && <span className="mt-0.5 block truncate text-xs italic text-teal-700">Note: {d.clinical_notes}</span>}
                      </span>
                    </button>
                    <button onClick={() => setViewing(d)} aria-label="Open" className="hidden rounded-md p-2.5 text-mute hover:bg-navy-50 sm:block"><Eye className="h-4 w-4" /></button>
                    {canDelete(d) && <button onClick={() => remove(d)} aria-label="Delete" className="rounded-md p-2.5 text-mute hover:bg-danger-bg hover:text-danger"><Trash2 className="h-4 w-4" /></button>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {viewing && <DocumentViewer docId={viewing.id} title={label(viewing)} onClose={() => setViewing(null)} />}
      <Dialog open={uploadOpen} onOpenChange={setUploadOpen}>
        <DialogContent title="Upload documents" description="Add prescriptions, X-rays or reports.">
          <UploadDropzone patientId={patientId} maxMb={maxMb} onDone={() => { setUploadOpen(false); router.refresh(); }} />
        </DialogContent>
      </Dialog>
    </section>
  );
}
