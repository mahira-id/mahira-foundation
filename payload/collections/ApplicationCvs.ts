import type { CollectionBeforeChangeHook, CollectionConfig } from "payload";
import { APPLICATION_CV_MAX_BYTES } from "../../lib/join/application-input";
import { hiddenUnlessAdmin, isAdmin, isAnonymousLocalWrite } from "../access/roles";
import { refuseFileOver, setFileStatus } from "../hooks/publication-files";

/** Refuses a CV over 2 MB (APPLICATION_CV_MAX_BYTES), the limit of the bucket `applications`. */
export const refuseOversizedCv: CollectionBeforeChangeHook = refuseFileOver(APPLICATION_CV_MAX_BYTES);

/**
 * CV of a Join application (M8-03, DECISIONS §2.27; Owner answers 14, 15):
 * one PDF of at most 2 MB per application, in the private Supabase bucket
 * `applications` of the APP project (payload/payload.config.ts,
 * payload/storage.ts APPLICATIONS_BUCKET).
 *
 * - Readable, editable and deletable by Admin only, not by Editor; hidden
 *   from the /admin nav for an Editor. Admin opens the file through
 *   `/api/application-cvs/file/<name>` (signed 302 from the adapter, Admin
 *   read access), never through a public URL.
 * - Created only by the server-side Local API without a user (the form
 *   endpoint); anonymous REST and staff cannot create a CV.
 * - `status` is system-set, as for publication and toolkit files.
 */
export const ApplicationCvs: CollectionConfig = {
  slug: "application-cvs",
  labels: { singular: "CV pelamar", plural: "CV pelamar" },
  admin: {
    useAsTitle: "filename",
    defaultColumns: ["filename", "filesize", "createdAt"],
    description: "CV dari form lamaran Bergabung. Hanya Admin. Buka lewat tautan file; tautan berlaku 60 detik.",
    hidden: hiddenUnlessAdmin,
  },
  access: {
    read: isAdmin,
    create: isAnonymousLocalWrite,
    update: isAdmin,
    delete: isAdmin,
  },
  upload: {
    // PDF only (approved form fields), with Payload's content check as for publication files.
    mimeTypes: ["application/pdf"],
  },
  hooks: {
    beforeChange: [setFileStatus, refuseOversizedCv],
  },
  fields: [
    {
      // System-set (setFileStatus); clients cannot write it.
      name: "status",
      type: "select",
      required: true,
      defaultValue: "ready",
      options: [
        { label: "Pending", value: "pending" },
        { label: "Ready", value: "ready" },
        { label: "Failed", value: "failed" },
        { label: "Quarantined", value: "quarantined" },
        { label: "Archived", value: "archived" },
      ],
      access: {
        create: () => false,
        update: () => false,
      },
      admin: {
        readOnly: true,
        position: "sidebar",
        description: "Diisi sistem.",
      },
    },
  ],
};
