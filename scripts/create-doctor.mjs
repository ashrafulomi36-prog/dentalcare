#!/usr/bin/env node
/**
 * Secure doctor provisioning. Run ON YOUR OWN MACHINE (never in the browser, never in CI logs):
 *
 *   SUPABASE_URL=https://xxx.supabase.co SUPABASE_SERVICE_ROLE_KEY=... \
 *   node scripts/create-doctor.mjs doctor@example.com "Dr. Full Name"
 *
 * It creates (or finds) the auth user and sets profiles.role = 'doctor'.
 * Public sign-up can never produce a doctor: the signup trigger always writes role = 'patient',
 * and clients have no UPDATE privilege on profiles.role.
 */
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";

const [email, fullName = "Doctor"] = process.argv.slice(2);
const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!email || !url || !key) {
  console.error("Usage: SUPABASE_URL=… SUPABASE_SERVICE_ROLE_KEY=… node scripts/create-doctor.mjs <email> [\"Full Name\"]");
  process.exit(1);
}
const admin = createClient(url, key, { auth: { persistSession: false } });
const password = process.env.DOCTOR_PASSWORD ?? randomBytes(12).toString("base64url");

let userId;
const { data: created, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } });
if (error) {
  if (!/already|registered/i.test(error.message)) { console.error("Could not create user:", error.message); process.exit(1); }
  const { data: list } = await admin.auth.admin.listUsers({ perPage: 1000 });
  userId = list?.users.find((u) => u.email?.toLowerCase() === email.toLowerCase())?.id;
  if (!userId) { console.error("User exists but could not be located."); process.exit(1); }
  console.log("User already exists — promoting to doctor (password unchanged).");
} else {
  userId = created.user.id;
  console.log(`Created user. Temporary password: ${password}\n→ Sign in at /doctor/login and change it immediately.`);
}
const { error: e2 } = await admin.from("profiles").upsert({ id: userId, role: "doctor", full_name: fullName }, { onConflict: "id" });
if (e2) { console.error("Could not set role:", e2.message); process.exit(1); }
console.log(`✔ ${email} is now a doctor (id ${userId}).`);
