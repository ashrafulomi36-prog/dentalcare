"use client";
import { useRef, useState, useCallback } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";

/** Pinch-to-zoom (touch), wheel zoom (desktop), drag to pan, double-tap to toggle. No dependencies. */
export function ImageZoom({ src, alt }: { src: string; alt: string }) {
  const [t, setT] = useState({ s: 1, x: 0, y: 0 });
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const last = useRef<{ dist: number; s: number } | null>(null);
  const lastTap = useRef(0);

  const clamp = (s: number) => Math.min(8, Math.max(1, s));
  const zoomTo = useCallback((s: number) => setT((p) => { const n = clamp(s); return n === 1 ? { s: 1, x: 0, y: 0 } : { ...p, s: n }; }), []);

  function down(e: React.PointerEvent) {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 2) {
      const [a, b] = [...pts.current.values()];
      last.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), s: t.s };
    }
    const now = Date.now();
    if (pts.current.size === 1 && now - lastTap.current < 280) zoomTo(t.s > 1 ? 1 : 2.5);
    lastTap.current = now;
  }
  function move(e: React.PointerEvent) {
    const prev = pts.current.get(e.pointerId);
    if (!prev) return;
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 2 && last.current) {
      const [a, b] = [...pts.current.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const s = clamp(last.current.s * (d / last.current.dist));
      setT((p) => (s === 1 ? { s, x: 0, y: 0 } : { ...p, s }));
    } else if (pts.current.size === 1 && t.s > 1) {
      setT((p) => ({ ...p, x: p.x + (e.clientX - prev.x), y: p.y + (e.clientY - prev.y) }));
    }
  }
  function up(e: React.PointerEvent) { pts.current.delete(e.pointerId); if (pts.current.size < 2) last.current = null; }

  return (
    <div className="relative h-full w-full select-none overflow-hidden" style={{ touchAction: "none" }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onWheel={(e) => zoomTo(t.s * (e.deltaY < 0 ? 1.15 : 0.87))}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} draggable={false} className="absolute inset-0 m-auto max-h-full max-w-full object-contain"
        style={{ transform: `translate(${t.x}px, ${t.y}px) scale(${t.s})`, transition: pts.current.size ? "none" : "transform .15s" }} />
      <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/60 p-1 text-white backdrop-blur" onPointerDown={(e) => e.stopPropagation()}>
        <button aria-label="Zoom out" className="rounded-full p-2.5 hover:bg-white/15" onClick={() => zoomTo(t.s / 1.4)}><Minus className="h-4 w-4" /></button>
        <span className="w-12 text-center text-xs tabular-nums">{Math.round(t.s * 100)}%</span>
        <button aria-label="Zoom in" className="rounded-full p-2.5 hover:bg-white/15" onClick={() => zoomTo(t.s * 1.4)}><Plus className="h-4 w-4" /></button>
        <button aria-label="Reset zoom" className="rounded-full p-2.5 hover:bg-white/15" onClick={() => zoomTo(1)}><RotateCcw className="h-4 w-4" /></button>
      </div>
    </div>
  );
}
