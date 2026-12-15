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
 *
 * The form contract of the endpoint (M8-03 c-secure): field names, the
 * honeypot, parseApplication (every field checked on the server), checkCv
 * (the uploaded PDF) and cvObjectName (the object key in the bucket).
 * Unknown form fields (e.g. a client-sent `status` or `consentAt`) are
 * ignored: the stored value is built from the known fields only.
 */

/** Largest CV file: 2 MB (2 × 1024 × 1024 bytes), the bucket limit of `applications`. */
export const APPLICATION_CV_MAX_BYTES = 2_097_152;

/**
 * Largest request body the endpoint accepts: the CV plus 64 KB for the
 * other fields and the multipart framing. A larger body is refused with
 * `fields=cv`.
 */
export const MAX_BODY_BYTES = APPLICATION_CV_MAX_BYTES + 65_536;

/**
 * Largest request body the endpoint still reads, only to find the locale
 * and the position for the "CV too large" message: 4.5 MiB, above which
 * Vercel refuses a function request anyway. A larger body, or one without a
 * Content-Length, is not read at all.
 */
export const MAX_READ_BYTES = 4_718_592;

/** Hidden honeypot field: people never see or fill it; a value means a bot (DECISIONS §2.22 decision 11: no CAPTCHA). */
export const HONEYPOT_FIELD = "website";

/** Hidden fields of the form: the page locale and the position id. */
export const LOCALE_FIELD = "locale";
export const OPPORTUNITY_FIELD = "opportunity";

/**
 * Applicant fields in form order; each is also the form field name and,
 * on the apply page, the error-summary key (`fields=` and `#field-<key>`).
 * `consent` is the privacy checkbox (value `on`); `cv` the PDF.
 */
export const FIELD_KEYS = [
  "fullName",
  "email",
  "phone",
  "city",
  "currentStatus",
  "institution",
  "fieldOfStudy",
  "motivation",
  "cv",
  "availableFrom",
  "availabilityDuration",
  "portfolioUrl",
  "experience",
  "referralSource",
  "consent",
] as const;

export type FieldKey = (typeof FIELD_KEYS)[number];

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

/**
 * Email as Payload 3.93.0 checks it at the save boundary
 * (payload/dist/fields/validations.js `email`), so a value parseApplication
 * accepts is never refused by the collection. Upgrade review item (DEC-006).
 */
export const EMAIL_PATTERN =
  /^(?!.*\.\.)[\w!#$%&'*+/=?^`{|}~-](?:[\w!#$%&'*+/=?^`{|}~.-]*[\w!#$%&'*+/=?^`{|}~-])?@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$/i;

/** Fewest digits in a phone number (a value of brackets and hyphens only is no number). */
export const PHONE_MIN_DIGITS = 8;

/** `availableFrom` is a calendar date `YYYY-MM-DD`, not before yesterday (UTC), so every Indonesian time zone can pick today. */
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

/** Largest Postgres integer: a larger position id is no id. */
const MAX_ID = 2_147_483_647;

/** What the endpoint reads from a form: `FormData`, or a fake in unit tests. */
export type FormInput = { get(name: string): FormDataEntryValue | null };

/** The checked application, as the endpoint stores it (no CV: see checkCv). */
export type ApplicationValue = {
  opportunity: number;
  submittedLocale: "id" | "en";
  fullName: string;
  email: string;
  phone: string;
  city: string;
  currentStatus: CurrentStatus;
  institution: string;
  fieldOfStudy: string;
  motivation: string;
  /** `YYYY-MM-DD`. */
  availableFrom: string;
  availabilityDuration: string;
  portfolioUrl: string | null;
  experience: string | null;
  referralSource: string | null;
};

export type ParsedApplication = { ok: true; value: ApplicationValue } | { ok: false; fields: FieldKey[] };

/** Single-line fields: no control character at all. */
const SINGLE_LINE_FORBIDDEN = /[\u0000-\u001f\u007f]/;
/** Multi-line fields: line feeds and tabs only. */
const MULTI_LINE_FORBIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f]/;

/**
 * A text field as the applicant meant it: NFKC, line breaks as `\n` (a
 * browser sends CRLF), trimmed. Null when the value is not text (a file)
 * or holds a control character.
 */
function cleanText(value: FormDataEntryValue | null, multiline: boolean): string | null {
  if (value === null) return "";
  if (typeof value !== "string") return null;
  let text = value.normalize("NFKC");
  if (multiline) text = text.replace(/\r\n?/g, "\n");
  text = text.trim();
  return (multiline ? MULTI_LINE_FORBIDDEN : SINGLE_LINE_FORBIDDEN).test(text) ? null : text;
}

/** The page locale of the form (hidden field), or null. */
export function readFormLocale(form: FormInput): "id" | "en" | null {
  const value = form.get(LOCALE_FIELD);
  return value === "id" || value === "en" ? value : null;
}

/** The position id of the form (hidden field): a positive integer within the Postgres range, or null. */
export function readOpportunityId(form: FormInput): number | null {
  const value = form.get(OPPORTUNITY_FIELD);
  if (typeof value !== "string" || !/^[1-9][0-9]{0,9}$/.test(value)) return null;
  const id = Number(value);
  return id <= MAX_ID ? id : null;
}

/** True when the honeypot field holds anything (text after trimming, or a file). */
export function isHoneypotFilled(form: FormInput): boolean {
  const value = form.get(HONEYPOT_FIELD);
  if (value === null) return false;
  return typeof value === "string" ? value.trim() !== "" : true;
}

/** True for a valid calendar date `YYYY-MM-DD` that is not before yesterday (UTC) at `now`. */
export function isAvailableFrom(value: string, now: number): boolean {
  const match = DATE_PATTERN.exec(value);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const time = Date.UTC(year, month - 1, day);
  const date = new Date(time);
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return false;
  const today = Math.floor(now / DAY_MS) * DAY_MS;
  return time >= today - DAY_MS;
}

function isEmail(value: string): boolean {
  return value.length <= APPLICATION_LIMITS.email && EMAIL_PATTERN.test(value);
}

function isPhoneNumber(value: string): boolean {
  return isPhone(value) && (value.match(/[0-9]/g) ?? []).length >= PHONE_MIN_DIGITS;
}

function isCurrentStatus(value: string): value is CurrentStatus {
  return CURRENT_STATUSES.some((status) => status.value === value);
}

/** Fields in FIELD_KEYS order, each once. */
export function orderFields(fields: Iterable<FieldKey>): FieldKey[] {
  const set = new Set(fields);
  return FIELD_KEYS.filter((key) => set.has(key));
}

/**
 * Checks every applicant field of the form (the CV separately, checkCv):
 * required fields present, lengths within APPLICATION_LIMITS, email, phone
 * (PHONE_PATTERN and at least 8 digits), https URL, `availableFrom` a real
 * date not before yesterday, `currentStatus` one of CURRENT_STATUSES, the
 * consent box `on`. Text is NFKC-normalized and trimmed; optional fields
 * left empty become null. The locale and the position come from the
 * endpoint, which checked them first. Unknown fields are ignored. Returns
 * the failing keys in form order, never the input.
 */
export function parseApplication(
  form: FormInput,
  context: { opportunity: number; locale: "id" | "en"; now: number },
): ParsedApplication {
  const failed = new Set<FieldKey>();
  const required = (key: FieldKey, limit: number, multiline = false): string => {
    const value = cleanText(form.get(key), multiline);
    if (value === null || value === "" || value.length > limit) {
      failed.add(key);
      return "";
    }
    return value;
  };
  const optional = (key: FieldKey, limit: number, multiline = false): string | null => {
    const value = cleanText(form.get(key), multiline);
    if (value === null || value.length > limit) {
      failed.add(key);
      return null;
    }
    return value === "" ? null : value;
  };
  const check = (key: FieldKey, value: string | null, ok: (text: string) => boolean): void => {
    if (value !== null && value !== "" && !ok(value)) failed.add(key);
  };

  const fullName = required("fullName", APPLICATION_LIMITS.fullName);
  const email = required("email", APPLICATION_LIMITS.email);
  check("email", email, isEmail);
  // PHONE_PATTERN: an optional `+` and 8–20 more characters.
  const phone = required("phone", 21);
  check("phone", phone, isPhoneNumber);
  const city = required("city", APPLICATION_LIMITS.city);
  const currentStatus = required("currentStatus", 20);
  check("currentStatus", currentStatus, isCurrentStatus);
  const institution = required("institution", APPLICATION_LIMITS.institution);
  const fieldOfStudy = required("fieldOfStudy", APPLICATION_LIMITS.fieldOfStudy);
  const motivation = required("motivation", APPLICATION_LIMITS.motivation, true);
  const availableFrom = required("availableFrom", 10);
  check("availableFrom", availableFrom, (value) => isAvailableFrom(value, context.now));
  const availabilityDuration = required("availabilityDuration", APPLICATION_LIMITS.availabilityDuration);
  const portfolioUrl = optional("portfolioUrl", APPLICATION_LIMITS.portfolioUrl);
  check("portfolioUrl", portfolioUrl, isPortfolioUrl);
  const experience = optional("experience", APPLICATION_LIMITS.experience, true);
  const referralSource = optional("referralSource", APPLICATION_LIMITS.referralSource);
  if (form.get("consent") !== "on") failed.add("consent");

  if (failed.size > 0) return { ok: false, fields: orderFields(failed) };
  return {
    ok: true,
    value: {
      opportunity: context.opportunity,
      submittedLocale: context.locale,
      fullName,
      email,
      phone,
      city,
      currentStatus: currentStatus as CurrentStatus,
      institution,
      fieldOfStudy,
      motivation,
      availableFrom,
      availabilityDuration,
      portfolioUrl,
      experience,
      referralSource,
    },
  };
}

/** A checked CV: the bytes and the name the browser sent. */
export type CheckedCv = { ok: true; data: Uint8Array; name: string } | { ok: false };

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // "%PDF-"

/**
 * The CV of the form: a file (not text), declared `application/pdf`, 1 byte
 * to 2 MB, whose bytes start with `%PDF-` (a renamed non-PDF fails). Payload
 * checks the content again on save (`upload.mimeTypes`).
 */
export async function checkCv(entry: FormDataEntryValue | null): Promise<CheckedCv> {
  if (entry === null || typeof entry === "string") return { ok: false };
  if (entry.type !== "application/pdf" || entry.size <= 0 || entry.size > APPLICATION_CV_MAX_BYTES) return { ok: false };
  const data = new Uint8Array(await entry.arrayBuffer());
  if (data.length !== entry.size || data.length < PDF_MAGIC.length) return { ok: false };
  if (!PDF_MAGIC.every((byte, index) => data[index] === byte)) return { ok: false };
  return { ok: true, data, name: entry.name };
}

/** Longest part of the object key taken from the original file name. */
export const CV_NAME_MAX_LENGTH = 60;

/**
 * Object key of a CV in the bucket `applications`:
 * `<slug of the original base name, at most 60 characters, else "cv">-<random hex>.pdf`,
 * e.g. `Budi Santoso CV (final).PDF` → `budi-santoso-cv-final-<hex>.pdf`.
 * Lower-case ASCII letters, digits and hyphens only, so the key needs no
 * escaping; the random part keeps keys unique and unguessable.
 */
export function cvObjectName(originalName: string, randomHex: string): string {
  const base = (originalName.split(/[\\/]/).pop() ?? "")
    .replace(/\.[^.]*$/, "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, CV_NAME_MAX_LENGTH)
    .replace(/-+$/, "");
  return `${base || "cv"}-${randomHex}.pdf`;
}

/** The known field keys of a `fields=` query value (comma list), in form order; unknown keys are dropped. */
export function readInvalidFields(value: unknown): FieldKey[] {
  const first: unknown = Array.isArray(value) ? value[0] : value;
  if (typeof first !== "string" || first.length > 400) return [];
  const known = new Set<string>(FIELD_KEYS);
  return orderFields(first.split(",").filter((key): key is FieldKey => known.has(key)));
}
