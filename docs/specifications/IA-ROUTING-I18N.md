# Information Architecture, Routing & Internationalization Specification

**ID:** SPEC-IA-001 · **Status:** Proposed baseline · **Version:** 0.1.0

## 1. Tujuan dan batas

Menetapkan sitemap konseptual, route ownership, locale behavior, URL invariants, dan perilaku perpindahan bahasa. Dokumen ini belum menyatakan struktur URL final sebagai keputusan diterima; ADR-0004 dan ADR-0005 harus disetujui sebelum route publik dimigrasikan atau slug produksi diterbitkan.

## 2. Prinsip

1. Semua route konten publik berada di bawah locale prefix (`/id` atau `/en`) sesuai SRS.
2. URL harus stabil, dapat dibagikan, dan tidak bergantung pada label navigasi yang dapat berubah.
3. Slug bukan primary key. Gunakan immutable internal ID untuk relasi dan operasi.
4. Locale UI dan locale konten harus diketahui secara eksplisit; jangan diam-diam menampilkan konten berbahasa lain seolah-olah terjemahan tersedia.
5. Route akun dan internal tidak masuk sitemap publik dan diberi `noindex`.
6. Filter dan query yang mengubah hasil listing sebaiknya tercermin dalam query string, bukan segmen path kecuali ada kebutuhan SEO yang disetujui.
7. Route admin Payload tidak dicampur dengan route publik; prefix final harus diuji terhadap konfigurasi Payload dan Next.js.

## 3. Sitemap konseptual

### 3.1 Public surface

| Page | Route candidate | Notes |
|---|---|---|
| Home | `/` (Indonesia; DEC-005, DECISIONS §2.7 P6 A) and `/en` (English, since 2026-12-17, DECISIONS §2.31) | Editorial landing page; `/` shows only `locale: id` content and `/en` only `locale: en` content (no fallback). Bare `/id` stays 404. Bare `/en` now answers 200 as the English homepage, which departs from the DEC-005 text ("bare `/en` is 404"); this is recorded as a proposal in DECISIONS §2.31 item 2. `/en` has its own root layout (`app/(site-en)`), so `/en` ↔ `/en/…` is a full document load. The language switcher links `/` ↔ `/en`. |
| Publication index | `/{locale}/publications` | Search, filters, pagination. Filter `type`/`topic`/`year` dan pagination diterapkan di M3-05 (§7; DECISIONS §2.11 P1–P3); search `q` diterapkan di M3-06 (§7; DECISIONS §2.12, ADR-0007). |
| Publication detail | `/{locale}/publications/{slug}` | One localized publication representation. Diterapkan di M3-05: hanya published + `public` di locale itu; selain itu not-found (HTTP 200 + `noindex`, DECISIONS §2.11 amandemen P7 A); PAGE-SPECIFICATIONS §4. |
| Publication type index | `/{locale}/publications/type/{typeSlug}` | Only if taxonomy deserves an indexable landing page. Tidak dibuat di M3-05; diputuskan saat nilai taksonomi final (B-04, M4-05) atau di M3-07 (DECISIONS §2.11 P6 A). |
| Topic detail | `/{locale}/topics/{topicSlug}` | Implement only if user-facing taxonomy requires it. Tidak dibuat di M3-05; sama dengan baris di atas (DECISIONS §2.11 P6 A). |
| Learning Hub index | `/{locale}/learning-hub` | Catalog per tema; wajib saat launch (DEC-014). Diputuskan 2026-11-17 (DECISIONS §2.16 keputusan 7, 10, 11) dan diterapkan di M3-12: route untuk kedua locale (segmen berbahasa Inggris, seperti `publications` dan `about`); katalog suatu locale ada hanya bila ada minimal satu materi yang tampil, selain itu halaman not-found Mahira (HTTP 200 + `noindex` untuk browser, 404 untuk crawler `htmlLimitedBots`) dan tidak ada di navigasi maupun sitemap; CMS mati → 404 dari `proxy.ts`. Menu "Learning Hub" (header locale, header dan footer homepage) tampil hanya bila katalog locale itu ada. PAGE-SPECIFICATIONS §9. **M8-01 (DECISIONS §2.27, menggantikan keberadaan bersyarat untuk menu dan katalog kosong):** menu "Learning Hub" tampil selama CMS hidup; katalog locale tanpa materi menjawab 200 dengan state kosong, `noindex, follow`, tanpa canonical/hreflang dan di luar sitemap (bukan lagi not-found); CMS mati tetap 404. |
| Learning resource detail | `/{locale}/learning-hub/{slug}` | Halaman detail hanya untuk panduan (`guide`); video dan playlist diputar di katalog tanpa halaman detail, toolkit punya halaman detail yang sama sejak M3-13 bila punya minimal satu file ready (DECISIONS §2.16 keputusan 6, 9; §2.17); unduhan lewat `/api/learning-hub/files/{id}/download?locale=` (API-SPECIFICATION §5.3). Slug unik per locale; belum ada riwayat slug, jadi slug materi yang sudah terbit tidak boleh diubah (EDITORIAL-WORKFLOW §9.6). Slug tak dikenal atau materi yang tidak tampil → halaman not-found. |
| About | `/{locale}/about` | Organization-controlled content. Diterapkan di M3-09 (DECISIONS §2.15 keputusan 1, 4, 5): global Payload `about`; halaman suatu locale ada hanya bila versinya published (EN juga butuh kotak staf "Versi EN siap tayang"); selain itu `notFound()` dan tidak ada di navigasi atau sitemap; CMS mati → 404 dari `proxy.ts`. Bukan `/id/tentang`. PAGE-SPECIFICATIONS §11. |
| Events index | `/{locale}/events` | M8-02 (DECISIONS §2.27 permintaan 4; lokal, menunggu push Owner, CI, dan migrasi Owner): route untuk kedua locale (segmen berbahasa Inggris, seperti `publications`); ada selama CMS hidup dan selalu 200 (CMS mati → 404 dari `proxy.ts`); hreflang untuk kedua locale; di sitemap. PAGE-SPECIFICATIONS §12. |
| Event detail | `/{locale}/events/{slug}` | M8-02: hanya acara published yang lolos `isEventVisible` di locale itu (EN juga butuh "Versi EN siap tayang"); selain itu `notFound()`. Slug unik per locale; belum ada riwayat slug, jadi slug yang sudah terbit tidak boleh diubah. Di sitemap. |
| Join index | `/{locale}/join` | M8-03 (DECISIONS §2.27 permintaan 3; lokal, menunggu push Owner, CI, dan migrasi Owner): route untuk kedua locale (segmen berbahasa Inggris, seperti `events`); ada selama CMS hidup dan selalu 200 (CMS mati → 404 dari `proxy.ts`, matcher `/id/join/:path*` dan `/en/join/:path*`); hreflang untuk kedua locale; di sitemap. Tanpa peluang tampil: teks "Belum ada posisi yang dibuka." PAGE-SPECIFICATIONS §13. |
| Join apply | `/{locale}/join/{slug}/apply` | M8-03: hanya peluang published yang lolos `isOpportunityVisible` di locale itu (EN juga "Versi EN siap tayang"); selain itu `notFound()`. `noindex` dan di luar sitemap. Status lewat query: `?status=sent|invalid|closed|error`, `fields=` hanya kunci dikenal. Slug unik per locale; belum ada riwayat slug. |
| Join form endpoint | `POST /api/join/applications` | M8-03: di bawah gerbang CMS `/api/:path*` (CMS mati → 404); menjawab 303 ke halaman apply atau `/{locale}/join`; bukan route halaman. API-SPECIFICATION §4.2. |
| Privacy policy | `/{locale}/privacy` | M4-02; final untuk MVP sejak 2026-12-16 (DEC-020 Accepted untuk MVP, DECISIONS §2.29): halaman statis ID/EN dengan segmen berbahasa Inggris, ada di semua mode gerbang (tanpa CMS dan akun), dapat diindeks, canonical dan hreflang `id`/`en`, di sitemap (SEO-SPECIFICATION §14). Ditautkan dari footer, form registrasi, dan form lamaran. |
| Contact | `/{locale}/contact` | Publish only after contact process is approved. |
| Navigasi header/footer | tanpa route sendiri | M8-01 (DECISIONS §2.27 permintaan 5, 6, 8; `lib/site/navigation.ts`): setiap item membuka halaman, tanpa tautan `#` ke seksi homepage. Publikasi (`/{locale}/publications`) dan Learning Hub (`/{locale}/learning-hub`) tampil selama CMS hidup walau tanpa konten; Tentang / About juga permanen selama CMS hidup (tindak lanjut Owner 2026-12-17, DECISIONS §2.32; sebelumnya hanya bila About locale itu tampil); Header sejak 2026-12-17 (DECISIONS §2.33): Publikasi, Learning Hub, Acara, Tentang (EN: Publications, Learning Hub, Events, About), tanpa Beranda; logo membuka homepage locale halaman (`/` di halaman ID, `/en` di halaman EN, DECISIONS §2.31). CMS mati: menu header kosong. Beranda tetap di footer (urutan footer: Beranda, Publikasi, Learning Hub, Tentang, Acara, Bergabung; `footerNav` mengeluarkan Acara dari item header dan menaruhnya setelah Tentang, jadi Acara muncul sekali). Acara masuk footer sejak M8-02 (`events` di `footerNav` selama CMS hidup); Bergabung masuk footer sejak M8-03 (`join` di `footerNav` setelah `events`, selama CMS hidup, bukan item header). Sejak 2026-12-16 (DECISIONS §2.27 jawaban nomor 2) footer ada juga di semua halaman `/{locale}/…`: daftar dalam locale halaman, Beranda di footer `/{locale}/…` menaut ke `/` (ID) atau `/en` (EN) tanpa `hrefLang` (DECISIONS §2.31); pengalih bahasa tetap di header. Lokal, menunggu push Owner dan CI. |

### 3.2 Account surface

| Page | Route candidate | Access |
|---|---|---|
| Account overview | `/{locale}/account` | Authenticated public user. |
| Profile | `/{locale}/account/profile` | Authenticated public user; own profile only. |
| Library / access | `/{locale}/account/library` | Authenticated public user; only own entitlements. |
| Download history | `/{locale}/account/downloads` | Optional, requires product/privacy approval. |
| Subscription | `/{locale}/account/subscription` | Phase 2; do not expose before subscription model exists. |

Fase (DECISIONS §2.8 Q1 A, 2026-11-12): permukaan akun pra-launch (M5), kecuali Subscription (Phase 2, M7). Halaman akun mana yang masuk area akun minimal M5 diputuskan di M5-02.

**Diputuskan 2026-11-20 (DECISIONS §2.18 keputusan 13; dibangun di M5-02):** halaman akun minimal = `/{locale}/login`, `/{locale}/register`, `/{locale}/forgot-password`, `/{locale}/reset-password`, dan `/{locale}/account` (email, status verifikasi, status akses "Terdaftar", ganti password, keluar), plus route handler `/{locale}/auth/*` (API-SPECIFICATION §4.1). Segmen Inggris di kedua locale. Semuanya `noindex`, tidak masuk sitemap, dan 404 saat akun mati (tanpa `APP_SUPABASE_PUBLISHABLE_KEY` atau `VERCEL_ENV=production`). `GET /{locale}/account` tanpa sesi → 307 ke `/{locale}/login` dari `proxy.ts`. Header memuat satu tautan netral "Akun"/"Account" ke `/{locale}/account` bila akun hidup, tanpa status login. `/account/profile`, `/account/library`, `/account/downloads`, dan `/account/subscription` tidak dibangun di PR-1 (profil: keputusan 8, tanpa tabel aplikasi).

### 3.3 Internal surface

| Page | Route candidate | Access |
|---|---|---|
| Payload admin | `/admin` (candidate) | Payload staff auth and collection access control. |
| Custom staff operations | `/internal/...` (candidate) | Explicit server-side staff authorization. |

No public account session may grant access to `/admin`. No staff cookie may be interpreted as a public-user entitlement.

## 4. Locale behavior

- Supported locales: `id` and `en` (baseline requirement).
- Default locale: `id`. Dijawab Owner 2026-11-10 (DECISIONS §2.4 P4c, ADR-0005 "Still open"): `DEFAULT_LOCALE = "id"` hanya untuk `/` dan `defaultLocale` Payload; tanpa redirect ke locale default dan tanpa fallback konten. Diterapkan di M3-01 (`lib/i18n/locales.ts`).
- Locale detection: may use user preference or `Accept-Language` only for initial routing. Persisted user preference, if introduced, must not override an explicitly requested URL locale.
- Explicit URL locale wins over browser preference.
- Unknown locale: return a controlled not-found or redirect to an approved default; never create an unbounded redirect loop.
  - Diterapkan (M3-01; halaman 404 sejak M3-07, DECISIONS §2.13 keputusan 9): tanpa redirect. URL yang tidak cocok dengan route mana pun (`/foo`, `/id`, `/id/foo`; `/en` bukan lagi salah satunya sejak 2026-12-17, DECISIONS §2.31) → HTTP 404 + `noindex` dengan halaman 404 global Mahira dwibahasa (`app/global-not-found.tsx`; PAGE-SPECIFICATIONS §4), karena URL itu tidak membawa locale yang valid. Locale tidak dikenal pada route yang ada (`/xx/publications`) → `notFound()` dari layout `[locale]`: HTTP 404 + `noindex`, tetapi Next 16.4.4 merender halaman 404 bawaannya (teks Inggris) di sana; celah tercatat (usulan planner PP11).
- Locale switcher: switch to the equivalent translated record only when a valid translation relationship exists. Otherwise, show a clear unavailable state or navigate to the destination locale's index according to approved UX; do not fabricate a slug.
  - Diterapkan di M3-05 (DECISIONS §2.11 P2 A, P8 A): di indeks, switcher ke indeks locale lain tanpa parameter. Di detail, pasangan = record Translation Group yang sama di locale lain yang published + `public` → tautan ke detail pasangan dengan `hrefLang`; tanpa pasangan → `/{locale lain}/publications` dengan `title` "Belum tersedia dalam English" / "Not available in Bahasa Indonesia". Dalam pratinjau draf hanya pasangan yang published dipakai. Logo header di halaman EN → `/en` tanpa `hrefLang` (DECISIONS §2.31; `components/site/site-header.tsx`, `lib/publications/detail-view.ts` `switcherFor`).
- Fallback content: if field-level fallback is chosen, indicate the source language in UI and metadata wherever fallback could mislead. Recommended default: do not silently publish fallback-language body copy as a localized page.
- Date/number formatting: use locale-aware formatting; store timestamps in a timezone-safe canonical format and organization timezone separately if required.

## 5. Slug and URL rules

1. Lowercase, URL-safe slug; normalize whitespace and punctuation deterministically.
2. Store slug per localized content record if linked translations are selected; uniqueness should be scoped deliberately (e.g. locale + route collection), not assumed.
3. Slug change requires a redirect record from old path to new path. Redirects must be locale-aware and loop-checked. Diterapkan di M3-07 (DECISIONS §2.11 P9 A; keputusan Owner 2026-11-15 butir 7): riwayat slug `publication-slugs` (DATA-MODEL §4.8) mencatat setiap slug yang pernah tayang published + `public`. Halaman detail membaca riwayat hanya bila tidak ada record published + `public` dengan URL itu (slug yang tayang selalu menang), lalu `permanentRedirect()` ke `/{locale}/publications/{slug saat ini}` tanpa query string, hanya bila record pemilik kini published + `public` di locale yang sama dan slugnya lain (`lib/publications/slug-redirect.ts` `redirectPath`, jadi tidak ada loop). Rantai A → B → C berakhir di C dalam satu langkah. Record tujuan tidak tayang, `registered`/`subscriber`, locale lain, atau dihapus → halaman not-found tanpa `Location`. Status HTTP (usulan planner PP5, DECISIONS §2.13): user agent di daftar `htmlLimitedBots` (`lib/seo/html-limited-bots.ts`: daftar bawaan Next 16.4.4, misalnya Bingbot, ditambah Googlebot sejak keputusan 8) menerima 308 + `Location`; user agent lain menerima HTTP 200 dengan redirect permanen di payload RSC yang diikuti router browser (tanpa refresh meta, jadi tanpa JavaScript tidak ada pengalihan).
4. Reserved path segments (`admin`, `account`, `api`, `internal`, `topics`, `publications`, `learning-hub`) must not be accepted as conflicting content slugs in their respective route namespace.
5. Do not derive a permanent slug from a mutable title at request time.
6. Use stable IDs for cache tags, relations, and internal links; do not use localized slug as a foreign key.
7. Decide trailing slash policy once and apply consistently to canonical URLs, redirects, sitemap, and links.
8. Query parameters for search/filter should be normalized, bounded, and safe to share. Do not index arbitrary query permutations by default.

## 6. Canonical and hreflang

- Each indexable localized page emits a self-referencing canonical URL.
- Translation equivalents emit reciprocal `hreflang` alternates only when both records are published and genuinely equivalent.
- `x-default` is optional and should point to a neutral locale selector or approved default page.
- **Homepages (2026-12-17, DECISIONS §2.31):** `/` and `/en` each carry a self canonical (`https://mahira.id` and `https://mahira.id/en`) and reciprocal hreflang `id` → `/`, `en` → `/en`, plus `x-default` → `/`. This is the only `x-default` on the site. Both URLs are in the sitemap in every CMS mode. Links to the English homepage from English pages (logo, Home) go to `/en` and carry no `hreflang="id"`; links to `/` from Indonesian pages are unchanged.
- Do not canonicalize EN to ID merely because one translation is missing.
- Draft, preview, account, internal, and non-public states must not be included in public sitemap output.

**Implementasi M3-07 (DEC-021, DECISIONS §2.13 keputusan 1–3; `lib/seo/metadata.ts`):**
- Domain canonical selalu `https://mahira.id` (`metadataBase` di ketiga root layout), juga di Vercel Preview; Preview tetap `noindex` lewat header `X-Robots-Tag` Vercel, `Disallow: /`, dan Vercel Authentication (usulan planner PP9: tanpa meta/header tambahan dari aplikasi).
- Canonical ke dirinya sendiri: `/` → `https://mahira.id`; indeks halaman 1 → `https://mahira.id/{locale}/publications` (tanpa `?page`, juga untuk `?page=1` dan parameter tak dikenal); `?page=n` tanpa filter → URL itu; detail publik → `https://mahira.id/{locale}/publications/{slug}`. URL indeks dengan `q`, filter, atau state `unknown-filter`/`page-not-found`/`error` `noindex, follow` tanpa canonical dan tanpa hreflang. Pratinjau, not-found, redirect slug lama, dan galat detail tanpa canonical.
- hreflang: `/id/publications` ↔ `/en/publications` hanya di halaman 1; detail hanya bila record locale lain di Translation Group published + `public` (kedua arah, self termasuk). Homepage `/` tanpa hreflang (tidak ada padanan EN). Tanpa `x-default` (keputusan 3; baris `x-default` di atas tidak dipakai).
- Tidak ada fallback locale: judul, deskripsi, dan gambar Open Graph hanya dari record locale route.
- **Implementasi M3-09 (DECISIONS §2.15 keputusan 8):** `/{locale}/about` memakai canonical `https://mahira.id/{locale}/about` ke dirinya sendiri; hreflang `id`/`en` timbal balik hanya bila kedua locale tampil (published, field wajib terisi, EN juga "Versi EN siap tayang"); tanpa fallback locale untuk isi, judul SEO, dan deskripsi; pratinjau `noindex, nofollow` tanpa canonical.

## 7. Search and taxonomy URL state

Recommended query contract for publication listing:

`?q=...&type=...&topic=...&year=...&page=...&sort=...`

- All parameters optional; invalid values normalize or return a safe validation response.
- Search is initially scoped to active locale (SRS recommendation); cross-language search remains an open product decision.
- Pagination is deterministic, with stable sort tie-breaker (e.g. published date then ID).
- Shareable filters are preserved by links; transient input keystrokes need not update URL until committed.
- Define maximum page size and maximum query length in API specification.

Subset yang diterapkan di M3-05 dan M3-06 (DECISIONS §2.11 P1–P4, §2.12 P3, P4, P8; `lib/publications/index-params.ts`):
- `?q=<teks>&type=<slug>&topic=<slug>&year=<yyyy>&page=<n>`, ditulis dalam urutan itu (`q` sejak M3-06, DECISIONS §2.12 P3); slug term sama di ID dan EN. `q` dinormalisasi (NFKC, spasi dirapikan, maksimal 100 code point) dan dicari hanya di locale route. Tidak ada parameter `sort` (M3-06 P4): urutan = relevansi bila ada `q`, selain itu urutan M3-05; `sort` di URL diabaikan seperti parameter lain.
- Satu nilai per parameter (nilai pertama bila berulang); nilai kosong = tidak ada; parameter lain diabaikan; `page` dihilangkan untuk halaman 1. `page` harus `^[1-9][0-9]{0,5}$`.
- Nilai filter tak dikenal → state "filter tidak dikenal"; `page` tidak valid atau lewat halaman terakhir → state "halaman tidak ada". Keduanya HTTP 200 + `noindex, follow`, seperti setiap URL dengan filter berisi (DEC-021).
- 12 per halaman; urutan stabil: `publishedAt` terbaru, lalu tanpa tanggal menurut `createdAt` terbaru, pemecah seri `id` terbaru.
- Pencarian dan filter terbatas pada locale route.
- **M8-01 (DECISIONS §2.27; branch lokal `feat/prelaunch-ui-refresh`, menunggu push Owner dan CI):** parameter tampilan `view`: hanya nilai persis `grid` dibaca; nilai lain diabaikan seperti parameter tak dikenal. `view` bukan filter (tidak membuat `noindex`, tidak dihitung `hasFilter`) dan ditulis terakhir: `?q=…&type=…&topic=…&year=…&page=…&view=grid`. Canonical selalu URL daftar tanpa `view`.

## 8. Sitemap and robots route ownership

- Public sitemap includes published, indexable content only, per locale.
- Include alternates when translations exist.
- Exclude account/admin/internal/preview/auth callback/utility endpoints.
- `robots.ts` must not be treated as an authorization control. Private endpoints and files remain protected server-side.
- `robots.txt` disallow rules are not a substitute for `noindex` or access control.

**Implementasi M3-07 (DEC-021, DECISIONS §2.13 keputusan 4, 10):**
- `app/sitemap.ts` (`/sitemap.xml`) membaca lewat lapisan baca publik (`getSitemapPublications`: anonim, published + `public`, `draft: false`, `fallbackLocale: false`). CMS mati (Production saat ini): statis, hanya `https://mahira.id/`. CMS hidup: saat request (`connection()`, tanpa `"use cache"`, jadi tanpa cache tag dan revalidasi; publish/unpublish terlihat pada request berikutnya, usulan planner PP6): `/`, `/id/publications`, `/en/publications`, dan setiap detail published + `public` kedua locale dengan `lastmod` = `updatedAt` versi tayang. Gagal baca melempar `PublicationReadError` (respons galat Next, HTTP 500; belum dites otomatis), log `[sitemap]` hanya nama galat. Tanpa entri halaman indeks `?page=n`, tanpa route jenis/topik (keputusan 10, §2.11 P6 A), dan tanpa `xhtml:link` alternates di sitemap (hreflang ada di HTML halaman; butir "Include alternates" di atas belum diterapkan, usulan untuk ditinjau bila dibutuhkan).
- `app/robots.ts`: Production (`VERCEL_ENV=production`) → `User-Agent: *`, `Allow: /`, `Sitemap: https://mahira.id/sitemap.xml`; deployment lain (Preview, lokal) → `Disallow: /` tanpa Sitemap. Dirender statis saat build (`VERCEL_ENV` tetap per build Vercel).
- `proxy.ts` tidak berubah: `/sitemap.xml`, `/robots.txt`, dan `/og/*` tidak ada di matcher-nya, jadi gerbang CMS 404 untuk `/admin`, `/api`, `/{locale}/publications` tetap sama.
- **Implementasi M3-09:** `app/sitemap.ts` menambahkan `https://mahira.id/{locale}/about` untuk setiap locale yang About-nya tampil (`getPublicAboutLocales`, dibaca saat request; `lastmod` dari `updatedAt`); tanpa entri bila About belum published, dan `/en/about` tidak pernah masuk tanpa EN siap tayang. `proxy.ts` berubah sejak M3-09: matcher mendapat `/id/about/:path*` dan `/en/about/:path*` (CMS mati → 404 + `noindex` + `no-store`, sama dengan halaman publikasi); `/sitemap.xml`, `/robots.txt`, dan `/og/*` tetap di luar matcher.

## 9. Acceptance criteria

- Direct request to `/id/...` and `/en/...` renders the requested locale or a defined unavailable state.
- Language switching resolves to the linked translated record, not a guessed slug.
- Published translated pages emit reciprocal hreflang; missing translations do not create false alternates.
- Canonical URL matches normalized locale route.
- Account/admin pages are excluded from sitemap and carry `noindex`.
- Search/filter state survives refresh and can be shared.
- Slug updates create validated redirects and do not break internal references.

## 10. Open decisions

| ID | Decision | Needed before |
|---|---|---|
| IA-01 | Default locale — dijawab Owner 2026-11-10: `id`, hanya untuk `/` dan Payload (DECISIONS §2.4 P4c; §4) | Routing implementation |
| IA-02 | Linked records vs field localization | Content schema |
| IA-03 | Locale fallback behavior | UX and CMS implementation |
| IA-04 | Topic public index strategy (Desk out of scope, DEC-003) — M3-05: hanya filter query `topic` di indeks; route topik dan jenis ditunda (DECISIONS §2.11 P6 A); M3-07 juga tanpa route jenis/topik sampai taksonomi final (B-04; DECISIONS §2.13 keputusan 10) | Sitemap and taxonomy routes |
| IA-05 | Search locale scope | Search implementation |
| IA-06 | Slug uniqueness and redirect retention — keunikan per locale terbukti (DEC-005); redirect slug lama diterapkan di M3-07 (DECISIONS §2.11 P9 A, §5 aturan 3): slug lama disimpan sampai diterbitkan record lain atau record dihapus. Aturan retired untuk konten produksi tetap terbuka (ADR-0005) | Migration and route implementation |
