import type { Locale } from "@/lib/i18n/locales";

/**
 * Draft privacy page `/{locale}/privacy` (M4-02, DECISIONS §2.22 decision 9,
 * Owner answers 1 to 3 to the PR-1 plan). Static text in Indonesian and
 * English; no CMS read. Labelled as a draft that legal review has not
 * approved. Nothing here is invented:
 *
 * - The privacy contact address and the legal reviewer are not decided
 *   (OPEN, §2.22): the page says so and does not name either.
 * - Retention periods are not decided (OPEN): the only period stated is the
 *   one decided in decision 10 (account deleted on request within 14 days).
 *   Logs and analytics say "belum ditetapkan" / "not yet decided".
 * - Regions: `mahira-cms` eu-west-1, `mahira.id` eu-central-1 (Supabase),
 *   Resend ap-northeast-1; data is therefore stored outside Indonesia.
 *
 * Replace the draft label, the contact and the retention lines (and remove
 * `noindex`, add the page to the sitemap) only after the Owner records the
 * legal approval.
 */
export type PrivacySection = {
  id: string;
  heading: string;
  paragraphs: string[];
  items?: { title: string; text: string }[];
};

export type PrivacyContent = {
  title: string;
  /** Description for the page metadata. */
  description: string;
  /** Visible label at the top: this text is a draft. */
  draftLabel: string;
  intro: string;
  sections: PrivacySection[];
};

/** Names every processor must carry on the page (asserted by tests/unit/privacy.test.ts). */
export const PROCESSOR_NAMES = ["Supabase", "Vercel", "Resend", "YouTube", "Google", "Cloudflare"] as const;

/** Regions the page states (asserted by tests/unit/privacy.test.ts). */
export const PROCESSOR_REGIONS = ["eu-west-1", "eu-central-1", "ap-northeast-1"] as const;

const ID: PrivacyContent = {
  title: "Kebijakan privasi (draf)",
  description: "Draf kebijakan privasi Mahira Indonesia Development: data yang dikumpulkan, tujuan, penghapusan akun, dan pihak yang memproses data.",
  draftLabel: "Draf — belum disetujui reviewer hukum",
  intro:
    "Halaman ini menjelaskan data apa yang dikumpulkan situs mahira.id, untuk apa data itu dipakai, dan siapa yang memprosesnya. Teks ini masih draf: reviewer hukum belum menyetujuinya dan dapat berubah sebelum rilis 1.0.0.",
  sections: [
    {
      id: "data",
      heading: "Data yang kami kumpulkan",
      paragraphs: ["Membaca publikasi dan Learning Hub tidak memerlukan akun. Data berikut hanya muncul pada keadaan yang disebut."],
      items: [
        {
          title: "Data akun",
          text: "Alamat email dan status verifikasi email, bila Anda membuat akun. Kami tidak meminta nama, nomor telepon, atau data lain untuk akun.",
        },
        {
          title: "Log server",
          text: "Server mencatat permintaan teknis, misalnya waktu, jalur halaman, dan kode jawaban, untuk menjaga keamanan dan memperbaiki gangguan. Catatan unduhan file hanya memuat nomor file, level akses, dan hasilnya; tidak memuat identitas pengguna atau alamat IP.",
        },
        {
          title: "Statistik kunjungan",
          text: "Situs memakai Vercel Web Analytics dan Vercel Speed Insights untuk statistik kunjungan dan kecepatan halaman. Kami mengatur keduanya agar tidak mengirim parameter di URL.",
        },
      ],
    },
    {
      id: "purposes",
      heading: "Untuk apa data dipakai",
      paragraphs: [
        "Email dan status verifikasi dipakai untuk membuat dan mengamankan akun, mengirim tautan verifikasi dan atur ulang password, dan mengizinkan unduhan dokumen yang memerlukan akun.",
        "Log server dipakai untuk keamanan dan pemecahan masalah. Statistik kunjungan dipakai untuk memahami penggunaan situs dan kecepatannya.",
      ],
    },
    {
      id: "deletion",
      heading: "Penghapusan akun",
      paragraphs: [
        "Akun dihapus secara manual atas permintaan Anda, paling lambat 14 hari setelah permintaan diterima. Alamat kontak untuk permintaan ini belum ditetapkan; alamat itu diisi sebelum rilis 1.0.0.",
      ],
    },
    {
      id: "processors",
      heading: "Pihak yang memproses data",
      paragraphs: [
        "Data disimpan dan diproses oleh penyedia berikut. Sebagian server berada di luar Indonesia, sehingga data Anda disimpan di luar Indonesia.",
      ],
      items: [
        {
          title: "Supabase",
          text: "Akun pengguna dan file disimpan di proyek mahira.id di wilayah eu-central-1 (Frankfurt). Konten editorial dikelola di proyek mahira-cms di wilayah eu-west-1 (Irlandia).",
        },
        {
          title: "Vercel",
          text: "Hosting situs, termasuk Vercel Web Analytics dan Vercel Speed Insights.",
        },
        {
          title: "Resend",
          text: "Mengirim email verifikasi dan atur ulang password atas nama Supabase Auth, dari server di wilayah ap-northeast-1 (Tokyo).",
        },
        {
          title: "YouTube dan Google",
          text: "Gambar mini video di Learning Hub dimuat dari server gambar YouTube, sehingga alamat IP Anda terlihat oleh Google; gambar itu tidak memasang cookie. Pemutar youtube-nocookie.com baru dimuat setelah Anda menekan tombol putar.",
        },
        {
          title: "Cloudflare",
          text: "Layanan DNS untuk domain mahira.id.",
        },
      ],
    },
    {
      id: "retention",
      heading: "Lama penyimpanan",
      paragraphs: [
        "Akun disimpan sampai dihapus atas permintaan Anda (lihat Penghapusan akun). Lama penyimpanan log server dan data statistik belum ditetapkan.",
      ],
    },
    {
      id: "contact",
      heading: "Kontak dan peninjauan hukum",
      paragraphs: [
        "Alamat kontak privasi: belum ditetapkan (diisi sebelum rilis 1.0.0). Reviewer hukum belum ditetapkan.",
      ],
    },
  ],
};

const EN: PrivacyContent = {
  title: "Privacy policy (draft)",
  description: "Draft privacy policy of Mahira Indonesia Development: the data we collect, why, account deletion, and who processes the data.",
  draftLabel: "Draft — not yet approved by legal review",
  intro:
    "This page explains what data the mahira.id site collects, what it is used for, and who processes it. This text is a draft: legal review has not approved it and it may change before release 1.0.0.",
  sections: [
    {
      id: "data",
      heading: "Data we collect",
      paragraphs: ["Reading publications and the Learning Hub needs no account. The data below appears only in the situations named."],
      items: [
        {
          title: "Account data",
          text: "Your email address and its verification status, if you create an account. We do not ask for a name, phone number, or other data for an account.",
        },
        {
          title: "Server logs",
          text: "The server records technical requests, such as the time, the page path, and the response code, to keep the site secure and to fix faults. The log line of a file download holds only the file number, the access level, and the result; it holds no user identity or IP address.",
        },
        {
          title: "Visit statistics",
          text: "The site uses Vercel Web Analytics and Vercel Speed Insights for visit statistics and page speed. We configure both so that they do not send URL parameters.",
        },
      ],
    },
    {
      id: "purposes",
      heading: "What the data is used for",
      paragraphs: [
        "Your email and its verification status are used to create and secure your account, to send verification and password reset links, and to allow downloads of documents that need an account.",
        "Server logs are used for security and troubleshooting. Visit statistics are used to understand how the site is used and how fast it is.",
      ],
    },
    {
      id: "deletion",
      heading: "Account deletion",
      paragraphs: [
        "We delete an account manually on your request, within 14 days of receiving it. The contact address for this request is not yet decided; it will be filled in before release 1.0.0.",
      ],
    },
    {
      id: "processors",
      heading: "Who processes the data",
      paragraphs: [
        "The providers below store and process data. Some servers are outside Indonesia, so your data is stored outside Indonesia.",
      ],
      items: [
        {
          title: "Supabase",
          text: "User accounts and files are stored in the mahira.id project in the eu-central-1 region (Frankfurt). Editorial content is managed in the mahira-cms project in the eu-west-1 region (Ireland).",
        },
        {
          title: "Vercel",
          text: "Site hosting, including Vercel Web Analytics and Vercel Speed Insights.",
        },
        {
          title: "Resend",
          text: "Sends verification and password reset emails on behalf of Supabase Auth, from servers in the ap-northeast-1 region (Tokyo).",
        },
        {
          title: "YouTube and Google",
          text: "Video thumbnails in the Learning Hub load from YouTube image servers, so Google can see your IP address; the images set no cookies. The youtube-nocookie.com player loads only after you press play.",
        },
        {
          title: "Cloudflare",
          text: "DNS service for the mahira.id domain.",
        },
      ],
    },
    {
      id: "retention",
      heading: "How long we keep data",
      paragraphs: [
        "An account is kept until it is deleted on your request (see Account deletion). How long server logs and statistics are kept is not yet decided.",
      ],
    },
    {
      id: "contact",
      heading: "Contact and legal review",
      paragraphs: [
        "Privacy contact address: not yet decided (to be filled in before release 1.0.0). The legal reviewer is not yet named.",
      ],
    },
  ],
};

const CONTENT: Record<Locale, PrivacyContent> = { id: ID, en: EN };

export function getPrivacyContent(locale: Locale): PrivacyContent {
  return CONTENT[locale];
}

export function privacyPath(locale: Locale): string {
  return `/${locale}/privacy`;
}
