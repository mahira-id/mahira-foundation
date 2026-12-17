import type { AuthPage, AuthStatus } from "@/lib/auth/routes";
import type { CurrentStatus, FieldKey } from "@/lib/join/application-input";
import type { Locale } from "./locales";

/** Status messages of one account page: one text for every status of lib/auth/routes.ts. */
type AccountStatusTexts<P extends AuthPage> = Record<AuthStatus<P>, string>;

/** UI strings of the locale-prefixed pages. Both locales are complete. */
export type Dictionary = {
  skipLink: string;
  homeLinkLabel: string;
  languageSwitcherLabel: string;
  languageNames: Record<Locale, string>;
  /** Header and footer menu labels (M8-01, DECISIONS §2.27; lib/site/navigation.ts). */
  nav: { label: string; home: string; publications: string; learningHub: string; about: string; events: string; join: string };
  /** Mobile menu button and panel of the site header (components/site/header.tsx). */
  menu: { open: string; close: string; openLabel: string; closeLabel: string; navLabel: string };
  /** Site footer of every page (M8-01, DECISIONS §2.27, 2026-12-16 answer 2; components/site/footer.tsx). */
  footer: {
    /** Heading and accessible name of the footer link list. */
    explore: string;
    /** Short description under the logo. */
    about: string;
    /** "Site under development" marker. */
    development: string;
    copyright: string;
    motto: string;
    backToTop: string;
    /** Heading of the homepage language note (components/site/footer.tsx `home`). */
    language: string;
  };
  publications: {
    title: string;
    intro: string;
    loading: string;
    empty: string;
    filtersLabel: string;
    searchLabel: string;
    clearSearch: string;
    type: string;
    topic: string;
    year: string;
    all: string;
    apply: string;
    clear: string;
    count: (total: number) => string;
    noResults: string;
    /** Search (q) set: never quotes the search term. */
    noResultsSearch: string;
    /** `labels`: the names of the unknown filters, joined (never the values). */
    unknownFilter: (labels: string) => string;
    pageNotFound: string;
    firstPage: string;
    error: string;
    /** Layout toggle of the index (M8-01, DECISIONS §2.27 answer 5). */
    viewLabel: string;
    viewList: string;
    viewGrid: string;
    pagination: {
      label: string;
      previous: string;
      next: string;
      pageOf: (page: number, pages: number) => string;
      page: (page: number) => string;
    };
  };
  detail: {
    breadcrumbLabel: string;
    type: string;
    topics: string;
    published: string;
    language: string;
    authors: string;
    access: string;
    /** Note of the language switcher when the publication has no counterpart in the other language. */
    unavailable: string;
    errorTitle: string;
    errorBody: string;
    reload: string;
  };
  /** File panel of the detail page (M3-08, DECISIONS §2.14 item 7). */
  files: {
    heading: string;
    kinds: Record<"preview" | "full_document" | "appendix" | "dataset" | "supplementary" | "other", string>;
    /** Prefix of the document language ("Bahasa dokumen", read by screen readers). */
    documentLanguage: string;
    download: string;
    /** Link text of a `registered` file row (M5-04, DECISIONS §2.19 decision 4); the same for every visitor. */
    downloadRegistered: string;
    /** Note of the staff draft preview, where files have no link. */
    previewNote: string;
  };
  /** Staff draft preview banner (DECISIONS §2.11 P11 A). */
  preview: {
    notice: string;
    exit: string;
  };
  /** About page `/{locale}/about` (M3-09, DECISIONS §2.15); its content comes from the CMS. */
  about: {
    /** Header link label (decision 5). */
    navLabel: string;
    /** Error state of a failed read (with detail.errorBody and detail.reload). */
    errorTitle: string;
  };
  /**
   * Learning Hub `/{locale}/learning-hub` (M3-11/12, DECISIONS §2.16): UI
   * labels only; the H1, intro and every resource text come from the CMS.
   */
  learningHub: {
    /** Header, footer and homepage link label (decision 11A). */
    navLabel: string;
    /** Error state of a failed read (with detail.errorBody and detail.reload). */
    errorTitle: string;
    /** Heading of the toolkit section (decision 10A; hidden while empty, until M3-13). */
    toolkitHeading: string;
    /** Type label of a card. */
    types: Record<"video" | "playlist" | "guide" | "toolkit", string>;
    /** "Bahasa materi" label of a card or guide, by the material's language (decision 5A). */
    materialLanguage: Record<Locale, string>;
    /** Link to the video or playlist on youtube.com (decision 8A). */
    watch: string;
    /** Accessible name of the play button of the click-to-load facade, with the resource title. */
    play: (title: string) => string;
    /** Link of a guide card to its page. */
    read: string;
    /** Link of a toolkit card (catalog, homepage) to its page (M3-13). */
    readToolkit: string;
    /** PDF · N file on a toolkit card (M3-13, DECISIONS §2.17 decision 6A). */
    fileCount: (count: number) => string;
    /** Note of a toolkit's staff draft preview, where its files have no link. */
    filesPreviewNote: string;
    /** The catalog link in a guide page's breadcrumb. */
    backToCatalog: string;
    /** Link to the catalog under the homepage block (decision 11A). */
    viewAll: string;
    /** Empty state of the catalog while no resource is visible (M8-01, DECISIONS §2.27). */
    empty: string;
  };
  /**
   * Events `/{locale}/events` and `/{locale}/events/{slug}` (M8-02, DECISIONS
   * §2.27 answers 4, 9-12, 19-20): UI labels only; the title, summary, place
   * and sections of an event come from the CMS.
   */
  events: {
    title: string;
    intro: string;
    /** Fallback text while the index loads (the skeleton cards are decorative). */
    loading: string;
    /** Visible word on a placeholder card (the same in both languages: Owner request 4). */
    comingSoon: string;
    /** Text next to the placeholder cards (the cards themselves are `aria-hidden`). */
    comingSoonNote: string;
    pastHeading: string;
    errorTitle: string;
    /** Registration link to the external page (answer 10). */
    register: string;
    /** Instead of the registration link once the event is over. */
    ended: string;
    backToIndex: string;
    when: string;
    location: string;
  };
  /**
   * Join `/{locale}/join` and `/{locale}/join/{slug}/apply` (M8-03,
   * DECISIONS §2.27 answers 13, 16, 18-20): UI labels only; the title,
   * summary, place and sections of a position come from the CMS.
   */
  join: {
    title: string;
    intro: string;
    /** Fallback text while the index loads (the skeleton cards are decorative). */
    loading: string;
    /** Shown alone when no position is open. */
    empty: string;
    /** The Apply button of a card and the page's own words. */
    apply: string;
    errorTitle: string;
    backToIndex: string;
    location: string;
    form: {
      heading: string;
      intro: string;
      /** Marks the optional fields. */
      optional: string;
      submit: string;
      cvHint: string;
      motivationHint: string;
      availableFromHint: string;
      availabilityDurationHint: string;
      /** Intro of the error summary; the list names the fields. */
      invalidHeading: string;
      /** Under each field named in the summary. */
      invalidField: string;
      invalidNote: string;
      errorBody: string;
      closedBody: string;
      sentTitle: string;
      sentBody: string;
      privacyLink: string;
      consent: string;
      /** Name of the consent box in the error summary. */
      consentShort: string;
      /** Visible only to assistive technology: the honeypot's label (a person never fills it). */
      honeypot: string;
      fields: Record<Exclude<FieldKey, "consent">, string>;
      currentStatuses: Record<CurrentStatus, string>;
    };
  };
  /**
   * Public accounts (M5-02, DECISIONS §2.18 decisions 9, 13, 14): the pages
   * `/{locale}/{login,register,forgot-password,reset-password,account}`.
   * Messages are generic: none says whether an email has an account.
   */
  account: {
    /** Header link label (decision 13: one neutral link, no login state). */
    navLabel: string;
    titles: Record<AuthPage, string>;
    intros: Record<AuthPage, string>;
    fields: {
      email: string;
      password: string;
      passwordConfirm: string;
      currentPassword: string;
      newPassword: string;
      newPasswordConfirm: string;
      /** Hint under every new-password field. */
      passwordHint: string;
    };
    buttons: {
      login: string;
      register: string;
      forgotPassword: string;
      resetPassword: string;
      changePassword: string;
      logout: string;
    };
    links: {
      toRegister: string;
      toLogin: string;
      toForgotPassword: string;
    };
    /** Privacy note of the registration form (decision 9; no draft label since DECISIONS §2.29). */
    privacy: { heading: string; body: string; link: string };
    /** Account page: facts and sections. */
    details: {
      heading: string;
      email: string;
      verification: string;
      verified: string;
      notVerified: string;
      access: string;
      accessRegistered: string;
      changePasswordHeading: string;
      logoutHeading: string;
    };
    /** Account page without a valid session. */
    sessionEnded: { title: string; body: string; login: string };
    /** Fallback of the account page while the session is read. */
    loading: string;
    statuses: {
      login: AccountStatusTexts<"login">;
      register: AccountStatusTexts<"register">;
      "forgot-password": AccountStatusTexts<"forgot-password">;
      "reset-password": AccountStatusTexts<"reset-password">;
      account: AccountStatusTexts<"account">;
    };
  };
  /**
   * Not-found page of the locale-prefixed pages (app/[locale]/not-found.tsx,
   * M3-05b); both locales also on the global 404 page (app/global-not-found.tsx, M3-07).
   */
  notFound: {
    title: string;
    body: string;
    indexLink: string;
    /** Link to `/` on the global 404 page. */
    homeLink: string;
  };
};

export const dictionaries: Record<Locale, Dictionary> = {
  id: {
    skipLink: "Lewati ke konten",
    homeLinkLabel: "Beranda Mahira Indonesia Development",
    languageSwitcherLabel: "Pilih bahasa",
    languageNames: { id: "Bahasa Indonesia", en: "English" },
    nav: { label: "Navigasi utama", home: "Beranda", publications: "Publikasi", learningHub: "Learning Hub", about: "Tentang", events: "Acara", join: "Bergabung" },
    menu: { open: "Menu", close: "Tutup", openLabel: "Buka menu", closeLabel: "Tutup menu", navLabel: "Navigasi seluler" },
    footer: {
      explore: "Jelajahi",
      about:
        "Riset, analisis kebijakan, dan pembelajaran untuk memahami persoalan pembangunan Indonesia dan mendorong perubahan yang berbasis bukti.",
      development: "Situs dalam tahap pengembangan",
      copyright: "© 2026 Mahira Indonesia Development. Seluruh hak cipta.",
      motto: "Riset · Kebijakan · Pembelajaran",
      backToTop: "Kembali ke atas",
      language: "Bahasa",
    },
    publications: {
      title: "Publikasi",
      intro: "Publikasi yang terbit dalam Bahasa Indonesia.",
      loading: "Memuat publikasi…",
      empty: "Belum ada publikasi yang terbit dalam Bahasa Indonesia.",
      filtersLabel: "Cari dan saring publikasi",
      searchLabel: "Cari publikasi",
      clearSearch: "Hapus pencarian dan filter",
      type: "Jenis",
      topic: "Bidang kerja",
      year: "Tahun",
      all: "Semua",
      apply: "Terapkan",
      clear: "Hapus filter",
      count: (total) => `${total} publikasi`,
      noResults: "Tidak ada publikasi yang cocok dengan filter ini.",
      noResultsSearch: "Tidak ada publikasi yang cocok dengan pencarian ini.",
      unknownFilter: (labels) => `Filter tidak dikenal: ${labels}.`,
      pageNotFound: "Halaman ini tidak ada.",
      firstPage: "Kembali ke halaman 1",
      error: "Publikasi belum dapat dimuat. Coba muat ulang halaman beberapa saat lagi.",
      viewLabel: "Tampilan hasil",
      viewList: "Daftar",
      viewGrid: "Grid",
      pagination: {
        label: "Paginasi",
        previous: "Sebelumnya",
        next: "Berikutnya",
        pageOf: (page, pages) => `Halaman ${page} dari ${pages}`,
        page: (page) => `Halaman ${page}`,
      },
    },
    detail: {
      breadcrumbLabel: "Navigasi lokasi",
      type: "Jenis",
      topics: "Bidang kerja",
      published: "Terbit",
      language: "Bahasa",
      authors: "Penulis",
      access: "Akses",
      unavailable: "Belum tersedia dalam English",
      errorTitle: "Publikasi belum dapat dimuat.",
      errorBody: "Coba muat ulang halaman beberapa saat lagi.",
      reload: "Muat ulang",
    },
    files: {
      heading: "Dokumen",
      kinds: {
        preview: "Pratinjau",
        full_document: "Dokumen lengkap",
        appendix: "Lampiran",
        dataset: "Dataset",
        supplementary: "Materi tambahan",
        other: "Lainnya",
      },
      documentLanguage: "Bahasa dokumen",
      download: "Unduh PDF",
      downloadRegistered: "Unduh PDF (perlu akun)",
      previewNote: "Unduhan untuk versi ini aktif setelah perubahan diterbitkan.",
    },
    preview: {
      notice: "Pratinjau draf: belum tentu terlihat pengunjung.",
      exit: "Keluar dari pratinjau",
    },
    about: {
      navLabel: "Tentang",
      errorTitle: "Halaman ini belum dapat dimuat.",
    },
    learningHub: {
      navLabel: "Learning Hub",
      errorTitle: "Learning Hub belum dapat dimuat.",
      toolkitHeading: "Toolkit",
      types: { video: "Video", playlist: "Playlist", guide: "Panduan", toolkit: "Toolkit" },
      materialLanguage: { id: "Berbahasa Indonesia", en: "Berbahasa Inggris" },
      watch: "Tonton di YouTube",
      play: (title) => `Putar: ${title}`,
      read: "Baca panduan",
      readToolkit: "Lihat toolkit",
      fileCount: (count) => `PDF · ${count} file`,
      filesPreviewNote: "Unduhan aktif setelah diterbitkan.",
      backToCatalog: "Learning Hub",
      viewAll: "Lihat semua materi",
      empty: "Belum ada materi Learning Hub. Materi akan tampil di sini setelah diterbitkan.",
    },
    events: {
      title: "Acara",
      intro: "Acara mendatang dari Mahira Indonesia Development: diskusi, peluncuran riset, dan pertemuan lainnya.",
      loading: "Memuat acara…",
      comingSoon: "Segera Hadir",
      comingSoonNote: "Acara akan ditambahkan secara bertahap. Kartu bertanda Segera Hadir menandai acara yang belum diumumkan.",
      pastHeading: "Acara sebelumnya",
      errorTitle: "Acara belum dapat dimuat.",
      register: "Daftar",
      ended: "Acara telah berlangsung",
      backToIndex: "Semua acara",
      when: "Waktu",
      location: "Tempat",
    },
    join: {
      title: "Bergabung",
      intro: "Peluang untuk bergabung dengan Mahira Indonesia Development: magang, relawan, dan posisi lain yang sedang dibuka.",
      loading: "Memuat posisi…",
      empty: "Belum ada posisi yang dibuka.",
      apply: "Lamar",
      errorTitle: "Posisi belum dapat dimuat.",
      backToIndex: "Semua posisi",
      location: "Tempat",
      form: {
        heading: "Form lamaran",
        intro: "Isi semua kolom yang wajib, lalu kirim. Tidak perlu akun. Tim Mahira meninjau lamaran lewat panel staf; kami tidak mengirim email konfirmasi.",
        optional: "(opsional)",
        submit: "Kirim lamaran",
        cvHint: "Berkas PDF, maksimal 2 MB.",
        motivationHint: "Maksimal 1500 karakter.",
        availableFromHint: "Tanggal paling awal Anda dapat mulai.",
        availabilityDurationHint: "Misalnya: 3 bulan.",
        invalidHeading: "Lamaran belum terkirim. Periksa isian berikut:",
        invalidField: "Isian ini belum benar. Periksa lagi.",
        invalidNote: "Isian yang sudah Anda ketik tidak disimpan di halaman ini. Isi ulang form dan pilih lagi berkas CV.",
        errorBody: "Lamaran belum dapat disimpan karena gangguan di sisi kami. Coba lagi beberapa saat lagi.",
        closedBody: "Pendaftaran belum dibuka.",
        sentTitle: "Lamaran terkirim",
        sentBody: "Lamaran Anda sudah kami terima. Tim Mahira akan meninjau lamaran ini.",
        privacyLink: "Baca kebijakan privasi (terbuka di tab baru)",
        consent: "Saya setuju data dan CV yang saya kirim diproses Mahira Indonesia Development untuk meninjau lamaran ini.",
        consentShort: "Persetujuan pemrosesan data",
        honeypot: "Jangan isi kolom ini",
        fields: {
          fullName: "Nama lengkap",
          email: "Email",
          phone: "Nomor WhatsApp/telepon",
          city: "Kota domisili",
          currentStatus: "Status saat ini",
          institution: "Institusi atau organisasi",
          fieldOfStudy: "Bidang studi atau keahlian",
          motivation: "Motivasi bergabung",
          cv: "CV (PDF)",
          availableFrom: "Dapat mulai pada",
          availabilityDuration: "Lama ketersediaan",
          portfolioUrl: "Tautan LinkedIn atau portofolio",
          experience: "Pengalaman yang relevan",
          referralSource: "Dari mana Anda mengenal Mahira",
        },
        currentStatuses: {
          student: "Pelajar/mahasiswa",
          fresh_graduate: "Lulusan baru",
          professional: "Profesional",
          other: "Lainnya",
        },
      },
    },
    account: {
      navLabel: "Akun",
      titles: {
        login: "Masuk",
        register: "Daftar akun",
        "forgot-password": "Lupa password",
        "reset-password": "Atur password baru",
        account: "Akun Anda",
      },
      intros: {
        login: "Masuk dengan email dan password akun Anda.",
        register: "Buat akun dengan email dan password. Kami mengirim tautan verifikasi ke email itu.",
        "forgot-password": "Masukkan email akun Anda. Kami mengirim tautan untuk mengatur ulang password.",
        "reset-password": "Pilih password baru untuk akun Anda.",
        account: "Data akun dan pengaturan dasar.",
      },
      fields: {
        email: "Email",
        password: "Password",
        passwordConfirm: "Ulangi password",
        currentPassword: "Password saat ini",
        newPassword: "Password baru",
        newPasswordConfirm: "Ulangi password baru",
        passwordHint: "8 sampai 72 karakter.",
      },
      buttons: {
        login: "Masuk",
        register: "Daftar akun",
        forgotPassword: "Kirim tautan atur ulang",
        resetPassword: "Simpan password baru",
        changePassword: "Ganti password",
        logout: "Keluar",
      },
      links: {
        toRegister: "Belum punya akun? Daftar akun",
        toLogin: "Sudah punya akun? Masuk",
        toForgotPassword: "Lupa password?",
      },
      privacy: {
        heading: "Data yang kami kumpulkan",
        body: "Kami mengumpulkan alamat email Anda. Data ini dipakai untuk akun dan untuk mengunduh dokumen yang memerlukan akun.",
        link: "Baca kebijakan privasi lengkap",
      },
      details: {
        heading: "Data akun",
        email: "Email",
        verification: "Verifikasi email",
        verified: "Terverifikasi",
        notVerified: "Belum terverifikasi",
        access: "Tingkat akses",
        accessRegistered: "Terdaftar",
        changePasswordHeading: "Ganti password",
        logoutHeading: "Keluar dari akun",
      },
      sessionEnded: {
        title: "Sesi Anda berakhir",
        body: "Masuk kembali untuk melihat akun Anda.",
        login: "Masuk",
      },
      loading: "Memuat akun…",
      statuses: {
        login: {
          invalid: "Email atau password tidak cocok, atau email belum diverifikasi. Periksa kembali lalu coba lagi.",
          "rate-limited": "Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.",
          error: "Layanan akun belum dapat dihubungi. Coba lagi beberapa saat lagi.",
          "signed-out": "Anda sudah keluar.",
          "session-ended": "Sesi Anda berakhir. Masuk kembali untuk melanjutkan.",
          "link-invalid": "Tautan tidak valid atau sudah kedaluwarsa. Masuk, atau minta tautan baru lewat \"Lupa password\".",
          "invalid-input": "Isi email yang valid dan password 8 sampai 72 karakter.",
        },
        register: {
          "check-email":
            "Periksa kotak masuk email Anda. Bila email itu dapat didaftarkan, kami mengirim tautan verifikasi; klik tautan itu untuk mengaktifkan akun.",
          "invalid-input": "Isi email yang valid dan password 8 sampai 72 karakter.",
          "password-mismatch": "Password dan ulangan password tidak sama.",
          "weak-password": "Password terlalu lemah. Pilih password lain yang lebih sulit ditebak.",
          "rate-limited": "Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.",
          error: "Layanan akun belum dapat dihubungi. Coba lagi beberapa saat lagi.",
        },
        "forgot-password": {
          "check-email": "Periksa kotak masuk email Anda. Bila email itu terdaftar, kami mengirim tautan untuk mengatur ulang password.",
          "invalid-input": "Isi alamat email yang valid.",
          "rate-limited": "Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.",
          error: "Layanan akun belum dapat dihubungi. Coba lagi beberapa saat lagi.",
          "link-invalid": "Tautan atur ulang password tidak valid atau sudah kedaluwarsa. Minta tautan baru di bawah ini.",
        },
        "reset-password": {
          "invalid-input": "Password baru harus 8 sampai 72 karakter.",
          "password-mismatch": "Password dan ulangan password tidak sama.",
          "weak-password": "Password terlalu lemah. Pilih password lain yang lebih sulit ditebak.",
          "same-password": "Password baru harus berbeda dari password lama.",
          error: "Password belum dapat disimpan. Coba lagi, atau minta tautan baru lewat \"Lupa password\".",
        },
        account: {
          "email-confirmed": "Email Anda terverifikasi. Akun Anda aktif.",
          "password-changed": "Password sudah diganti.",
          "invalid-current": "Password saat ini tidak cocok.",
          "invalid-input": "Isi password saat ini dan password baru 8 sampai 72 karakter.",
          "password-mismatch": "Password baru dan ulangannya tidak sama.",
          "weak-password": "Password baru terlalu lemah. Pilih password lain yang lebih sulit ditebak.",
          "same-password": "Password baru harus berbeda dari password lama.",
          error: "Password belum dapat diganti. Coba lagi beberapa saat lagi.",
        },
      },
    },
    notFound: {
      title: "Halaman tidak ditemukan",
      body: "Halaman yang Anda cari tidak ada atau tidak lagi tersedia.",
      indexLink: "Lihat seluruh publikasi",
      homeLink: "Ke beranda",
    },
  },
  en: {
    skipLink: "Skip to content",
    homeLinkLabel: "Mahira Indonesia Development home",
    languageSwitcherLabel: "Choose language",
    languageNames: { id: "Bahasa Indonesia", en: "English" },
    nav: { label: "Main navigation", home: "Home", publications: "Publications", learningHub: "Learning Hub", about: "About", events: "Events", join: "Join" },
    menu: { open: "Menu", close: "Close", openLabel: "Open menu", closeLabel: "Close menu", navLabel: "Mobile navigation" },
    footer: {
      explore: "Explore",
      about:
        "Research, policy analysis and learning to understand Indonesia's development challenges and drive evidence-based change.",
      development: "Site under development",
      copyright: "© 2026 Mahira Indonesia Development. All rights reserved.",
      motto: "Research · Policy · Learning",
      backToTop: "Back to top",
      language: "Language",
    },
    publications: {
      title: "Publications",
      intro: "Publications published in English.",
      loading: "Loading publications…",
      empty: "No publications have been published in English yet.",
      filtersLabel: "Search and filter publications",
      searchLabel: "Search publications",
      clearSearch: "Clear search and filters",
      type: "Type",
      topic: "Topic",
      year: "Year",
      all: "All",
      apply: "Apply",
      clear: "Clear filters",
      count: (total) => (total === 1 ? "1 publication" : `${total} publications`),
      noResults: "No publications match these filters.",
      noResultsSearch: "No publications match this search.",
      unknownFilter: (labels) => `Unknown filter: ${labels}.`,
      pageNotFound: "This page does not exist.",
      firstPage: "Back to page 1",
      error: "Publications could not be loaded. Please reload the page in a moment.",
      viewLabel: "Result layout",
      viewList: "List",
      viewGrid: "Grid",
      pagination: {
        label: "Pagination",
        previous: "Previous",
        next: "Next",
        pageOf: (page, pages) => `Page ${page} of ${pages}`,
        page: (page) => `Page ${page}`,
      },
    },
    detail: {
      breadcrumbLabel: "Breadcrumb",
      type: "Type",
      topics: "Topics",
      published: "Published",
      language: "Language",
      authors: "Authors",
      access: "Access",
      unavailable: "Not available in Bahasa Indonesia",
      errorTitle: "This publication could not be loaded.",
      errorBody: "Please reload the page in a moment.",
      reload: "Reload",
    },
    files: {
      heading: "Documents",
      kinds: {
        preview: "Preview",
        full_document: "Full document",
        appendix: "Appendix",
        dataset: "Dataset",
        supplementary: "Supplementary material",
        other: "Other",
      },
      documentLanguage: "Document language",
      download: "Download PDF",
      downloadRegistered: "Download PDF (account required)",
      previewNote: "Downloads for this version become active once the changes are published.",
    },
    preview: {
      notice: "Draft preview: visitors may not see this version.",
      exit: "Exit preview",
    },
    about: {
      navLabel: "About",
      errorTitle: "This page could not be loaded.",
    },
    learningHub: {
      navLabel: "Learning Hub",
      errorTitle: "The Learning Hub could not be loaded.",
      toolkitHeading: "Toolkit",
      types: { video: "Video", playlist: "Playlist", guide: "Guide", toolkit: "Toolkit" },
      materialLanguage: { id: "In Indonesian", en: "In English" },
      watch: "Watch on YouTube",
      play: (title) => `Play: ${title}`,
      read: "Read the guide",
      readToolkit: "View the toolkit",
      fileCount: (count) => (count === 1 ? `PDF · 1 file` : `PDF · ${count} files`),
      filesPreviewNote: "Downloads become active once published.",
      backToCatalog: "Learning Hub",
      viewAll: "View all resources",
      empty: "No Learning Hub material yet. Material will appear here once published.",
    },
    events: {
      title: "Events",
      intro: "Upcoming events from Mahira Indonesia Development: discussions, research launches and other gatherings.",
      loading: "Loading events…",
      comingSoon: "Coming Soon",
      comingSoonNote: "Events are added gradually. Cards marked Coming Soon stand for events not yet announced.",
      pastHeading: "Past events",
      errorTitle: "The events could not be loaded.",
      register: "Register",
      ended: "This event has ended",
      backToIndex: "All events",
      when: "When",
      location: "Where",
    },
    join: {
      title: "Join",
      intro: "Ways to join Mahira Indonesia Development: internships, volunteering and other positions that are open now.",
      loading: "Loading positions…",
      empty: "No open positions yet.",
      apply: "Apply",
      errorTitle: "The positions could not be loaded.",
      backToIndex: "All positions",
      location: "Where",
      form: {
        heading: "Application form",
        intro: "Fill in every required field, then send. No account is needed. The Mahira team reviews applications in its staff panel; we do not send a confirmation email.",
        optional: "(optional)",
        submit: "Send application",
        cvHint: "PDF file, 2 MB at most.",
        motivationHint: "1500 characters at most.",
        availableFromHint: "The earliest date you can start.",
        availabilityDurationHint: "For example: 3 months.",
        invalidHeading: "Your application was not sent. Check these fields:",
        invalidField: "This field is not right. Check it again.",
        invalidNote: "What you typed is not kept on this page. Fill in the form again and choose your CV file again.",
        errorBody: "We could not save your application because of a fault on our side. Try again in a few minutes.",
        closedBody: "Applications are not open yet.",
        sentTitle: "Application sent",
        sentBody: "We have received your application. The Mahira team will review it.",
        privacyLink: "Read the privacy policy (opens in a new tab)",
        consent: "I agree that the data and CV I send are processed by Mahira Indonesia Development to review this application.",
        consentShort: "Consent to data processing",
        honeypot: "Do not fill in this field",
        fields: {
          fullName: "Full name",
          email: "Email",
          phone: "WhatsApp/phone number",
          city: "City of residence",
          currentStatus: "Current status",
          institution: "Institution or organization",
          fieldOfStudy: "Field of study or expertise",
          motivation: "Why you want to join",
          cv: "CV (PDF)",
          availableFrom: "Available from",
          availabilityDuration: "How long you are available",
          portfolioUrl: "LinkedIn or portfolio link",
          experience: "Relevant experience",
          referralSource: "How you heard about Mahira",
        },
        currentStatuses: {
          student: "Student",
          fresh_graduate: "Fresh graduate",
          professional: "Professional",
          other: "Other",
        },
      },
    },
    account: {
      navLabel: "Account",
      titles: {
        login: "Sign in",
        register: "Create an account",
        "forgot-password": "Forgot password",
        "reset-password": "Set a new password",
        account: "Your account",
      },
      intros: {
        login: "Sign in with the email and password of your account.",
        register: "Create an account with an email and a password. We send a verification link to that email.",
        "forgot-password": "Enter the email of your account. We send a link to reset your password.",
        "reset-password": "Choose a new password for your account.",
        account: "Your account details and basic settings.",
      },
      fields: {
        email: "Email",
        password: "Password",
        passwordConfirm: "Repeat password",
        currentPassword: "Current password",
        newPassword: "New password",
        newPasswordConfirm: "Repeat new password",
        passwordHint: "8 to 72 characters.",
      },
      buttons: {
        login: "Sign in",
        register: "Create account",
        forgotPassword: "Send reset link",
        resetPassword: "Save new password",
        changePassword: "Change password",
        logout: "Sign out",
      },
      links: {
        toRegister: "No account yet? Create an account",
        toLogin: "Already have an account? Sign in",
        toForgotPassword: "Forgot password?",
      },
      privacy: {
        heading: "Data we collect",
        body: "We collect your email address. We use it for your account and for downloading documents that need an account.",
        link: "Read the full privacy policy",
      },
      details: {
        heading: "Account details",
        email: "Email",
        verification: "Email verification",
        verified: "Verified",
        notVerified: "Not verified",
        access: "Access level",
        accessRegistered: "Registered",
        changePasswordHeading: "Change password",
        logoutHeading: "Sign out",
      },
      sessionEnded: {
        title: "Your session has ended",
        body: "Sign in again to see your account.",
        login: "Sign in",
      },
      loading: "Loading your account…",
      statuses: {
        login: {
          invalid: "The email and password do not match, or the email is not verified. Check them and try again.",
          "rate-limited": "Too many attempts. Wait a few minutes and try again.",
          error: "The account service cannot be reached. Please try again in a moment.",
          "signed-out": "You have signed out.",
          "session-ended": "Your session has ended. Sign in again to continue.",
          "link-invalid": "The link is invalid or has expired. Sign in, or ask for a new link with \"Forgot password\".",
          "invalid-input": "Enter a valid email and a password of 8 to 72 characters.",
        },
        register: {
          "check-email":
            "Check your inbox. If that email can be registered, we have sent a verification link; click it to activate the account.",
          "invalid-input": "Enter a valid email and a password of 8 to 72 characters.",
          "password-mismatch": "The password and its repeat do not match.",
          "weak-password": "That password is too weak. Choose one that is harder to guess.",
          "rate-limited": "Too many attempts. Wait a few minutes and try again.",
          error: "The account service cannot be reached. Please try again in a moment.",
        },
        "forgot-password": {
          "check-email": "Check your inbox. If that email has an account, we have sent a link to reset the password.",
          "invalid-input": "Enter a valid email address.",
          "rate-limited": "Too many attempts. Wait a few minutes and try again.",
          error: "The account service cannot be reached. Please try again in a moment.",
          "link-invalid": "The reset link is invalid or has expired. Ask for a new link below.",
        },
        "reset-password": {
          "invalid-input": "The new password must be 8 to 72 characters.",
          "password-mismatch": "The password and its repeat do not match.",
          "weak-password": "That password is too weak. Choose one that is harder to guess.",
          "same-password": "The new password must differ from the old one.",
          error: "The password could not be saved. Try again, or ask for a new link with \"Forgot password\".",
        },
        account: {
          "email-confirmed": "Your email is verified. Your account is active.",
          "password-changed": "Your password has been changed.",
          "invalid-current": "The current password does not match.",
          "invalid-input": "Enter your current password and a new password of 8 to 72 characters.",
          "password-mismatch": "The new password and its repeat do not match.",
          "weak-password": "The new password is too weak. Choose one that is harder to guess.",
          "same-password": "The new password must differ from the old one.",
          error: "The password could not be changed. Please try again in a moment.",
        },
      },
    },
    notFound: {
      title: "Page not found",
      body: "The page you are looking for does not exist or is no longer available.",
      indexLink: "View all publications",
      homeLink: "Go to the homepage",
    },
  },
};

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}
