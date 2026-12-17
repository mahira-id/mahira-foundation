import type { Locale } from "@/lib/i18n/locales";

/*
 * Static homepage copy (DECISIONS §2.7 P2 A): approved configuration, not CMS
 * data. Publications and Learning Hub cards come from
 * lib/cms/public-content.ts. `id` is the approved copy of `/`; `en` is the
 * copy of `/en` (Owner 2026-12-17 request 5): a translation of the
 * Indonesian text with no new claim, pending the Owner's review.
 */
export type AccessLevel = "public" | "registered" | "subscriber";
export type CoverTone = "blue" | "ink" | "green" | "silver";

export type Principle = { index: string; title: string; description: string };

export type HomeCopy = {
  hero: {
    eyebrow: string;
    /** The H1 in three parts; the middle one is set in silver. */
    title: { before: string; highlight: string; after: string };
    lead: string;
    exploreCta: string;
    aboutCta: string;
    strap: string;
  };
  /** The hero cover (components/home/hero-cover.tsx). */
  cover: { stackLabel: string; placeholderType: string; placeholderTopic: string; latest: string };
  publications: {
    label: string;
    title: string;
    description: string;
    allLink: string;
    /** "Lihat semua {type}" under a tab; `{type}` is the Publication Type name. */
    typeLink: string;
    tabsLabel: string;
    loading: string;
    empty: string;
    error: string;
  };
  about: {
    label: string;
    title: string;
    paragraphs: string[];
    exploreCta: string;
    moreLink: string;
    principlesTitle: string;
    principles: Principle[];
  };
  start: { label: string; title: string; lead: string; exploreCta: string; aboutCta: string };
};

export const homeCopy: Record<Locale, HomeCopy> = {
  id: {
    hero: {
      eyebrow: "Mahira Indonesia Development",
      title: { before: "Riset untuk ", highlight: "Indonesia", after: " yang lebih adil." },
      lead:
        "Kami menghubungkan riset, analisis kebijakan, dan pembelajaran untuk memahami persoalan pembangunan — dan mendorong perubahan yang berbasis bukti.",
      exploreCta: "Jelajahi publikasi",
      aboutCta: "Tentang Mahira",
      strap: "Riset · Kebijakan · Pembelajaran",
    },
    cover: {
      stackLabel: "Mahira · Publikasi",
      placeholderType: "Publikasi",
      placeholderTopic: "Riset · Kebijakan · Pembelajaran",
      latest: "Publikasi terbaru",
    },
    publications: {
      label: "Publikasi",
      title: "Riset yang sedang menjadi perhatian.",
      description: "Publikasi yang menghubungkan temuan riset dengan pilihan kebijakan yang dapat diuji dan didiskusikan.",
      allLink: "Lihat semua publikasi",
      typeLink: "Lihat semua {type}",
      tabsLabel: "Jenis publikasi",
      loading: "Memuat publikasi…",
      empty: "Belum ada publikasi yang terbit. Publikasi akan tampil di sini setelah diterbitkan.",
      error: "Publikasi belum dapat dimuat. Coba muat ulang halaman beberapa saat lagi.",
    },
    about: {
      label: "Tentang",
      title: "Pengetahuan yang baik lahir dari pertanyaan yang tepat.",
      paragraphs: [
        "Mahira Indonesia Development adalah ruang bagi riset, analisis kebijakan, dan pembelajaran yang menghubungkan bukti dengan praktik. Kami bekerja bersama peneliti, praktisi, dan komunitas untuk menghasilkan pengetahuan yang dapat digunakan publik.",
        "Fokus kami adalah memperluas akses pada pengetahuan yang jernih, terstruktur, dan relevan dengan persoalan pembangunan Indonesia.",
      ],
      exploreCta: "Jelajahi publikasi",
      moreLink: "Selengkapnya tentang Mahira",
      principlesTitle: "Prinsip kerja",
      principles: [
        {
          index: "01",
          title: "Berbasis bukti",
          description: "Setiap publikasi berangkat dari pertanyaan dan data yang dapat diperiksa.",
        },
        {
          index: "02",
          title: "Terbuka untuk dibaca",
          description: "Judul, ringkasan, dan metadata publikasi yang terbit dapat dibaca siapa saja.",
        },
        {
          index: "03",
          title: "Dibangun bersama",
          description: "Riset dan pembelajaran tumbuh melalui percakapan dengan praktisi, akademisi, dan komunitas.",
        },
      ],
    },
    start: {
      label: "Mulai dari sini",
      title: "Dari riset ke perubahan.",
      lead: "Temukan publikasi terbaru atau kenali cara kami bekerja.",
      exploreCta: "Jelajahi publikasi",
      aboutCta: "Tentang Mahira",
    },
  },
  en: {
    hero: {
      eyebrow: "Mahira Indonesia Development",
      title: { before: "Research for a fairer ", highlight: "Indonesia", after: "." },
      lead:
        "We connect research, policy analysis and learning to understand development challenges — and to drive evidence-based change.",
      exploreCta: "Explore publications",
      aboutCta: "About Mahira",
      strap: "Research · Policy · Learning",
    },
    cover: {
      stackLabel: "Mahira · Publications",
      placeholderType: "Publication",
      placeholderTopic: "Research · Policy · Learning",
      latest: "Latest publication",
    },
    publications: {
      label: "Publications",
      title: "Research in focus.",
      description: "Publications that connect research findings with policy options that can be tested and discussed.",
      allLink: "See all publications",
      typeLink: "See all {type}",
      tabsLabel: "Publication types",
      loading: "Loading publications…",
      empty: "No publications have been published in English yet. They will appear here once they are published.",
      error: "Publications could not be loaded. Please reload the page in a moment.",
    },
    about: {
      label: "About",
      title: "Good knowledge starts with the right questions.",
      paragraphs: [
        "Mahira Indonesia Development is a space for research, policy analysis and learning that connects evidence with practice. We work with researchers, practitioners and communities to produce knowledge the public can use.",
        "Our focus is to widen access to knowledge that is clear, well structured and relevant to Indonesia's development challenges.",
      ],
      exploreCta: "Explore publications",
      moreLink: "More about Mahira",
      principlesTitle: "How we work",
      principles: [
        {
          index: "01",
          title: "Evidence-based",
          description: "Every publication starts from questions and data that can be checked.",
        },
        {
          index: "02",
          title: "Open to read",
          description: "Anyone can read the title, summary and metadata of a published publication.",
        },
        {
          index: "03",
          title: "Built together",
          description: "Research and learning grow through conversations with practitioners, academics and communities.",
        },
      ],
    },
    start: {
      label: "Start here",
      title: "From research to change.",
      lead: "Find the latest publications or learn how we work.",
      exploreCta: "Explore publications",
      aboutCta: "About Mahira",
    },
  },
};
