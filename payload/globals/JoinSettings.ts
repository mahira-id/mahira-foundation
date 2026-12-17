import type { GlobalConfig } from "payload";
import { isAdmin, isStaffOrAnonymousLocalRead } from "../access/roles";

/**
 * Open/close switch of the Join application form (M8-03, DECISIONS §2.27;
 * Owner answer 18). Off by default: the apply pages show "Pendaftaran
 * belum dibuka." and the form endpoint refuses applications. In Production
 * it stays off until the privacy policy covers application data (DEC-020,
 * task M8-04; the final policy covers it since DECISIONS §2.29, and the
 * Owner opens the switch after it is live). Public pages and the endpoint read it through the
 * server-side Local API (anonymous); a failed read counts as closed. Only
 * Admin changes it; no drafts, the change applies at once.
 */
export const JoinSettings: GlobalConfig = {
  slug: "join-settings",
  label: "Pengaturan Bergabung",
  access: {
    read: isStaffOrAnonymousLocalRead,
    update: isAdmin,
  },
  fields: [
    {
      name: "applicationsOpen",
      type: "checkbox",
      label: "Form lamaran dibuka",
      defaultValue: false,
      admin: {
        description:
          "Buka form lamaran. Jangan dicentang di Production sebelum kebijakan privasi mencakup data lamaran (DEC-020, DECISIONS §2.27).",
      },
    },
  ],
};
