import type { AppointmentStatus, DocumentCategory } from "./types";

export const STATUS_META: Record<AppointmentStatus, { label: string; tone: string; dot: string }> = {
  pending:     { label: "Pending",     tone: "bg-warn-bg text-warn",           dot: "bg-warn" },
  confirmed:   { label: "Confirmed",   tone: "bg-teal-100 text-teal-700",      dot: "bg-teal" },
  waiting:     { label: "Waiting",     tone: "bg-navy-100 text-navy-700",      dot: "bg-navy-600" },
  in_progress: { label: "In progress", tone: "bg-navy text-white",             dot: "bg-white animate-pulse" },
  completed:   { label: "Completed",   tone: "bg-ok-bg text-ok",               dot: "bg-ok" },
  cancelled:   { label: "Cancelled",   tone: "bg-neutral-100 text-mute",       dot: "bg-neutral-400" },
  no_show:     { label: "No show",     tone: "bg-danger-bg text-danger",       dot: "bg-danger" },
};

export const ACTIVE_STATUSES: AppointmentStatus[] = ["pending", "confirmed", "waiting", "in_progress"];

export const CATEGORY_META: Record<DocumentCategory, { label: string; plural: string }> = {
  prescription:   { label: "Prescription",       plural: "Prescriptions" },
  xray:           { label: "Dental X-ray",       plural: "Dental X-rays" },
  medical_report: { label: "Medical Report",     plural: "Medical Reports" },
  lab_report:     { label: "Laboratory Report",  plural: "Laboratory Reports" },
  treatment:      { label: "Treatment Document", plural: "Treatment Documents" },
  other:          { label: "Other Document",     plural: "Other Documents" },
};
export const CATEGORY_ORDER: DocumentCategory[] = ["prescription", "xray", "medical_report", "lab_report", "treatment", "other"];

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;
export const ALLOWED_EXT = ["jpg", "jpeg", "png", "webp", "pdf"];
export const SITE_BUCKET = "site-assets";
export const DOC_BUCKET = "patient-documents";
