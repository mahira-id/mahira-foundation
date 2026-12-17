import { validations } from "payload";
import type { CollectionConfig, EmailFieldValidation, TextFieldSingleValidation } from "payload";
import {
  APPLICATION_LIMITS,
  APPLICATION_STATUSES,
  CURRENT_STATUSES,
  isPhone,
  isPortfolioUrl,
} from "../../lib/join/application-input";
import { hiddenUnlessAdmin, isAdmin, isAdminField, isAnonymousLocalWrite } from "../access/roles";
import { setApplicationSystemFields } from "../hooks/applications";

const validateEmail: EmailFieldValidation = (value, args) => {
  if (typeof value === "string" && value.length > APPLICATION_LIMITS.email) {
    return `Email paling panjang ${APPLICATION_LIMITS.email} karakter.`;
  }
  return validations.email(value, args);
};

const validatePhone: TextFieldSingleValidation = (value) => {
  if (value === null || value === undefined || value === "") return "Nomor WhatsApp/telepon wajib diisi.";
  return isPhone(value) || "Nomor WhatsApp/telepon hanya berisi angka, spasi, tanda kurung, atau tanda hubung (8–20 karakter), boleh diawali +.";
};

const validatePortfolioUrl: TextFieldSingleValidation = (value) => {
  if (value === null || value === undefined || value === "") return true;
  return isPortfolioUrl(value) || `Gunakan URL lengkap yang diawali https://, paling panjang ${APPLICATION_LIMITS.portfolioUrl} karakter.`;
};

/**
 * Join application (M8-03, DECISIONS §2.27; Owner answers 14–18 and the
 * approved form fields).
 *
 * - Readable, editable and deletable by Admin only (answer 15), not by
 *   Editor; hidden from the /admin nav for an Editor. Never publicly
 *   readable: anonymous Local API and REST reads are denied.
 * - Created only by the server-side Local API without a user (the form
 *   endpoint `POST /api/join/applications`, which validates every field
 *   first); anonymous REST and staff cannot create one.
 * - `status` (baru, ditinjau, diterima, ditolak; answer 17) and `consentAt`
 *   are system-set on create (payload/hooks/applications.ts); only Admin
 *   changes `status` afterwards. The applicant gets an on-screen
 *   confirmation only; the app sends no email (answer 16).
 * - No versions and no localization: one record per application, stored in
 *   the language it was sent in (`submittedLocale`).
 * - Never collected: NIK/KTP, birth date, photo, religion, marital status,
 *   full address. Retention (DECISIONS §2.29 item 4): deleted by hand 12
 *   months after the opportunity closes, or kept for the engagement of an
 *   accepted applicant (runbook ENVIRONMENTS §8).
 */
export const Applications: CollectionConfig = {
  slug: "applications",
  labels: { singular: "Lamaran", plural: "Lamaran" },
  admin: {
    useAsTitle: "fullName",
    defaultColumns: ["fullName", "opportunity", "status", "createdAt"],
    description: "Lamaran dari form Bergabung. Hanya Admin. Ubah Status setelah meninjau; pelamar tidak menerima email dari situs.",
    hidden: hiddenUnlessAdmin,
  },
  access: {
    read: isAdmin,
    create: isAnonymousLocalWrite,
    update: isAdmin,
    delete: isAdmin,
  },
  hooks: {
    beforeChange: [setApplicationSystemFields],
  },
  fields: [
    {
      name: "opportunity",
      type: "relationship",
      label: "Posisi",
      relationTo: "opportunities",
      required: true,
    },
    {
      name: "submittedLocale",
      type: "select",
      label: "Bahasa form",
      required: true,
      options: [
        { label: "Bahasa Indonesia", value: "id" },
        { label: "English", value: "en" },
      ],
    },
    { name: "fullName", type: "text", label: "Nama lengkap", required: true, maxLength: APPLICATION_LIMITS.fullName },
    { name: "email", type: "email", label: "Email", required: true, validate: validateEmail },
    { name: "phone", type: "text", label: "WhatsApp/telepon", required: true, validate: validatePhone },
    { name: "city", type: "text", label: "Kota domisili", required: true, maxLength: APPLICATION_LIMITS.city },
    {
      name: "currentStatus",
      type: "select",
      label: "Status saat ini",
      required: true,
      options: CURRENT_STATUSES.map(({ value, label }) => ({ value, label })),
    },
    { name: "institution", type: "text", label: "Institusi atau organisasi", required: true, maxLength: APPLICATION_LIMITS.institution },
    { name: "fieldOfStudy", type: "text", label: "Bidang studi atau keahlian", required: true, maxLength: APPLICATION_LIMITS.fieldOfStudy },
    { name: "motivation", type: "textarea", label: "Motivasi", required: true, maxLength: APPLICATION_LIMITS.motivation },
    {
      name: "cv",
      type: "upload",
      label: "CV",
      relationTo: "application-cvs",
      required: true,
      admin: { description: "Buka lewat tautan file; tautan berlaku 60 detik." },
    },
    {
      name: "availableFrom",
      type: "date",
      label: "Bisa mulai",
      required: true,
      admin: { date: { pickerAppearance: "dayOnly" } },
    },
    {
      name: "availabilityDuration",
      type: "text",
      label: "Durasi ketersediaan",
      required: true,
      maxLength: APPLICATION_LIMITS.availabilityDuration,
      admin: { description: "Mis. \"3 bulan\"." },
    },
    { name: "portfolioUrl", type: "text", label: "LinkedIn/portofolio", validate: validatePortfolioUrl },
    { name: "experience", type: "textarea", label: "Pengalaman relevan", maxLength: APPLICATION_LIMITS.experience },
    { name: "referralSource", type: "text", label: "Tahu Mahira dari", maxLength: APPLICATION_LIMITS.referralSource },
    {
      // System-set on create (setApplicationSystemFields); clients cannot write it.
      name: "consentAt",
      type: "date",
      label: "Persetujuan privasi",
      required: true,
      access: {
        create: () => false,
        update: () => false,
      },
      admin: {
        readOnly: true,
        position: "sidebar",
        date: { pickerAppearance: "dayAndTime" },
        description: "Diisi sistem: waktu pelamar mengirim form dengan centang persetujuan.",
      },
    },
    {
      // Staff-only review status (answer 17). `baru` on create (hook); Admin changes it.
      name: "status",
      type: "select",
      label: "Status",
      required: true,
      defaultValue: "baru",
      options: APPLICATION_STATUSES.map(({ value, label }) => ({ value, label })),
      access: {
        create: () => false,
        update: isAdminField,
      },
      admin: { position: "sidebar" },
    },
  ],
};
