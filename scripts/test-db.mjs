// Runs every migration against an in-process Postgres (PGlite) with minimal Supabase stubs
// and asserts the booking/queue/RLS behaviour. Usage: npm run test:db
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "supabase");
const db = new PGlite({ extensions: { pg_trgm } });
let passed = 0, failed = 0;
const ok = (c, m) => { if (c) { passed++; console.log("  ✔", m); } else { failed++; console.log("  ✘ FAIL:", m); } };

async function as(role, uid, fn) {
  await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false);`);
  try { return await fn(); } finally { await db.exec("reset role; select set_config('request.jwt.claim.sub','',false);"); }
}
async function err(fn) { try { await fn(); return null; } catch (e) { return String(e.message || e); } }
const q = async (sql, params) => (await db.query(sql, params)).rows;

// ---- Supabase stubs ----------------------------------------------------------
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth; create schema storage; create schema extensions;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner_id text);
  alter table storage.objects enable row level security;
  grant usage on schema public, auth, storage, extensions to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  grant select, insert, update, delete on storage.objects to authenticated;
  grant select on storage.buckets to authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  set search_path = public, extensions;
`);
await db.exec("set search_path = public, extensions;");

console.log("Applying migrations…");
for (const f of readdirSync(path.join(root, "migrations")).sort()) {
  await db.exec(readFileSync(path.join(root, "migrations", f), "utf8"));
  console.log("  applied", f);
}
await db.exec(readFileSync(path.join(root, "seed.sql"), "utf8"));
await db.exec("grant usage on schema public to anon, authenticated, service_role;");

// ---- users ---------------------------------------------------------------------
const mk = async (email, name) => (await q("insert into auth.users (email, raw_user_meta_data) values ($1, $2::jsonb) returning id", [email, JSON.stringify({ full_name: name, role: "doctor" })]))[0].id;
const DOC = await mk("doc@x.com", "Dr Test"), PA = await mk("a@x.com", "Pat A"), PB = await mk("b@x.com", "Pat B");

console.log("\nProfiles / roles");
ok((await q("select role from profiles where id=$1", [PA]))[0].role === "patient", "signup metadata cannot make a user a doctor (role stays 'patient')");
await db.query("update profiles set role='doctor' where id=$1", [DOC]); // done by operator (provisioning)
ok((await as("authenticated", PA, () => err(() => db.query("update profiles set role='doctor' where id=$1", [PA])))) !== null, "patient cannot self-promote to doctor (column privilege)");

// ---- schedule helpers ----------------------------------------------------------
const chambers = await q("select id, ordinal from chambers order by ordinal");
const [c1, c2, c3] = chambers.map((c) => c.id);
const dates = async (c) => as("anon", null, async () => q("select * from bookable_dates($1)", [c]));
const d1 = (await dates(c1))[0], d2 = (await dates(c2))[0];
console.log("\nPublic schedule");
ok(!!d1 && !!d2, `bookable dates computed from DB (c1 ${d1?.day?.toISOString?.().slice(0, 10) ?? d1?.day}, c2 ${d2?.day?.toISOString?.().slice(0, 10) ?? d2?.day})`);
const day1 = new Date(d1.day).toISOString().slice(0, 10), day2 = new Date(d2.day).toISOString().slice(0, 10);
ok((await as("anon", null, () => q("select * from public_schedule()"))).length === 3, "anonymous visitor can read today's schedule for 3 chambers");
const slots = await as("anon", null, () => q("select * from available_slots($1,$2)", [c2, day2]));
ok(slots.length > 0 && slots.some((s) => s.available), `slot chamber produces slots (${slots.length})`);

// ---- booking ------------------------------------------------------------------------
const book = (args) => as("service_role", null, () => q(
  "select book_appointment($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) r",
  [args.c, args.d, args.slot ?? null, args.name, args.dob ?? null, args.age ?? 30, args.gender ?? null, args.mobile, args.code ?? null, args.known ?? null, args.src ?? "public", args.idem ?? null, null]));

console.log("\nBooking + queue");
const names = ["Zara Zaman", "Aaron Ali", "Mina Rahman", "Karim Hasan"];
const res = [];
for (let i = 0; i < names.length; i++) res.push((await book({ c: c1, d: day1, name: names[i], mobile: `0171100000${i}`, idem: `k${i}` }))[0].r);
ok(res.map((r) => r.queue_number).join() === "1,2,3,4", "walk-in queue numbers follow booking order (NOT alphabetical): " + res.map((r) => r.queue_number));
ok(new Set(res.map((r) => r.patient_code)).size === 4 && /^DNT-\d{4}-\d{6}$/.test(res[0].patient_code), "unique patient IDs generated: " + res.map((r) => r.patient_code).join(", "));
const other = (await book({ c: c3, d: (await dates(c3))[0] && new Date((await dates(c3))[0].day).toISOString().slice(0, 10), name: "Nusrat Jahan", mobile: "01722222222" }))[0].r;
ok(other.queue_number === 1, "different chamber has its own independent queue starting at 1");
const idem = (await book({ c: c1, d: day1, name: names[0], mobile: "01711000000", idem: "k0" }))[0].r;
ok(idem.idempotent === true && idem.appointment_id === res[0].appointment_id, "retry with same idempotency key returns original (no duplicate)");
ok((await err(() => book({ c: c1, d: day1, name: names[0], mobile: "01711000000", idem: "other-key" }))).includes("DUPLICATE_APPOINTMENT"), "same patient cannot hold two active bookings in the same chamber/day");
const masked = (await book({ c: c1, d: day1, name: "karim hasan", mobile: "+8801711000003", idem: "z" }).catch((e) => ({ e }))) ;
ok(String(masked.e?.message).includes("DUPLICATE_APPOINTMENT"), "name+mobile (+88 prefix, any case) is matched to the existing patient — no duplicate profile");
await db.exec("update appointments set status='cancelled' where queue_number=4");
const m2 = (await book({ c: c1, d: day1, name: "KARIM HASAN", mobile: "01711000003" }))[0].r;
ok(m2.patient_code.includes("••••") && !m2.is_new_patient && m2.queue_number === 5, "existing patient matched by name+mobile; ID masked in public response; queue continues (5)");
const viaCode = (await book({ c: c3, d: new Date((await dates(c3))[0].day).toISOString().slice(0, 10), name: "ignored", mobile: "01711000001", code: res[1].patient_code }))[0].r;
ok(viaCode.patient_code === res[1].patient_code && !viaCode.is_new_patient, "existing patient ID + matching mobile associates the booking with that profile");
ok((await err(() => book({ c: c1, d: day1, name: "Mallory", mobile: "01999999999", code: res[1].patient_code }))).includes("PATIENT_MISMATCH"), "existing ID with wrong mobile is rejected");
const s1 = slots.find((s) => s.available).slot_time;
await book({ c: c2, d: day2, slot: s1, name: "Slot One", mobile: "01733333333" });
ok((await err(() => book({ c: c2, d: day2, slot: s1, name: "Slot Two", mobile: "01744444444" }))).includes("SLOT_TAKEN"), "double-booking the same slot is rejected");
ok((await err(() => book({ c: c2, d: day2, slot: "16:07", name: "Odd Slot", mobile: "01755555555" }))).includes("SLOT_INVALID"), "unaligned slot rejected");
ok((await err(() => book({ c: c2, d: day2, name: "No Slot", mobile: "01766666666" }))).includes("SLOT_REQUIRED"), "slot required when chamber uses slots");
const closed = await q("select d::date from generate_series(clinic_today(), clinic_today()+6, '1 day') d where not exists (select 1 from chamber_day_info($1, d::date) where is_open) limit 1", [c3]);
const closedErr = await err(() => book({ c: c3, d: closed[0].d.toISOString().slice(0, 10), name: "Closed Day", mobile: "01788888888" }));
ok(String(closedErr).includes("CHAMBER_CLOSED"), "closed day rejected " + closedErr);
ok((await err(() => book({ c: c1, d: "2020-01-01", name: "Past", mobile: "01788888887" }))).includes("DATE_OUT_OF_RANGE"), "past date rejected");
// exceptions
await db.query("insert into chamber_exceptions (chamber_id, exception_date, is_closed, note) values ($1,$2,true,'Holiday')", [c1, new Date(d1.day).toISOString().slice(0, 10)]);
ok((await err(() => book({ c: c1, d: day1, name: "Holiday", mobile: "01788888886" }))).includes("CHAMBER_CLOSED"), "holiday/temporary closure blocks booking");
await db.query("delete from chamber_exceptions");

// ---- anonymous access --------------------------------------------------------------
console.log("\nAnonymous / public isolation");
ok((await as("anon", null, () => err(() => q("select * from patients")))) !== null, "anon cannot read patients");
ok((await as("anon", null, () => err(() => q("select * from appointments")))) !== null, "anon cannot read appointments");
ok((await as("anon", null, () => err(() => q("select * from patient_documents")))) !== null, "anon cannot read documents");
ok((await as("anon", null, () => err(() => q("select search_patients('a')")))) !== null, "anon cannot search patients");
const anonBook = await as("anon", null, () => err(() => q("select book_appointment($1,$2,null,'X Y',null,30,null,'01790000000',null,null,'public',null,null)", [c1, day1])));
ok(anonBook && anonBook.includes("permission denied"), "anon cannot invoke book_appointment directly (service role only)");
ok((await as("anon", null, () => q("select * from chambers"))).length === 3, "anon can read chambers");
ok((await as("anon", null, () => err(() => q("select * from rate_limits")))) !== null, "anon cannot read rate_limits");
ok((await as("authenticated", PA, () => err(() => q("select rate_limit_hit('x',1,1)")))) !== null, "authenticated cannot call rate_limit_hit");

// ---- patient accounts --------------------------------------------------------------
console.log("\nPatient accounts + RLS");
const mineA = (await as("authenticated", PA, () => q("select create_my_patient('Pat A', '1990-05-05', null, 'male', '01800000001') r")))[0].r;
const mineB = (await as("authenticated", PB, () => q("select create_my_patient('Pat B', null, 41, 'female', '01800000002') r")))[0].r;
ok(mineA.patient_code !== mineB.patient_code, "each registered patient receives their own ID: " + mineA.patient_code + " / " + mineB.patient_code);
ok((await as("authenticated", PA, () => q("select * from patients"))).length === 1, "patient A sees only their own profile");
ok((await as("authenticated", PA, () => err(() => q("select * from search_patients('Pat')")))).includes("FORBIDDEN"), "patient cannot use patient search");
ok((await as("authenticated", PA, () => err(() => db.query("update patients set patient_code='DNT-2026-999999' where id=$1", [mineA.id])))) !== null, "patient cannot change patient ID");
ok((await as("authenticated", PA, () => err(() => db.query("update patients set user_id=$1 where id=$2", [PA, res[0].patient_id ?? mineB.id])))) !== null, "patient cannot reassign user_id");
ok((await as("authenticated", PA, () => err(() => q("insert into patients (patient_code, full_name, mobile, approx_age) values ('DNT-2026-777777','Fake','01811111111',3)")))) !== null, "patient cannot insert patient rows directly");
ok((await as("authenticated", PA, () => q("update patients set full_name='Pat A Updated' where id=$1 returning id", [mineB.id]))).length === 0, "patient cannot edit another patient's profile");
// claim a front-desk record
const claimTarget = res[1];
const wrong = await as("authenticated", PB, () => err(() => q("select claim_patient($1,'01700000000')", [claimTarget.patient_code])));
ok(wrong && wrong.includes("PROFILE_EXISTS") || wrong, "claim by someone who already has a profile is refused");
const PC = await mk("c@x.com", "Pat C");
ok((await as("authenticated", PC, () => err(() => q("select claim_patient($1,'01700000000')", [claimTarget.patient_code])))).includes("CLAIM_FAILED"), "claim with wrong mobile fails");
const claimed = await as("authenticated", PC, () => q("select claim_patient($1,'01711000001') r", [claimTarget.patient_code]));
ok(claimed[0].r.patient_code === claimTarget.patient_code, "claim with correct ID + mobile links the existing record");

// ---- appointments visibility ---------------------------------------------------------
const allC = await as("authenticated", PC, () => q("select * from appointments"));
ok(allC.length === 2 && allC.every((x) => x.patient_id === allC[0].patient_id), "patient sees only their own appointments");
const apptsC = allC.filter((x) => x.chamber_id === c1);
ok((await as("authenticated", PC, () => q("update appointments set status='completed' returning id"))).length === 0, "patient cannot change appointment status");
const ahead = await as("authenticated", PC, () => q("select my_queue_ahead($1) n", [apptsC[0].id]));
ok(ahead[0].n === 1, "patient sees only the count of people ahead");
await as("authenticated", PC, () => q("select cancel_my_appointment($1)", [apptsC[0].id]));
ok((await q("select status from appointments where id=$1", [apptsC[0].id]))[0].status === "cancelled", "patient can cancel their own pending appointment");

// ---- documents -------------------------------------------------------------------------
console.log("\nDocuments + storage policies");
const pathA = `${mineA.id}/${crypto.randomUUID()}.pdf`, pathB = `${mineB.id}/${crypto.randomUUID()}.pdf`;
const insObj = (p, uid) => db.query("insert into storage.objects (bucket_id,name,owner_id) values ('patient-documents',$1,$2)", [p, uid]);
ok((await as("authenticated", PA, () => err(() => insObj(pathA, PA)))) === null, "patient may upload into own folder");
ok((await as("authenticated", PA, () => err(() => insObj(pathB, PA)))) !== null, "patient CANNOT upload into another patient's folder");
await insObj(pathB, PB);
const docIns = (uid, role, pid, p) => db.query(
  "insert into patient_documents (patient_id,category,storage_path,file_name,mime_type,size_bytes,uploaded_by,uploader_role) values ($1,'xray',$2,'x.pdf','application/pdf',1000,$3,$4)", [pid, p, uid, role]);
ok((await as("authenticated", PA, () => err(() => docIns(PA, "patient", mineA.id, pathA)))) === null, "patient inserts own document row");
ok((await as("authenticated", PA, () => err(() => docIns(PA, "patient", mineB.id, pathB)))) !== null, "patient cannot attach a document to someone else");
ok((await as("authenticated", PA, () => err(() => docIns(PA, "doctor", mineA.id, pathA + "x")))) !== null, "patient cannot impersonate doctor as uploader");
ok((await as("authenticated", PA, () => err(() => db.query("insert into patient_documents (patient_id,category,storage_path,file_name,mime_type,size_bytes,uploaded_by,uploader_role) values ($1,'xray',$2,'x.pdf','application/pdf',999999999,$3,'patient')", [mineA.id, `${mineA.id}/ghost.pdf`, PA])))) !== null, "oversized / non-existent file rejected by DB trigger");
await as("authenticated", PB, () => docIns(PB, "patient", mineB.id, pathB));
ok((await as("authenticated", PA, () => q("select * from patient_documents"))).length === 1, "patient A sees only own documents");
ok((await as("authenticated", PA, () => q("select * from storage.objects"))).length === 1, "patient A sees only own storage objects");
ok((await as("authenticated", DOC, () => q("select * from patient_documents"))).length === 2, "doctor sees all documents");
ok((await as("authenticated", DOC, () => q("select * from storage.objects"))).length === 2, "doctor can read all storage objects");
ok((await as("authenticated", PA, () => q("delete from patient_documents where patient_id=$1 returning id", [mineB.id]))).length === 0, "patient cannot delete another patient's document");
ok((await q("select count(*)::int n from audit_logs where action='document.insert'"))[0].n === 2, "document uploads are audit-logged");

// ---- doctor ---------------------------------------------------------------------------------
console.log("\nDoctor");
const sr = await as("authenticated", DOC, () => q("select * from search_patients('zar')"));
ok(sr.length === 1 && sr[0].full_name === "Zara Zaman", "name search is partial + case-insensitive");
ok((await as("authenticated", DOC, () => q("select * from search_patients($1)", [res[0].patient_code]))).length === 1, "search by patient ID");
ok((await as("authenticated", DOC, () => q("select * from search_patients('+8801711000001')"))).length === 1, "search by mobile (with +88 prefix)");
ok((await as("authenticated", DOC, () => q("select * from search_patients('nobody-here')"))).length === 0, "empty result for unknown query");
const stats = (await as("authenticated", DOC, () => q("select doctor_dashboard($1) s", [day1])))[0].s;
ok(stats.total_patients >= 8 && stats.pending >= 3, "dashboard stats computed: " + JSON.stringify({ total: stats.total_patients, pending: stats.pending }));
const target = (await q("select id from appointments where appointment_date=$1 and chamber_id=$2 and queue_number=1", [day1, c1]))[0].id;
await as("authenticated", DOC, () => q("update appointments set status='in_progress' where id=$1", [target]));
let a = (await q("select started_at, status_changed_at from appointments where id=$1", [target]))[0];
ok(a.started_at !== null, "starting a consultation stamps started_at");
await as("authenticated", DOC, () => q("update appointments set status='completed' where id=$1", [target]));
a = (await q("select completed_at from appointments where id=$1", [target]))[0];
ok(a.completed_at !== null, "completing stamps completed_at");
ok((await q("select count(*)::int n from audit_logs where action='appointment.status'"))[0].n >= 2, "status changes audit-logged");
const dc = (await as("authenticated", DOC, () => q("select doctor_create_patient('Walk In','1980-01-01',null,'male','01911111111') r")))[0].r;
const dup = (await as("authenticated", DOC, () => q("select doctor_create_patient('walk in',null,40,'male','01911111111') r")))[0].r;
ok(dc.duplicate === false && dup.duplicate === true && dup.id === dc.id, "doctor create warns about exact duplicate instead of creating one");
const wb = (await as("authenticated", DOC, () => q("select doctor_book_appointment($1,$2,$3,null,'walk-in') r", [dc.id, c1, day1])))[0].r;
ok(wb.status === "confirmed" && wb.queue_number >= 6, "doctor books walk-in for existing patient (joins end of queue #" + wb.queue_number + ")");
ok((await as("authenticated", PA, () => err(() => q("select doctor_book_appointment($1,$2,$3,null,null)", [dc.id, c1, day1])))).includes("FORBIDDEN"), "patient cannot call doctor booking");
ok((await as("authenticated", DOC, () => q("select count(*)::int n from audit_logs")))[0].n > 0, "doctor can read audit log");
ok((await as("authenticated", PA, () => q("select * from audit_logs"))).length === 0, "patient cannot read audit log");

// ---- patient ID concurrency (serialised by row lock) -----------------------------------------
console.log("\nPatient ID uniqueness under parallel calls");
const par = await Promise.all(Array.from({ length: 40 }, (_, i) => as("service_role", null, () => q("select _next_patient_code() c"))));
ok(new Set(par.map((r) => r[0].c)).size === 40, "40 parallel ID requests → 40 distinct IDs");

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
