import type { CollectionConfig, DateFieldValidation, TextFieldSingleValidation } from "payload";
import { PUBLIC_EVENT_READ } from "../access/public-read";
import { isAdmin, isAnonymousLocalRead, isStaff, staffRoleOf } from "../access/roles";
import { validateSlug } from "../fields/slug";
import { structuredSectionsField } from "../fields/structured-sections";
import { denyPublicFallback } from "../hooks/deny-public-fallback";
import { REGISTRATION_URL_MAX_LENGTH, validateEventEnd, validateRegistrationUrl } from "../../lib/events/event-fields";

/**
 * Event (M8-02, DECISIONS §2.27; Owner answers 9–12, 19–20).
 *
 * One record per event for both languages, field-level localized with
 * fallback off like Learning Hub resources (DEC-004 hybrid): `title`,
 * `slug`, `summary`, `sections` and `location` are localized, the dates,
 * registration URL and image are shared. One publish status for ID and EN
 * (drafts, DEC-015); EN also needs "Versi EN siap tayang". Detail page
 * `/{locale}/events/{slug}` (slug unique per locale). Registration is an
 * external link only (answer 10). Upcoming or past is computed from the
 * dates at request time (answer 11). The timezone is stored per event next
 * to `startsAt` (Payload's `startsAt_tz`, answer 12); `endsAt` is shown in
 * that zone. Editor and Admin edit and publish (DEC-016); only Admin
 * deletes.
 */
export const EVENT_TIMEZONES = [
  { label: "WIB (Asia/Jakarta)", value: "Asia/Jakarta" },
  { label: "WITA (Asia/Makassar)", value: "Asia/Makassar" },
  { label: "WIT (Asia/Jayapura)", value: "Asia/Jayapura" },
];

const validateEndsAt: DateFieldValidation = (value, { data, siblingData }) =>
  validateEventEnd(value, (siblingData as Record<string, unknown> | undefined)?.startsAt ?? (data as Record<string, unknown> | undefined)?.startsAt);

const validateUrl: TextFieldSingleValidation = (value) => validateRegistrationUrl(value);

export const Events: CollectionConfig = {
  slug: "events",
  labels: { singular: "Acara", plural: "Acara" },
  admin: {
    useAsTitle: "title",
    defaultColumns: ["title", "startsAt", "_status", "enReady", "updatedAt"],
    description:
      "Acara /{locale}/events. Satu record untuk ID dan EN; versi EN hanya tayang bila \"Versi EN siap tayang\" dicentang dan judul, slug, serta ringkasan EN terisi. Pendaftaran lewat tautan luar. Periksa Locale di pojok kanan atas sebelum mengetik.",
  },
  versions: {
    drafts: true,
    maxPerDoc: 25,
  },
  access: {
    // Staff see everything, drafts included. Public pages read through the
    // server-side Local API: published records only; anonymous REST is
    // denied (Owner 2026-11-10, P1 A). GraphQL is disabled in the config.
    read: ({ req }) => {
      if (staffRoleOf(req) !== null) return true;
      if (isAnonymousLocalRead(req)) return PUBLIC_EVENT_READ;
      return false;
    },
    create: isStaff,
    update: isStaff,
    readVersions: isStaff,
    delete: isAdmin,
  },
  hooks: {
    beforeOperation: [denyPublicFallback],
  },
  fields: [
    {
      name: "title",
      type: "text",
      label: "Judul",
      required: true,
      localized: true,
      maxLength: 200,
    },
    {
      // Unique per locale: Payload indexes (slug, _locale) of the locales table.
      name: "slug",
      type: "text",
      required: true,
      localized: true,
      unique: true,
      index: true,
      validate: validateSlug,
      admin: {
        description:
          "URL halaman: /id/events/<slug> atau /en/events/<slug>. Jangan diubah setelah terbit: belum ada pengalihan dari slug lama.",
      },
    },
    {
      name: "summary",
      type: "textarea",
      label: "Ringkasan",
      required: true,
      localized: true,
      maxLength: 300,
      admin: { description: "Tampil di kartu acara dan sebagai meta description halaman acara." },
    },
    {
      ...structuredSectionsField(),
      admin: { description: "Isi halaman acara, sesuai urutan tampil." },
    },
    {
      name: "startsAt",
      type: "date",
      label: "Waktu mulai",
      required: true,
      timezone: {
        supportedTimezones: EVENT_TIMEZONES,
        defaultTimezone: "Asia/Jakarta",
        required: true,
      },
      admin: {
        date: { pickerAppearance: "dayAndTime" },
        description: "Tanggal dan jam mulai, dengan zona waktu acara (WIB, WITA, atau WIT).",
      },
    },
    {
      name: "endsAt",
      type: "date",
      label: "Waktu selesai",
      validate: validateEndsAt,
      admin: {
        date: { pickerAppearance: "dayAndTime" },
        description: "Opsional. Tidak boleh sebelum waktu mulai; tampil dalam zona waktu acara.",
      },
    },
    {
      name: "location",
      type: "text",
      label: "Lokasi",
      localized: true,
      maxLength: 200,
      admin: { description: "Opsional, mis. nama tempat dan kota, atau \"Daring (Zoom)\"." },
    },
    {
      name: "registrationUrl",
      type: "text",
      label: "URL pendaftaran",
      maxLength: REGISTRATION_URL_MAX_LENGTH,
      validate: validateUrl,
      admin: {
        description: "Opsional. Tautan pendaftaran di luar situs, diawali https://. Tombol Daftar tampil hanya untuk acara mendatang.",
      },
    },
    {
      name: "image",
      type: "upload",
      label: "Gambar acara",
      relationTo: "media",
      admin: {
        description: "Opsional. Ukuran bawaan 1080 × 1350 piksel (lebar × tinggi, potret 4:5, ukuran feed Instagram).",
      },
    },
    {
      name: "enReady",
      type: "checkbox",
      label: "Versi EN siap tayang",
      defaultValue: false,
      admin: {
        position: "sidebar",
        description: "Centang bila judul, slug, dan ringkasan English sudah lengkap. Tanpa centang, acara ini tidak tampil di /en/events.",
      },
    },
  ],
};
