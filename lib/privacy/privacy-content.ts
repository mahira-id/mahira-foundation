import type { Locale } from "@/lib/i18n/locales";

/**
 * Privacy policy `/{locale}/privacy`, final for the MVP (DEC-020 Accepted for
 * MVP, Owner decisions 2026-12-16, DECISIONS §2.29). Static text in
 * Indonesian and English with the same content; no CMS read. Indexable and
 * in the sitemap. Nothing here is invented:
 *
 * - Controller: the public brand "Mahira Indonesia Development" (DEC-001)
 *   with the contact privacy@mahira.id (§2.23 item 4), the only address on
 *   the page. The legal name does not exist yet: the page names no legal
 *   entity and claims none; it is added when it exists (§2.29 item 3).
 * - Retention (§2.29 item 4): accounts until the user asks for deletion;
 *   applications and CVs 12 months after the opportunity closes, or for the
 *   engagement of an accepted applicant; backups as the 4 last weekly sets
 *   (DEC-023); Vercel runtime logs 1 hour on Hobby, Web Analytics reporting
 *   window 1 month on Hobby, visitor hash discarded after 24 hours (Vercel
 *   docs "Runtime logs", "Pricing for Web Analytics", "Privacy and
 *   Compliance", read 2026-12-16); Speed Insights states no storage period;
 *   Supabase API and database logs 1 day on Free (Supabase docs "Logs").
 * - Deletion (§2.29 item 5): by email to privacy@mahira.id, handled by an
 *   Admin within 14 working days (runbook ENVIRONMENTS §8).
 * - Rights: UU 27/2022 Pasal 5 to 13, Pasal 13 with both ayat (JDIH Komdigi
 *   text, read 2026-12-16), listed without interpretation.
 * - Account data: what Supabase Auth stores (docs "Password security":
 *   bcrypt hash only; "User sessions": a session row per sign-in, removed at
 *   sign-out; "Auth Audit Logs": sign-up, sign-in, sign-out, reset and
 *   verification events with user_agent, the session IP in auth.sessions;
 *   read 2026-12-16). Supabase states no retention for the Auth log, so the
 *   page names none. Since 2026-12-16 the Owner has "Write audit logs to the
 *   database" on in mahira.id, so the log is also in auth.audit_log_entries,
 *   a table with no foreign key to auth.users (not removed with the account).
 * - Email to privacy@mahira.id: forwarded by Cloudflare Email Routing to the
 *   main Mahira Gmail account (Google); request emails are deleted 12 months
 *   after the request is closed (Owner answers 2026-12-16, DECISIONS §2.29).
 * - Regions: `mahira-cms` eu-west-1, `mahira.id` eu-central-1 (Supabase),
 *   Vercel functions dub1, Resend ap-northeast-1 (DEC-017, DEC-019); no
 *   region is named where the provider documents none.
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
  /** Visible line under the title: the date of this text. */
  updated: string;
  intro: string;
  sections: PrivacySection[];
};

/** Date of this text (ISO), also the sitemap `lastmod` of the page. */
export const PRIVACY_LAST_UPDATED = "2026-12-16";

/** Names every processor must carry on the page (asserted by tests/unit/privacy.test.ts). */
export const PROCESSOR_NAMES = ["Supabase", "Vercel", "Resend", "YouTube", "Google", "Cloudflare", "UptimeRobot"] as const;

/** Regions the page states (asserted by tests/unit/privacy.test.ts). */
export const PROCESSOR_REGIONS = ["eu-west-1", "eu-central-1", "ap-northeast-1", "dub1"] as const;

const ID: PrivacyContent = {
  title: "Kebijakan privasi",
  description:
    "Kebijakan privasi Mahira Indonesia Development: data yang dikumpulkan situs mahira.id, tujuannya, lama penyimpanan, hak Anda, penghapusan data, dan pihak yang memprosesnya.",
  updated: "Terakhir diperbarui: 16 Desember 2026",
  intro:
    "Halaman ini menjelaskan data apa yang dikumpulkan situs mahira.id, untuk apa data itu dipakai, berapa lama disimpan, siapa yang memprosesnya, dan cara Anda memakai hak atas data Anda.",
  sections: [
    {
      id: "controller",
      heading: "Pengendali data dan kontak",
      paragraphs: [
        "Data di situs ini dikendalikan oleh Mahira Indonesia Development. Semua pertanyaan dan permintaan tentang data pribadi dikirim ke privacy@mahira.id.",
      ],
    },
    {
      id: "data",
      heading: "Data yang kami kumpulkan",
      paragraphs: ["Membaca publikasi dan Learning Hub tidak memerlukan akun. Data berikut hanya muncul pada keadaan yang disebut."],
      items: [
        {
          title: "Data akun",
          text: "Alamat email, password, dan status verifikasi email, bila Anda membuat akun. Password disimpan oleh Supabase Auth dalam bentuk hash, bukan teks aslinya. Kami tidak meminta nama, nomor telepon, atau data lain untuk akun. Supabase Auth juga mencatat setiap sesi masuk, termasuk alamat IP, dan log peristiwa akun (misalnya pendaftaran, masuk, keluar, atur ulang password, dan verifikasi email) beserta jenis browser; log peristiwa itu juga disimpan di database proyek mahira.id. Selama Anda masuk, situs menyimpan cookie sesi agar Anda tetap masuk.",
        },
        {
          title: "Log server",
          text: "Untuk mengirim halaman, server menerima alamat IP perangkat Anda. Log server mencatat permintaan teknis, misalnya waktu, jalur halaman dan parameternya, kode jawaban, dan jenis browser, untuk menjaga keamanan dan memperbaiki gangguan. Catatan unduhan file hanya memuat nomor file, level akses, dan hasilnya; tidak memuat identitas pengguna atau alamat IP.",
        },
        {
          title: "Statistik kunjungan",
          text: "Situs memakai Vercel Web Analytics dan Vercel Speed Insights untuk statistik kunjungan dan kecepatan halaman. Web Analytics tidak memakai cookie pihak ketiga, dan keduanya mencatat data tanpa nama: alamat halaman, perujuk, negara atau kota, jenis perangkat, sistem operasi, browser, dan angka kecepatan. Kami mengatur keduanya agar tidak mengirim parameter di URL.",
        },
        {
          title: "Video YouTube",
          text: "Gambar mini video di Learning Hub dimuat dari server gambar YouTube, sehingga alamat IP Anda terlihat oleh Google; gambar itu tidak memasang cookie. Pemutar youtube-nocookie.com baru dimuat setelah Anda menekan tombol putar.",
        },
        {
          title: "Email ke kami",
          text: "Bila Anda mengirim email ke privacy@mahira.id, kami menerima alamat email dan isi pesan Anda. Cloudflare meneruskan email itu ke kotak surat Gmail tim Mahira, sehingga email itu disimpan oleh Google.",
        },
      ],
    },
    {
      id: "purposes",
      heading: "Untuk apa data dipakai",
      paragraphs: [
        "Email, password, dan status verifikasi dipakai karena Anda membuat akun: untuk membuat dan mengamankan akun, mengirim tautan verifikasi dan atur ulang password, dan mengizinkan unduhan dokumen yang memerlukan akun. Sesi masuk dan log peristiwa akun dipakai untuk menjaga Anda tetap masuk dan untuk keamanan akun.",
        "Log server dipakai untuk keamanan dan pemecahan masalah. Statistik kunjungan dipakai untuk memahami penggunaan situs dan kecepatannya. Email ke privacy@mahira.id dipakai untuk menjawab dan menjalankan permintaan Anda.",
        "Data lamaran dipakai hanya untuk meninjau lamaran, atas persetujuan yang Anda berikan lewat kotak persetujuan di form lamaran.",
      ],
    },
    {
      id: "applications",
      heading: "Lamaran Bergabung",
      paragraphs: [
        "Form lamaran di halaman Bergabung tidak memerlukan akun. Bila Anda mengirim lamaran, kami menyimpan data berikut. Kami tidak meminta NIK atau KTP, tanggal lahir, foto, agama, status pernikahan, maupun alamat lengkap.",
      ],
      items: [
        {
          title: "Data wajib",
          text: "Nama lengkap, email, nomor WhatsApp atau telepon, kota domisili, status saat ini (pelajar atau mahasiswa, lulusan baru, profesional, atau lainnya), institusi atau organisasi, bidang studi atau keahlian, motivasi (maksimal 1500 karakter), berkas CV dalam format PDF (maksimal 2 MB), tanggal dan lama ketersediaan, serta persetujuan Anda atas kebijakan ini.",
        },
        {
          title: "Data opsional",
          text: "Tautan LinkedIn atau portofolio, pengalaman yang relevan, dan dari mana Anda mengenal Mahira.",
        },
        {
          title: "Siapa yang melihat",
          text: "Hanya Admin Mahira yang dapat membuka lamaran dan CV lewat panel staf; tautan ke CV berlaku sebentar dan dibuat oleh server. Halaman situs tidak pernah menampilkan lamaran. Situs tidak mengirim email: Anda hanya melihat konfirmasi di layar.",
        },
        {
          title: "Tempat penyimpanan",
          text: "Data isian disimpan di proyek mahira-cms di wilayah eu-west-1 (Irlandia). Berkas CV disimpan di bucket privat applications pada proyek mahira.id di wilayah eu-central-1 (Frankfurt). Keduanya berada di luar Indonesia.",
        },
      ],
    },
    {
      id: "retention",
      heading: "Lama penyimpanan",
      paragraphs: ["Setiap jenis data disimpan seperti berikut."],
      items: [
        {
          title: "Akun",
          text: "Akun, termasuk password, disimpan sampai Anda meminta akun dihapus (lihat Permintaan penghapusan). Sesi masuk dihapus saat Anda keluar atau saat akun dihapus.",
        },
        {
          title: "Lamaran dan CV",
          text: "Dihapus 12 bulan setelah peluang yang Anda lamar ditutup (tidak lagi tampil di halaman Bergabung). Bila lamaran Anda diterima, data dan CV disimpan selama Anda terlibat bersama Mahira.",
        },
        {
          title: "Salinan cadangan",
          text: "Kami membuat salinan cadangan database dan berkas setiap minggu dan menyimpan empat set mingguan terakhir; set yang lebih lama dihapus. Data yang sudah dihapus masih ada di set cadangan lama sampai set itu terhapus.",
        },
        {
          title: "Log dan statistik",
          text: "Mengikuti masa simpan bawaan penyedia. Menurut dokumentasi Vercel, log server disimpan 1 jam pada paket Hobby yang kami pakai; data Web Analytics dijamin tersedia selama 1 bulan pada paket Hobby dan Vercel dapat menyimpannya lebih lama; sesi pengunjung di Web Analytics dibuang setelah 24 jam. Dokumentasi Vercel Speed Insights tidak menyebut masa simpan. Menurut dokumentasi Supabase, log API dan database disimpan 1 hari pada paket Free yang kami pakai. Log peristiwa akun disimpan oleh Supabase Auth di penyimpanan log Supabase dan juga di database proyek mahira.id; dokumentasi Supabase tidak menyebut masa simpan keduanya. Salinan di database tidak terhapus otomatis, juga tidak saat akun dihapus.",
        },
        {
          title: "Email ke kami",
          text: "Email permintaan ke privacy@mahira.id dihapus dari kotak surat 12 bulan setelah permintaan itu selesai ditangani.",
        },
      ],
    },
    {
      id: "deletion",
      heading: "Permintaan penghapusan",
      paragraphs: [
        "Kirim permintaan penghapusan akun atau lamaran ke privacy@mahira.id, sebaiknya dari alamat email akun atau lamaran itu. Admin Mahira menghapus data Anda secara manual paling lambat 14 hari kerja setelah permintaan diterima, lalu mengabari Anda lewat email.",
        "Bila permintaan datang dari alamat lain, kami dapat meminta konfirmasi dari alamat email akun atau lamaran sebelum menghapus.",
      ],
    },
    {
      id: "rights",
      heading: "Hak Anda",
      paragraphs: [
        "Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi (Pasal 5 sampai Pasal 13) memberi Anda hak berikut. Untuk memakainya, kirim permintaan ke privacy@mahira.id.",
      ],
      items: [
        { title: "Informasi", text: "Mendapat informasi tentang identitas pihak yang meminta data, dasar kepentingan hukum, tujuan permintaan dan penggunaan data, serta akuntabilitasnya." },
        { title: "Perbaikan", text: "Melengkapi, memperbarui, atau memperbaiki data tentang Anda yang salah atau tidak akurat." },
        { title: "Akses dan salinan", text: "Mendapat akses dan salinan data tentang Anda." },
        { title: "Penghapusan", text: "Mengakhiri pemrosesan, menghapus, atau memusnahkan data tentang Anda." },
        { title: "Menarik persetujuan", text: "Menarik kembali persetujuan pemrosesan yang pernah Anda berikan." },
        { title: "Keberatan atas keputusan otomatis", text: "Mengajukan keberatan atas keputusan yang hanya didasarkan pada pemrosesan otomatis. Situs ini tidak mengambil keputusan seperti itu." },
        { title: "Penundaan atau pembatasan", text: "Menunda atau membatasi pemrosesan data Anda." },
        { title: "Ganti rugi", text: "Menggugat dan menerima ganti rugi atas pelanggaran pemrosesan data tentang Anda." },
        { title: "Data dalam format umum dan pengiriman data", text: "Mendapat dan/atau menggunakan data tentang Anda dalam format yang lazim atau dapat dibaca sistem elektronik, serta menggunakan dan mengirimkan data itu ke pengendali data pribadi lain, sepanjang sistem yang dipakai dapat saling berkomunikasi secara aman sesuai prinsip pelindungan data pribadi dalam undang-undang ini." },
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
          text: "Akun pengguna, berkas publikasi, dan CV disimpan di proyek mahira.id di wilayah eu-central-1 (Frankfurt). Konten editorial dan data isian lamaran disimpan di proyek mahira-cms di wilayah eu-west-1 (Irlandia).",
        },
        {
          title: "Vercel",
          text: "Hosting situs, log server, Vercel Web Analytics, dan Vercel Speed Insights. Fungsi server berjalan di wilayah dub1 (Dublin, Irlandia). Dokumentasi Vercel yang kami baca tidak menyebut lokasi penyimpanan data statistik.",
        },
        {
          title: "Resend",
          text: "Mengirim email verifikasi dan atur ulang password atas nama Supabase Auth, dari server di wilayah ap-northeast-1 (Tokyo).",
        },
        {
          title: "YouTube dan Google",
          text: "Menyajikan gambar mini dan pemutar video di Learning Hub (lihat Video YouTube). Google juga menyediakan kotak surat Gmail tim Mahira, tempat email ke privacy@mahira.id disimpan.",
        },
        {
          title: "Cloudflare",
          text: "Layanan DNS untuk domain mahira.id, dan penerusan email yang dikirim ke privacy@mahira.id ke kotak surat Gmail tim Mahira.",
        },
        {
          title: "UptimeRobot",
          text: "Memeriksa apakah situs dapat dibuka dengan membuka beranda dan halaman masuk staf setiap 5 menit. UptimeRobot tidak menerima data pengunjung. Kebijakan privasi UptimeRobot tidak menyebut lokasi penyimpanan datanya.",
        },
      ],
    },
    {
      id: "changes",
      heading: "Perubahan kebijakan",
      paragraphs: ["Bila kebijakan ini berubah, kami memperbarui halaman ini dan tanggal di bagian atasnya."],
    },
  ],
};

const EN: PrivacyContent = {
  title: "Privacy policy",
  description:
    "Privacy policy of Mahira Indonesia Development: the data the mahira.id site collects, why, how long it is kept, your rights, data deletion, and who processes it.",
  updated: "Last updated: 16 December 2026",
  intro:
    "This page explains what data the mahira.id site collects, what it is used for, how long it is kept, who processes it, and how you can use your rights over your data.",
  sections: [
    {
      id: "controller",
      heading: "Data controller and contact",
      paragraphs: [
        "The data on this site is controlled by Mahira Indonesia Development. Send every question and request about personal data to privacy@mahira.id.",
      ],
    },
    {
      id: "data",
      heading: "Data we collect",
      paragraphs: ["Reading publications and the Learning Hub needs no account. The data below appears only in the situations named."],
      items: [
        {
          title: "Account data",
          text: "Your email address, password, and email verification status, if you create an account. Supabase Auth stores the password as a hash, not as the original text. We do not ask for a name, phone number, or other data for an account. Supabase Auth also records each sign-in session, including the IP address, and a log of account events (such as sign-up, sign-in, sign-out, password reset, and email verification) with the browser type; that event log is also stored in the database of the mahira.id project. While you are signed in, the site keeps a session cookie so that you stay signed in.",
        },
        {
          title: "Server logs",
          text: "To send a page, the server receives the IP address of your device. The server logs record technical requests, such as the time, the page path and its parameters, the response code, and the browser type, to keep the site secure and to fix faults. The log line of a file download holds only the file number, the access level, and the result; it holds no user identity or IP address.",
        },
        {
          title: "Visit statistics",
          text: "The site uses Vercel Web Analytics and Vercel Speed Insights for visit statistics and page speed. Web Analytics uses no third-party cookies, and both record data without names: the page address, the referrer, the country or city, the device type, the operating system, the browser, and speed figures. We configure both so that they do not send URL parameters.",
        },
        {
          title: "YouTube videos",
          text: "Video thumbnails in the Learning Hub load from YouTube image servers, so Google can see your IP address; the images set no cookies. The youtube-nocookie.com player loads only after you press play.",
        },
        {
          title: "Email to us",
          text: "If you send an email to privacy@mahira.id, we receive your email address and your message. Cloudflare forwards that email to the Mahira team's Gmail mailbox, so the email is stored by Google.",
        },
      ],
    },
    {
      id: "purposes",
      heading: "What the data is used for",
      paragraphs: [
        "Your email, password, and verification status are used because you created an account: to create and secure your account, to send verification and password reset links, and to allow downloads of documents that need an account. Sign-in sessions and the account event log are used to keep you signed in and to keep your account secure.",
        "Server logs are used for security and troubleshooting. Visit statistics are used to understand how the site is used and how fast it is. Email to privacy@mahira.id is used to answer and carry out your request.",
        "Application data is used only to review your application, with the consent you give through the consent box of the application form.",
      ],
    },
    {
      id: "applications",
      heading: "Join applications",
      paragraphs: [
        "The application form on the Join page needs no account. If you send an application, we store the data below. We do not ask for a national ID number (NIK or KTP), date of birth, photo, religion, marital status, or full address.",
      ],
      items: [
        {
          title: "Required data",
          text: "Full name, email, WhatsApp or phone number, city of residence, current status (student, fresh graduate, professional, or other), institution or organization, field of study or expertise, motivation (1500 characters at most), a CV as a PDF file (2 MB at most), the date and length of your availability, and your consent to this policy.",
        },
        {
          title: "Optional data",
          text: "A LinkedIn or portfolio link, relevant experience, and how you heard about Mahira.",
        },
        {
          title: "Who sees it",
          text: "Only Mahira Admins can open applications and CVs, in the staff panel; the link to a CV is created by the server and works only briefly. No page of the site ever shows an application. The site sends no email: you only see a confirmation on screen.",
        },
        {
          title: "Where it is stored",
          text: "The form data is stored in the mahira-cms project in the eu-west-1 region (Ireland). The CV file is stored in the private bucket applications of the mahira.id project in the eu-central-1 region (Frankfurt). Both are outside Indonesia.",
        },
      ],
    },
    {
      id: "retention",
      heading: "How long we keep data",
      paragraphs: ["Each kind of data is kept as follows."],
      items: [
        {
          title: "Accounts",
          text: "The account, including the password, is kept until you ask for the account to be deleted (see Deletion requests). A sign-in session is deleted when you sign out or when the account is deleted.",
        },
        {
          title: "Applications and CVs",
          text: "Deleted 12 months after the opportunity you applied for closes (it no longer appears on the Join page). If your application is accepted, the data and CV are kept for as long as you work with Mahira.",
        },
        {
          title: "Backup copies",
          text: "We back up the database and the files every week and keep the last four weekly sets; older sets are deleted. Deleted data stays in older backup sets until those sets are deleted.",
        },
        {
          title: "Logs and statistics",
          text: "These follow the default retention of the providers. According to the Vercel documentation, server logs are kept for 1 hour on the Hobby plan we use; Web Analytics data is guaranteed to be available for 1 month on the Hobby plan and Vercel may keep it longer; a visitor session in Web Analytics is discarded after 24 hours. The Vercel Speed Insights documentation states no retention period. According to the Supabase documentation, API and database logs are kept for 1 day on the Free plan we use. The account event log is kept by Supabase Auth in the Supabase log storage and also in the database of the mahira.id project; the Supabase documentation states no retention period for either. The copy in the database is not deleted automatically, not even when the account is deleted.",
        },
        {
          title: "Email to us",
          text: "Request emails to privacy@mahira.id are deleted from the mailbox 12 months after the request is closed.",
        },
      ],
    },
    {
      id: "deletion",
      heading: "Deletion requests",
      paragraphs: [
        "Send a request to delete your account or application to privacy@mahira.id, preferably from the email address of that account or application. A Mahira Admin deletes your data by hand within 14 working days of receiving the request, then tells you by email.",
        "If the request comes from another address, we may ask for a confirmation from the email address of the account or application before deleting.",
      ],
    },
    {
      id: "rights",
      heading: "Your rights",
      paragraphs: [
        "Indonesian Law Number 27 of 2022 on Personal Data Protection (Articles 5 to 13) gives you the rights below. To use them, send a request to privacy@mahira.id.",
      ],
      items: [
        { title: "Information", text: "To get information about the identity of the party asking for the data, the legal interest, the purpose of the request and of the use of the data, and its accountability." },
        { title: "Correction", text: "To complete, update, or correct data about you that is wrong or inaccurate." },
        { title: "Access and copy", text: "To get access to and a copy of the data about you." },
        { title: "Deletion", text: "To end the processing of, delete, or destroy the data about you." },
        { title: "Withdrawing consent", text: "To withdraw a consent to processing that you gave." },
        { title: "Objection to automated decisions", text: "To object to a decision based only on automated processing. This site makes no such decisions." },
        { title: "Suspension or restriction", text: "To suspend or restrict the processing of your data." },
        { title: "Compensation", text: "To sue for and receive compensation for a violation in the processing of data about you." },
        { title: "Data in a common format and sending data", text: "To get and/or use the data about you in a common format, or one that an electronic system can read, and to use and send that data to another personal data controller, as long as the systems used can communicate with each other securely in line with the personal data protection principles of this law." },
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
          text: "User accounts, publication files, and CVs are stored in the mahira.id project in the eu-central-1 region (Frankfurt). Editorial content and application form data are stored in the mahira-cms project in the eu-west-1 region (Ireland).",
        },
        {
          title: "Vercel",
          text: "Site hosting, server logs, Vercel Web Analytics, and Vercel Speed Insights. Server functions run in the dub1 region (Dublin, Ireland). The Vercel documentation we read does not state where the statistics data is stored.",
        },
        {
          title: "Resend",
          text: "Sends verification and password reset emails on behalf of Supabase Auth, from servers in the ap-northeast-1 region (Tokyo).",
        },
        {
          title: "YouTube and Google",
          text: "Serve the video thumbnails and the player in the Learning Hub (see YouTube videos). Google also provides the Mahira team's Gmail mailbox, where email to privacy@mahira.id is stored.",
        },
        {
          title: "Cloudflare",
          text: "DNS service for the mahira.id domain, and forwarding of email sent to privacy@mahira.id to the Mahira team's Gmail mailbox.",
        },
        {
          title: "UptimeRobot",
          text: "Checks that the site can be opened by loading the homepage and the staff sign-in page every 5 minutes. UptimeRobot receives no visitor data. The UptimeRobot privacy policy does not state where its data is stored.",
        },
      ],
    },
    {
      id: "changes",
      heading: "Changes to this policy",
      paragraphs: ["If this policy changes, we update this page and the date at its top."],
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
