/**
 * Join applications (M8-03, DECISIONS §2.27; Owner answers 13–18 and the
 * approved form fields): limits and value lists shared by the
 * `applications` / `application-cvs` collections
 * (payload/collections/Applications.ts, ApplicationCvs.ts) and the
 * server-side form parser of the endpoint `POST /api/join/applications`.
 * The Payload config loads this module, so it imports nothing (like
 * lib/events/event-fields.ts). No Payload, database or request access here.
 *
 * Never collected (approved form fields): NIK/KTP, birth date, photo,
 * religion, marital status, full address.
 */

/** Largest CV file: 2 MB (2 × 1024 × 1024 bytes), the bucket limit of `applications`. */
export const APPLICATION_CV_MAX_BYTES = 2_097_152;

/** Longest value per text field (characters). */
export const APPLICATION_LIMITS = {
  fullName: 120,
  email: 254,
  city: 80,
  institution: 150,
  fieldOfStudy: 150,
  motivation: 1500,
  availabilityDuration: 60,
  portfolioUrl: 300,
  experience: 1500,
  referralSource: 150,
} as const;

/** WhatsApp/phone number: optional `+`, then 8–20 digits, spaces, brackets or hyphens. */
export const PHONE_PATTERN = /^\+?[0-9 ()-]{8,20}$/;

/** "Status saat ini" of the applicant (approved form fields). */
export const CURRENT_STATUSES = [
  { value: "student", label: "Pelajar/mahasiswa" },
  { value: "fresh_graduate", label: "Lulusan baru" },
  { value: "professional", label: "Profesional" },
  { value: "other", label: "Lainnya" },
] as const;

/** Review status, staff-only (Owner answer 17); a new application is `baru`. */
export const APPLICATION_STATUSES = [
  { value: "baru", label: "Baru" },
  { value: "ditinjau", label: "Ditinjau" },
  { value: "diterima", label: "Diterima" },
  { value: "ditolak", label: "Ditolak" },
] as const;

export type CurrentStatus = (typeof CURRENT_STATUSES)[number]["value"];
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number]["value"];

/** True for a phone number that matches PHONE_PATTERN. */
export function isPhone(value: unknown): value is string {
  return typeof value === "string" && PHONE_PATTERN.test(value);
}

/**
 * True for an absolute `https:` URL of at most 300 characters with a host,
 * without surrounding spaces or embedded credentials (LinkedIn/portfolio).
 */
export function isPortfolioUrl(value: unknown): value is string {
  if (typeof value !== "string" || value === "" || value !== value.trim()) return false;
  if (value.length > APPLICATION_LIMITS.portfolioUrl) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return url.protocol === "https:" && url.hostname !== "" && url.username === "" && url.password === "";
}
