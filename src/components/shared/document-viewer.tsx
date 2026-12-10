"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Download, Loader2, X } from "lucide-react";
import { getDocumentUrl } from "@/actions/documents";
import { ImageZoom } from "./image-zoom";

const PdfViewer = dynamic(() => import("./pdf-viewer").then((m) => m.PdfViewer), { ssr: false });

/** Full-screen viewer. The signed URL is requested only when opened and expires after 2 minutes. */
export function DocumentViewer({ docId, title, onClose }: { docId: string; title: string; onClose: () => void }) {
  const [data, setData] = useState<{ url: string; mime: string; name: string } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    getDocumentUrl(docId).then((r) => { if (!live) return; if (r.ok && r.data) setData(r.data); else setErr(r.ok ? "Unavailable" : r.error); });
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { live = false; window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [docId, onClose]);

  async function download() {
    const r = await getDocumentUrl(docId, true);
    if (r.ok && r.data) window.location.href = r.data.url;
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-[60] flex flex-col bg-navy-900/95">
      <div className="flex items-center justify-between gap-3 px-4 py-3 text-white" style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}>
        <p className="min-w-0 truncate text-sm font-medium">{title}</p>
        <div className="flex shrink-0 items-center gap-1">
          <button onClick={download} disabled={!data} className="inline-flex items-center gap-2 rounded-md bg-white/10 px-3 py-2 text-sm hover:bg-white/20 disabled:opacity-40"><Download className="h-4 w-4" /><span className="hidden sm:inline">Download</span></button>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-2 hover:bg-white/15"><X className="h-6 w-6" /></button>
        </div>
      </div>
      <div className="relative min-h-0 flex-1">
        {!data && !err && <div className="flex h-full items-center justify-center text-white/80"><Loader2 className="mr-2 h-5 w-5 animate-spin" />Opening…</div>}
        {err && <p className="flex h-full items-center justify-center px-6 text-center text-white/90">{err}</p>}
        {data && (data.mime === "application/pdf" ? <PdfViewer url={data.url} /> : <ImageZoom src={data.url} alt={title} />)}
      </div>
    </div>
  );
}
