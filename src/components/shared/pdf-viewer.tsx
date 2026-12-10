"use client";
import { useEffect, useRef, useState } from "react";
import { ExternalLink, Loader2, Minus, Plus } from "lucide-react";

const MAX_PAGES = 40;

/** Renders PDF pages to canvases with pdf.js (works on phones where <iframe> PDFs show only page 1). */
export function PdfViewer({ url }: { url: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const pagesRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [zoom, setZoom] = useState(1);
  const [total, setTotal] = useState(0);
  const docRef = useRef<import("pdfjs-dist").PDFDocumentProxy | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        const doc = await pdfjs.getDocument({ url }).promise;
        if (cancelled) return;
        docRef.current = doc; setTotal(doc.numPages); setState("ready");
      } catch { if (!cancelled) setState("error"); }
    })();
    return () => { cancelled = true; void docRef.current?.destroy(); };
  }, [url]);

  useEffect(() => {
    const doc = docRef.current, host = pagesRef.current, w = wrap.current;
    if (state !== "ready" || !doc || !host || !w) return;
    let cancelled = false;
    host.replaceChildren();
    (async () => {
      const width = (w.clientWidth - 16) * zoom;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGES); n++) {
        if (cancelled) return;
        const page = await doc.getPage(n);
        const base = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: width / base.width });
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(vp.width * dpr); canvas.height = Math.floor(vp.height * dpr);
        canvas.style.width = `${vp.width}px`; canvas.style.height = `${vp.height}px`;
        canvas.className = "mx-auto mb-3 bg-white shadow-lg";
        host.appendChild(canvas);
        await page.render({ canvasContext: canvas.getContext("2d")!, viewport: vp, transform: [dpr, 0, 0, dpr, 0, 0] }).promise;
      }
    })();
    return () => { cancelled = true; };
  }, [state, zoom]);

  return (
    <div className="relative h-full w-full">
      <div ref={wrap} className="h-full w-full overflow-auto overscroll-contain px-2 py-3" style={{ WebkitOverflowScrolling: "touch" }}>
        {state === "loading" && <div className="flex h-full items-center justify-center text-white/80"><Loader2 className="mr-2 h-5 w-5 animate-spin" />Loading PDF…</div>}
        {state === "error" && (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center text-white/90">
            <p>This PDF can’t be previewed in your browser.</p>
            <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-md bg-white px-4 py-2.5 text-sm font-medium text-navy"><ExternalLink className="h-4 w-4" />Open PDF</a>
          </div>
        )}
        <div ref={pagesRef} />
        {state === "ready" && total > MAX_PAGES && <p className="py-3 text-center text-xs text-white/70">Showing first {MAX_PAGES} of {total} pages. Download for the full file.</p>}
      </div>
      {state === "ready" && (
        <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/70 p-1 text-white backdrop-blur">
          <button aria-label="Zoom out" className="rounded-full p-2.5 hover:bg-white/15" onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.25).toFixed(2)))}><Minus className="h-4 w-4" /></button>
          <span className="w-12 text-center text-xs tabular-nums">{Math.round(zoom * 100)}%</span>
          <button aria-label="Zoom in" className="rounded-full p-2.5 hover:bg-white/15" onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}><Plus className="h-4 w-4" /></button>
        </div>
      )}
    </div>
  );
}
