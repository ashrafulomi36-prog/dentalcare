# Architecture (Phase 1 summary)

**Request paths**
```
Visitor ──► Next.js server ──► Supabase (anon key, RLS: public read only; 3 RPCs for dates/slots/schedule)
Visitor ──► submitBooking (server action: zod, honeypot, rate limit) ──► service-role ──► book_appointment()  [one tx, advisory lock]
Patient ──► browser/server (user JWT) ──► RLS: own rows only ──► private storage (own folder)
Doctor  ──► middleware gate + requireDoctor()/assertDoctor() + RLS (is_doctor()) ──► everything
```
**Tables:** profiles · patients · patient_id_counters · chambers · chamber_schedules · chamber_exceptions · doctor_settings · appointments · patient_documents · audit_logs · rate_limits.
Relationships: patient 1─* appointments, 1─* documents; chamber 1─* schedules/exceptions/appointments (`ON DELETE RESTRICT` for records, `CASCADE` for schedule rows).
**Indexes:** trigram GIN on name / patient code / mobile (fast `ILIKE '%x%'` search at thousands of rows), `(chamber,date,queue)`, `(date,created_at)`, `(patient,date)`, `(patient,category,created_at)`.

**Doctor mobile UX:** sticky search on every page; bottom nav (Dashboard · Patients · Appointments · Chambers · Settings); queue rendered as cards (no tables); 44 px+ touch targets; 16 px inputs (no iOS zoom); camera capture in uploader; full-screen pinch-zoom viewer; pdf.js viewer.

**Design system:** navy `#0E2A47`, teal `#3F8F8B`, warm off-white `#F8F6F1`, charcoal text; Fraunces (display) + Inter (UI), self-hosted via Fontsource; 6–10 px radii, hairline borders, soft shadows; motion limited to entrance reveals, step transitions, and a live "in progress" pulse; respects `prefers-reduced-motion`.
