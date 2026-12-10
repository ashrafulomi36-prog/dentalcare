"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth";
import { documentMetaSchema } from "@/lib/validators";
import { allow } from "@/lib/rate-limit";
import { DOC_BUCKET } from "@/lib/constants";
import type { ActionResult } from "@/lib/types";

/** Magic-byte sniffing so a renamed .exe (declared as image/png) can't be stored. */
function sniff(bytes: Uint8Array): string | null {
  const h = (i: number) => bytes[i];
  if (h(0) === 0xff && h(1) === 0xd8 && h(2) === 0xff) return "image/jpeg";
  if (h(0) === 0x89 && h(1) === 0x50 && h(2) === 0x4e && h(3) === 0x47) return "image/png";
  if (h(0) === 0x25 && h(1) === 0x50 && h(2) === 0x44 && h(3) === 0x46) return "application/pdf"; // %PDF
  if (h(0) === 0x52 && h(1) === 0x49 && h(2) === 0x46 && h(3) === 0x46 && h(8) === 0x57 && h(9) === 0x45 && h(10) === 0x42 && h(11) === 0x50) return "image/webp";
  return null;
}

/**
 * Step 2 of an upload. The browser has already put the file into the private bucket
 * (allowed only by storage RLS). Here we verify its real content type and create the DB row.
 */
export async function registerDocument(input: unknown): Promise<ActionResult<{ id: string }>> {
  const session = await getSessionUser();
  if (!session) return { ok: false, error: "Please sign in." };
  const p = documentMetaSchema.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const m = p.data;
  if (!(await allow(`upload:${session.user.id}`, 60, 600))) return { ok: false, error: "Too many uploads. Please wait a few minutes." };
  const supabase = await createClient();

  const cleanup = async () => { await supabase.storage.from(DOC_BUCKET).remove([m.storagePath]); };

  // verify the uploaded object's real type
  const { data: signed } = await supabase.storage.from(DOC_BUCKET).createSignedUrl(m.storagePath, 30);
  if (!signed?.signedUrl) return { ok: false, error: "The file could not be found. Please upload it again." };
  try {
    const res = await fetch(signed.signedUrl, { headers: { Range: "bytes=0-15" } });
    const real = sniff(new Uint8Array(await res.arrayBuffer()));
    if (!real || real !== m.mimeType) {
      await cleanup();
      return { ok: false, error: "That file's contents don't match its type. Only JPG, PNG, WEBP or PDF files are accepted." };
    }
  } catch {
    return { ok: false, error: "Could not verify the file. Please retry." };
  }

  const { data, error } = await supabase.from("patient_documents").insert({
    patient_id: m.patientId, category: m.category, title: m.title ?? null, description: m.description ?? null,
    clinical_notes: m.clinicalNotes ?? null, storage_path: m.storagePath, file_name: m.fileName, mime_type: m.mimeType,
    size_bytes: m.sizeBytes, uploaded_by: session.user.id, uploader_role: session.role,
  }).select("id").single();
  if (error || !data) {
    await cleanup();
    const msg = error?.message ?? "";
    return { ok: false, error: msg.includes("FILE_TOO_LARGE") ? "That file is larger than the allowed upload size." : "You can't add documents to this record." };
  }
  revalidatePath(`/doctor/patients/${m.patientId}`);
  revalidatePath("/portal");
  return { ok: true, data: { id: data.id } };
}

/** Short-lived signed URL (2 minutes). Access is decided by RLS on the document row AND on the storage object. */
export async function getDocumentUrl(id: string, download = false): Promise<ActionResult<{ url: string; mime: string; name: string }>> {
  if (!z.string().uuid().safeParse(id).success) return { ok: false, error: "Invalid document." };
  const session = await getSessionUser();
  if (!session) return { ok: false, error: "Please sign in." };
  const supabase = await createClient();
  const { data: doc } = await supabase.from("patient_documents").select("storage_path, mime_type, file_name").eq("id", id).maybeSingle();
  if (!doc) return { ok: false, error: "Document not found." };
  const { data, error } = await supabase.storage.from(DOC_BUCKET).createSignedUrl(doc.storage_path, 120, download ? { download: doc.file_name } : undefined);
  if (error || !data) return { ok: false, error: "Could not open the document." };
  return { ok: true, data: { url: data.signedUrl, mime: doc.mime_type, name: doc.file_name } };
}

export async function deleteDocument(id: string): Promise<ActionResult> {
  const session = await getSessionUser();
  if (!session) return { ok: false, error: "Please sign in." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("patient_documents").delete().eq("id", id).select("storage_path, patient_id");
  if (error || !data?.length) return { ok: false, error: "You can't delete this document." };
  await supabase.storage.from(DOC_BUCKET).remove([data[0].storage_path]);
  revalidatePath(`/doctor/patients/${data[0].patient_id}`);
  revalidatePath("/portal");
  return { ok: true };
}

export async function updateDocument(id: string, input: { category: string; title?: string; description?: string; clinicalNotes?: string }): Promise<ActionResult> {
  const session = await getSessionUser();
  if (session?.role !== "doctor") return { ok: false, error: "Not authorised." };
  const p = z.object({ category: z.enum(["prescription", "xray", "medical_report", "lab_report", "treatment", "other"]),
    title: z.string().max(150).optional(), description: z.string().max(1000).optional(), clinicalNotes: z.string().max(4000).optional() }).safeParse(input);
  if (!p.success) return { ok: false, error: "Invalid input." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("patient_documents").update({
    category: p.data.category, title: p.data.title || null, description: p.data.description || null, clinical_notes: p.data.clinicalNotes || null,
  }).eq("id", id).select("patient_id");
  if (error || !data?.length) return { ok: false, error: "Could not save." };
  revalidatePath(`/doctor/patients/${data[0].patient_id}`);
  return { ok: true };
}
