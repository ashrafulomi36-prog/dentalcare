"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Search, UserX, X } from "lucide-react";
import { searchPatients, type SearchHit } from "@/actions/patients";
import { cn } from "@/lib/utils";

/** Debounced live search (name, patient ID, mobile). Doctor-only: the action, SQL function and RLS all refuse patients. */
export function PatientSearch({ className, autoFocus }: { className?: string; autoFocus?: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const seq = useRef(0);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const term = q.trim();
    if (!term) { setHits(null); setLoading(false); setError(null); return; }
    setLoading(true);
    const my = ++seq.current;
    const t = setTimeout(async () => {
      const r = await searchPatients(term);
      if (my !== seq.current) return;              // ignore stale responses
      setLoading(false);
      if (r.ok) { setHits(r.data ?? []); setError(null); setActive(0); } else setError(r.error);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const h = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  const go = (id: string) => { setOpen(false); setQ(""); setHits(null); router.push(`/doctor/patients/${id}`); };

  return (
    <div ref={box} className={cn("relative", className)}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-mute" aria-hidden />
        <input
          type="search" value={q} autoFocus={autoFocus} placeholder="Search name, patient ID or mobile…" aria-label="Search patients"
          autoComplete="off" enterKeyHint="search"
          onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, (hits?.length ?? 1) - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            if (e.key === "Enter" && hits?.[active]) go(hits[active].id);
            if (e.key === "Escape") setOpen(false);
          }}
          className="h-12 w-full rounded-lg border border-line bg-surface pl-11 pr-10 text-[16px] shadow-soft placeholder:text-mute/70 focus:border-teal focus:outline-none focus:ring-2 focus:ring-teal/25"
        />
        {loading ? <Loader2 className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-mute" />
          : q && <button onClick={() => { setQ(""); setHits(null); }} aria-label="Clear" className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-2 text-mute hover:text-ink"><X className="h-4 w-4" /></button>}
      </div>

      {open && q.trim() && (
        <div className="absolute inset-x-0 top-[calc(100%+6px)] z-40 max-h-[60dvh] overflow-y-auto rounded-lg border border-line bg-surface shadow-lift" role="listbox">
          {error && <p className="p-4 text-sm text-danger">{error}</p>}
          {!error && hits && hits.length === 0 && !loading && (
            <div className="flex flex-col items-center gap-1 p-6 text-center"><UserX className="h-6 w-6 text-mute" /><p className="text-sm font-medium text-ink">No patient found</p><p className="text-xs text-mute">Try part of the name, the full ID, or the mobile number.</p></div>
          )}
          {hits?.map((h, i) => (
            <button key={h.id} role="option" aria-selected={i === active} onMouseEnter={() => setActive(i)} onClick={() => go(h.id)}
              className={cn("flex w-full items-center justify-between gap-3 border-b border-line/70 px-4 py-3 text-left last:border-0", i === active && "bg-teal-50")}>
              <span className="min-w-0"><span className="block truncate font-medium text-ink">{h.full_name}</span><span className="block text-xs tabular-nums text-mute">{h.mobile}</span></span>
              <span className="shrink-0 rounded bg-navy-50 px-2 py-1 text-xs font-medium tabular-nums text-navy">{h.patient_code}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
