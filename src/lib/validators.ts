import { z } from "zod";

/** Mirrors public.normalize_mobile() in SQL: Bangladeshi numbers -> 01XXXXXXXXX, others keep "+". */
export function normalizeMobile(raw: string): string {
  const v = (raw ?? "").replace(/[^0-9+]/g, "");
  return v.replace(/^(\+|00)?88(01[0-9]{9})$/, "$2");
}

export const mobileSchema = z
  .string({ required_error: "Mobile number is required" })
  .trim()
  .min(1, "Mobile number is required")
  .transform(normalizeMobile)
  .refine((v) => /^(01[3-9][0-9]{8}|\+?[0-9]{8,15})$/.test(v), "Enter a valid mobile number");

const optionalText = (max: number) =>
  z.string().trim().max(max).optional().transform((v) => (v ? v : undefined));

export const nameSchema = z.string().trim().min(2, "Please enter the full name").max(120, "Name is too long")
  .regex(/^[^<>{}$\\\u0000-\u001f]+$/, "Name contains invalid characters");

const ageDob = z.object({
  dob: z.string().optional().transform((v) => (v ? v : undefined)),
  age: z.union([z.string(), z.number()]).optional().transform((v) => (v === "" || v == null ? undefined : Number(v))),
});

function refineAge<T extends { dob?: string; age?: number }>(v: T, ctx: z.RefinementCtx) {
  if (v.dob) {
    const d = new Date(v.dob);
    if (Number.isNaN(d.getTime()) || d > new Date() || d.getUTCFullYear() < 1900)
      ctx.addIssue({ code: "custom", path: ["dob"], message: "Enter a valid date of birth" });
  } else if (v.age == null || !Number.isInteger(v.age) || v.age < 0 || v.age > 120) {
    ctx.addIssue({ code: "custom", path: ["age"], message: "Enter an age (0–120) or a date of birth" });
  }
}

export const bookingSchema = z.object({
  chamberId: z.string().uuid("Select a chamber"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Select a date"),
  slot: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional().or(z.literal("")).transform((v) => v || undefined),
  fullName: nameSchema,
  mobile: mobileSchema,
  patientCode: z.string().trim().toUpperCase().regex(/^DNT-\d{4}-\d{6,}$/, "ID looks like DNT-2026-000123").optional().or(z.literal("")).transform((v) => v || undefined),
  reason: optionalText(500),
  idempotencyKey: z.string().min(8).max(100),
  website: z.string().max(0).optional(), // honeypot
}).and(ageDob).superRefine((v, ctx) => refineAge(v, ctx));
export type BookingInput = z.input<typeof bookingSchema>;

export const patientFormSchema = z.object({
  fullName: nameSchema,
  mobile: mobileSchema,
  gender: z.enum(["male", "female", "other", ""]).optional().transform((v) => v || undefined),
  email: z.string().trim().email("Enter a valid email").max(254).optional().or(z.literal("")).transform((v) => v || undefined),
  address: optionalText(500),
  emergencyName: optionalText(120),
  emergencyPhone: z.string().trim().optional().transform((v) => (v ? normalizeMobile(v) : undefined))
    .refine((v) => !v || /^\+?[0-9]{8,15}$/.test(v), "Enter a valid phone number"),
}).and(ageDob).superRefine((v, ctx) => refineAge(v, ctx));
export type PatientFormInput = z.input<typeof patientFormSchema>;

export const registerSchema = z.object({
  fullName: nameSchema,
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(8, "At least 8 characters").max(72),
});
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(1, "Enter your password").max(72),
});

export const documentMetaSchema = z.object({
  patientId: z.string().uuid(),
  category: z.enum(["prescription", "xray", "medical_report", "lab_report", "treatment", "other"]),
  storagePath: z.string().max(300),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf"]),
  sizeBytes: z.number().int().positive().max(15 * 1024 * 1024),
  title: optionalText(150),
  description: optionalText(1000),
  clinicalNotes: optionalText(4000),
});

/** Step-4 fields of the booking wizard (client-side form validation; the server re-validates everything). */
export const bookingInfoSchema = z.object({
  fullName: nameSchema,
  mobile: mobileSchema,
  patientCode: z.string().trim().toUpperCase().regex(/^DNT-\d{4}-\d{6,}$/, "ID looks like DNT-2026-000123").optional().or(z.literal("")),
  reason: z.string().trim().max(500).optional(),
  website: z.string().max(0).optional(),
}).and(ageDob).superRefine((v, ctx) => refineAge(v, ctx));
export type BookingInfoInput = z.input<typeof bookingInfoSchema>;
