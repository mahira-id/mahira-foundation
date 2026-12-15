import type { CollectionConfig } from "payload";
import { publicPublicationRead } from "../access/public-read";
import { isAnonymousLocalRead, isStaff, isStaffField, staffRoleOf } from "../access/roles";
import { validateSlug } from "../fields/slug";
import { enforceSharedFields } from "../hooks/enforce-shared-fields";
import { readLiveOnSite } from "../hooks/live-on-site";
import { refuseFileOfAnotherPublication } from "../hooks/one-publication-per-file";
import { setPublicationLifecycleFields } from "../hooks/publication-lifecycle";
import { deletePublicationSlugs, recordPublicSlug } from "../hooks/publication-slugs";
import { markStatusNotSent, refuseImplicitStatusOverPendingDraft } from "../hooks/refuse-implicit-status-over-pending-draft";
import { previewUrl } from "../../lib/publications/preview";

/**
 * Publication (DEC-004 linked-record model): one record per language, linked
 * by `translationGroup`. No field is localized; `locale` says which language
 * the record is written in (DATA-MODEL §4.1).
 *
 * Uniqueness is per language, enforced by compound indexes: one slug per
 * locale, and at most one record per locale in a translation group.
 */
export const Publications: CollectionConfig = {
  slug: "publications",
  admin: {
    useAsTitle: "title",
    // DECISIONS §2.6 P4 B: status columns of the minimum workflow (DEC-015).
    defaultColumns: ["title", "locale", "_status", "liveOnSite", "everPublished", "publishedAt", "updatedAt"],
    // DECISIONS §2.11 P11 A: Preview button -> /api/preview?id=<id>, which
    // checks the staff session before Draft Mode (app/api/preview/route.ts).
    // Config only: no field, no schema change.
    preview: (doc) => previewUrl(doc),
  },
  versions: {
    drafts: true,
    maxPerDoc: 25,
  },
  access: {
    // Staff see everything, drafts included. Public pages read through the
    // server-side Local API and see published records of a public access
    // level only (DEC-002; `registered` too while accounts are on, M5-03,
    // DECISIONS §2.18 decision 11; never `subscriber`); anonymous REST and
    // GraphQL are denied (Owner 2026-11-10, P1 A).
    read: ({ req }) => {
      if (staffRoleOf(req) !== null) return true;
      if (isAnonymousLocalRead(req)) return publicPublicationRead();
      return false;
    },
    create: isStaff,
    update: isStaff,
    readVersions: isStaff,
    // DEC-016: only Admin deletes a language version that was ever published.
    delete: ({ req }) => {
      const role = staffRoleOf(req);
      if (role === "admin") return true;
      if (role === "editor") return { everPublished: { equals: false } };
      return false;
    },
  },
  hooks: {
    // P5 (DECISIONS §2.6): record whether an update sends `_status` before
    // Payload fills missing fields from the stored document.
    beforeOperation: [markStatusNotSent],
    // First the P5 refusal, so a refused save never takes the Translation
    // Group lock; then lifecycle fields (P3 B, DEC-016); then DEC-004:
    // shared fields stay equal across the Translation Group; then M3-08:
    // a file belongs to one publication record (DECISIONS §2.14 item 1).
    beforeChange: [
      refuseImplicitStatusOverPendingDraft,
      setPublicationLifecycleFields,
      enforceSharedFields,
      refuseFileOfAnotherPublication,
    ],
    // M3-07 (DECISIONS §2.11 P9 A): slug history for the 308 of old URLs
    // (collection publication-slugs), in the save's or delete's transaction.
    afterChange: [recordPublicSlug],
    beforeDelete: [deletePublicationSlugs],
  },
  indexes: [
    { fields: ["locale", "slug"], unique: true },
    { fields: ["translationGroup", "locale"], unique: true },
  ],
  fields: [
    {
      name: "title",
      type: "text",
      required: true,
    },
    {
      // Unique per locale through the compound index, not globally.
      name: "slug",
      type: "text",
      required: true,
      validate: validateSlug,
    },
    {
      name: "locale",
      type: "select",
      required: true,
      options: [
        { label: "Bahasa Indonesia", value: "id" },
        { label: "English", value: "en" },
      ],
    },
    {
      name: "translationGroup",
      type: "relationship",
      relationTo: "translation-groups",
      required: true,
    },
    {
      name: "summary",
      type: "textarea",
      required: true,
    },
    {
      name: "publicationType",
      type: "relationship",
      relationTo: "publication-types",
      required: true,
    },
    {
      name: "topics",
      type: "relationship",
      relationTo: "topics",
      hasMany: true,
      required: true,
      minRows: 1,
    },
    {
      name: "authors",
      type: "relationship",
      relationTo: "authors",
      hasMany: true,
      required: true,
      minRows: 1,
    },
    {
      // No default: every publication needs an explicit access decision.
      name: "accessLevel",
      type: "select",
      required: true,
      options: [
        { label: "Public", value: "public" },
        { label: "Registered", value: "registered" },
        { label: "Subscriber", value: "subscriber" },
      ],
    },
    {
      name: "publishedAt",
      type: "date",
      admin: {
        description: "Diisi otomatis saat terbit bila kosong; boleh diubah.",
      },
    },
    {
      // System flag, set by setPublicationLifecycleFields; clients cannot write it.
      name: "everPublished",
      type: "checkbox",
      defaultValue: false,
      access: {
        create: () => false,
        update: () => false,
      },
      admin: {
        readOnly: true,
        position: "sidebar",
        description: "Diisi sistem. Versi bahasa yang pernah terbit hanya boleh dihapus Admin (DEC-016).",
      },
    },
    {
      // Virtual, staff only, computed on read (DECISIONS §2.6 P4 B): no
      // column, no migration. Payload refuses list filters on virtual fields
      // and does not sort them.
      name: "liveOnSite",
      type: "select",
      label: "Tayang di situs",
      virtual: true,
      options: [
        { label: "Ya", value: "yes" },
        { label: "Tidak", value: "no" },
      ],
      access: {
        read: isStaffField,
        create: () => false,
        update: () => false,
      },
      hooks: {
        afterRead: [readLiveOnSite],
      },
      admin: {
        readOnly: true,
        position: "sidebar",
        disableListFilter: true,
        disableBulkEdit: true,
        description:
          "Diisi sistem. Ya = versi tayang terlihat pengunjung (public, atau registered saat akun publik aktif). Changed + Ya = ada revisi tertunda.",
      },
    },
    {
      // Per-record (not in DEC-004's shared-field list), optional, public file.
      name: "coverImage",
      type: "upload",
      relationTo: "media",
    },
    {
      // M3-08 (DECISIONS §2.14 item 1): the record's files in display order.
      // Per record (not a DEC-004 shared field), versioned with drafts, so a
      // file added in a draft is not live until the record is published. A
      // file belongs to one record only (refuseFileOfAnotherPublication).
      name: "files",
      type: "upload",
      relationTo: "publication-files",
      hasMany: true,
      admin: {
        description:
          "File PDF publikasi ini, sesuai urutan tampil. Satu file hanya untuk satu publikasi. File public dapat diunduh semua pengunjung; file registered tampil terkunci dan hanya dapat diunduh dengan akun publik terverifikasi. File subscriber belum tampil sampai M7. Menambah atau mengganti file pada publikasi yang sudah tayang membuat draf: file itu baru tampil dan dapat diunduh pengunjung setelah Anda klik Publish changes / Publikasikan perubahan (status kembali Published, bukan Changed).",
      },
    },
  ],
};
