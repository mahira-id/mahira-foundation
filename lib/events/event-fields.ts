/**
 * Events (M8-02, DECISIONS §2.27): pure validators of the `events`
 * collection (payload/collections/Events.ts). The Payload config loads this
 * module, so it imports nothing (relative imports only, like
 * lib/learning-hub/youtube.ts); the public view model is
 * lib/events/event-view.ts. No Payload, database or request access here.
 */

/** Longest registration URL an editor may enter. */
export const REGISTRATION_URL_MAX_LENGTH = 500;

/**
 * True for an absolute `https:` URL of at most 500 characters with a host,
 * without surrounding spaces or embedded credentials. Registration is
 * external only (Owner answer 10), so the public page links to this URL;
 * anything else (http, javascript:, relative paths) is refused.
 */
export function isRegistrationUrl(value: unknown): value is string {
  if (typeof value !== "string" || value === "" || value !== value.trim()) return false;
  if (value.length > REGISTRATION_URL_MAX_LENGTH) return false;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return url.protocol === "https:" && url.hostname !== "" && url.username === "" && url.password === "";
}

/** Payload validator of `registrationUrl`: optional; when filled, an https URL (isRegistrationUrl). */
export function validateRegistrationUrl(value: unknown): true | string {
  if (value === null || value === undefined || value === "") return true;
  if (typeof value === "string" && value.length > REGISTRATION_URL_MAX_LENGTH) {
    return `URL pendaftaran paling panjang ${REGISTRATION_URL_MAX_LENGTH} karakter.`;
  }
  return isRegistrationUrl(value) || "Gunakan URL lengkap yang diawali https:// (mis. https://forms.example.org/acara).";
}

/** Milliseconds of a Date or a date string, or null when missing or invalid. */
export function eventTime(value: unknown): number | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.getTime();
  if (typeof value !== "string" || value === "") return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : time;
}

/**
 * Payload validator of `endsAt`: optional; when filled, a valid date not
 * before `startsAt`. A missing or invalid `startsAt` is left to that
 * field's own required check.
 */
export function validateEventEnd(endsAt: unknown, startsAt: unknown): true | string {
  if (endsAt === null || endsAt === undefined || endsAt === "") return true;
  const end = eventTime(endsAt);
  if (end === null) return "Tanggal selesai tidak valid.";
  const start = eventTime(startsAt);
  if (start === null) return true;
  return end >= start || "Waktu selesai tidak boleh sebelum waktu mulai.";
}
