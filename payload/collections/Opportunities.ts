import type { CollectionConfig } from "payload";
import { PUBLIC_OPPORTUNITY_READ } from "../access/public-read";
import { isAdmin, isAnonymousLocalRead, isStaff, staffRoleOf } from "../access/roles";
import { validateSlug } from "../fields/slug";
import { structuredSectionsField } from "../fields/structured-sections";
import { denyPublicFallback } from "../hooks/deny-public-fallback";

/**
 * Join opportunity (M8-03, DECISIONS §2.27; Owner answers 13, 20).
 *
 * One record per open position for both languages, field-level localized
 * with fallback off like Events and Learning Hub resources (DEC-004 hybrid):
 * `title`, `slug`, `summary`, `sections` and `location` are localized,
 * `sortOrder` is shared. One publish status for ID and EN (drafts, DEC-015);
 * EN also needs "Versi EN siap tayang". The card on `/{locale}/join` links
 * to the form `/{locale}/join/{slug}/apply` (slug unique per locale); there
 * is no detail page and no deadline: unpublish to close a position. Editor
 * and Admin edit and publish (DEC-016); only Admin deletes.
 */
export const Opportunities: CollectionConfig = {
  slug: "opportunities",
  labels: { singular: "Peluang", plural: "Peluang" },
  admin: {
    useAsTitle: "title",
    defaultColumns: ["title", "sortOrder", "_status", "enReady", "updatedAt"],
    description:
      "Posisi yang dibuka di /{locale}/join. Satu record untuk ID dan EN; versi EN hanya tayang bila \"Versi EN siap tayang\" dicentang dan judul, slug, serta ringkasan EN terisi. Batalkan penerbitan untuk menutup posisi. Periksa Locale di pojok kanan atas sebelum mengetik.",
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
      if (isAnonymousLocalRead(req)) return PUBLIC_OPPORTUNITY_READ;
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
          "URL form lamaran: /id/join/<slug>/apply atau /en/join/<slug>/apply. Jangan diubah setelah terbit: belum ada pengalihan dari slug lama.",
      },
    },
    {
      name: "summary",
      type: "textarea",
      label: "Ringkasan",
      required: true,
      localized: true,
      maxLength: 300,
      admin: { description: "Tampil di kartu posisi dan di atas form lamaran." },
    },
    {
      ...structuredSectionsField(),
      admin: { description: "Deskripsi, tugas, syarat; tampil di halaman form lamaran, sesuai urutan tampil." },
    },
    {
      name: "location",
      type: "text",
      label: "Lokasi",
      localized: true,
      maxLength: 120,
      admin: { description: "Opsional, mis. \"Jakarta\" atau \"Jarak jauh\"." },
    },
    {
      name: "sortOrder",
      type: "number",
      label: "Urutan",
      admin: {
        position: "sidebar",
        description: "Opsional. Angka kecil tampil lebih dulu; tanpa angka, posisi terbaru lebih dulu.",
      },
    },
    {
      name: "enReady",
      type: "checkbox",
      label: "Versi EN siap tayang",
      defaultValue: false,
      admin: {
        position: "sidebar",
        description: "Centang bila judul, slug, dan ringkasan English sudah lengkap. Tanpa centang, posisi ini tidak tampil di /en/join.",
      },
    },
  ],
};
