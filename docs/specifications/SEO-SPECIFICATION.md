# SEO & Search Engine Presentation Specification

**ID:** SPEC-SEO-001 · **Status:** Proposed baseline · **Version:** 0.1.0

## 1. Objective

Menjadikan publikasi mudah ditemukan dan dibagikan tanpa membuka aset/file yang seharusnya privat. Implementasi harus menjaga perbedaan antara halaman metadata publik dan file gated.

## 2. Indexability policy

| Surface | Indexing policy | Reason |
|---|---|---|
| Public homepage/about | Index | Public organization information. |
| Published publication detail | Index by default | Public metadata and abstract. |
| Public publication index | Index | Discovery page. |
| Taxonomy landing pages | Index only when useful, non-thin and curated | Avoid empty/duplicative archives. |
| Search result pages | Usually noindex for arbitrary query permutations | Avoid low-value URL explosion. |
| Account/admin/internal | Noindex | Private/service surface; still require auth. |
| Draft/preview | Noindex and access-protected | Must never be public. |
| Private asset object | No public indexing and no public access | Storage policy is the real protection. |

`robots.txt` is not access control. A noindex directive is not a substitute for authentication. Never put secrets or private file URLs in sitemap/metadata.

## 3. Metadata templates

### Homepage
- Title: approved organization name + concise purpose descriptor.
- Description: approved mission/value proposition; avoid unverified claims.
- Canonical: localized homepage.
- OG: organization-approved brand image.

### Publication detail
- Title: publication title + organization name, subject to sensible length.
- Description: editorially approved summary, not truncated arbitrary body text.
- Canonical: self URL of the locale record.
- OG image: approved cover or generated brand template using public assets only.
- Author/date/type: use actual verified metadata.

### Topic/type page
- Title and description must explain the collection, not duplicate a generic template.
- Index only if it contains enough useful, curated content.

### Learning resource
- Diterapkan di M3-12 (§13): katalog dan panduan punya metadata; video dan playlist tidak punya halaman sendiri; toolkit punya halaman detail seperti panduan (M3-13, DECISIONS §2.17).
- Title, description, thumbnail, format/provider, and dates where relevant.
- Do not claim course accreditation or learning outcomes without source.

## 4. Canonical, hreflang, redirects

Follow `IA-ROUTING-I18N.md`: canonical self URL per locale, reciprocal hreflang for published equivalent records only, explicit slug redirect mapping, and no false language alternate. Old routes should issue a single-hop permanent redirect where possible; avoid chains and loops.

## 5. Structured data

Evaluate schema.org types based on actual content characteristics and supported properties, for example `Organization`, `WebSite`, `BreadcrumbList`, and a suitable `Report`/`ScholarlyArticle`/`CreativeWork` type where justified. Do not force a schema type just to obtain a rich result. JSON-LD must match visible page content, must not include invented ratings/reviews, and must not expose private asset URLs. Validate using current search-engine tools/documentation at release time.

## 6. Paywalled/gated content

- Public metadata and summary remain visible as permitted by PRD.
- Do not place subscriber-only full text in HTML source, hidden DOM, JSON payload, hydration data, or public API response.
- Distinguish preview/abstract from full restricted content.
- Follow current Google guidance for paywalled content and `isAccessibleForFree`/`hasPart` only where it truly matches the page and implementation. Verify current syntax and eligibility before launch; do not treat structured data as a method to bypass access policy.
- PDF files are not made private by hiding the download button. Storage must enforce private access.

## 7. Sitemap

- Generate from published, indexable records only.
- Include localized URLs and alternate links only for real translations.
- Update after publication, unpublish, withdrawal, and slug change.
- Exclude noindex, account, admin, search parameter variants, previews, and private assets.
- Split sitemaps when scale/limits require; monitor generation errors.

## 8. Performance and technical SEO

- Server-render meaningful content and metadata for indexable public routes.
- Optimize image dimensions/formats and provide width/height or aspect ratio to limit layout shift.
- Font loading should limit layout shift and support Indonesian/English glyph coverage.
- Use descriptive link text, semantic headings, accessible alt text, and crawlable internal links.
- Handle 404, 410/withdrawn (if chosen), 301/308 redirects, and canonical consistently.
- Add analytics only after privacy/consent decision; do not block primary rendering on optional analytics.

## 9. Measurement

Define events and dashboards only after analytics/privacy decisions. Possible metrics: index coverage, organic landing sessions, publication detail engagement, search-to-detail conversion, PDF download authorization success/deny, and locale usage. Metrics must not be fabricated or shown as organization facts without a source and definition.

## 10. Launch acceptance

- Rendered HTML contains correct locale metadata.
- Canonical and hreflang match IA rules.
- No gated body or private asset URL appears in page source/network payload.
- Sitemap contains only published indexable pages.
- Account/admin/preview surfaces are noindex and authenticated.
- Broken redirects, 404s, duplicate titles, empty descriptions, and invalid JSON-LD are checked.
- Paywall markup is reviewed against current search guidance at release time.

## 11. Implementasi M3-07 (2026-11-15)

Keputusan Owner M3-07 (DECISIONS §2.13 keputusan 1–6, 10) diterapkan di branch `feat/m3-07-seo`; rincian per halaman di PAGE-SPECIFICATIONS §2–§4, aturan URL di IA-ROUTING-I18N §6 dan §8, uji di TEST-PLAN §12.2 (SEU, SE, G9).

- **§2, §3:** homepage, indeks, dan detail publik dapat diindeks dengan canonical `https://mahira.id/...` ke dirinya sendiri; URL indeks dengan `q`/filter dan state tidak valid `noindex, follow` tanpa canonical; pratinjau `noindex, nofollow`. `<title>` detail = judul + " — Mahira Indonesia Development" (template layout). Open Graph + Twitter per halaman; gambar = cover yang disetujui atau gambar tipografis merek (`/og/...`, aset publik saja: logo, Hanken Grotesk, judul record published + `public`).
- **§4:** hreflang timbal balik hanya untuk pasangan published + `public`, tanpa x-default; redirect slug lama satu hop (DECISIONS §2.11 P9 A).
- **§5:** tanpa structured data/JSON-LD di M3-07 (keputusan 6; PUB-OQ-39 tetap terbuka).
- **§7:** sitemap dari record published + `public` saja, dibaca saat request (publish, unpublish, dan ganti slug terlihat pada request berikutnya); tanpa varian query dan pratinjau. Belum: `xhtml:link` alternates di sitemap (hreflang ada di HTML halaman) dan pemecahan sitemap; ditinjau bila jumlah URL atau kebutuhan crawler menuntut.
- **Domain dan Preview:** canonical selalu `https://mahira.id` (keputusan 1); Preview `noindex` lewat header Vercel, `robots.txt` `Disallow: /`, dan Vercel Authentication. `robots.txt` Production `Allow: /` + `Sitemap: https://mahira.id/sitemap.xml` (keputusan 4).

## 12. Implementasi M3-09 (2026-11-17)

Keputusan Owner M3-09 (DECISIONS §2.15 keputusan 8) diterapkan di branch `feat/m3-09-about-tokens`; halaman di PAGE-SPECIFICATIONS §11, aturan URL di IA-ROUTING-I18N §3.1, §6, §8, uji di TEST-PLAN §12.2 (AB2, AB3, AB8, AB9, ABU7, G5.5, G5.6).
- **§2, §3:** `/{locale}/about` dapat diindeks bila ada (published). `<title>` absolut = judul SEO, deskripsi = deskripsi SEO (keduanya field wajib global `about`, berlokalisasi, tanpa fallback); canonical `https://mahira.id/{locale}/about`; hreflang `id`/`en` hanya bila kedua locale tampil; Open Graph `website` dengan gambar `/og/site` dan `og:locale` `id_ID`/`en_GB`; Twitter card seperti halaman lain. Pratinjau draf: `noindex, nofollow`, tanpa canonical.
- **§7:** sitemap memuat `/id/about` dan/atau `/en/about` hanya selama About locale itu tampil; dibaca saat request sehingga publish dan unpublish terlihat pada request berikutnya.
- **CMS mati:** `/id/about` dan `/en/about` 404 + `noindex` (gerbang `proxy.ts`); Production tetap demikian sampai M4.
- **§5:** tanpa structured data/JSON-LD (keputusan M3-07 6 tetap).
- Teks HTML tidak memuat `enReady` atau `_status` (AB9).

## 13. Implementasi M3-12 (2026-11-17)

Keputusan Owner M3-11/M3-12 (DECISIONS §2.16 keputusan 13) diterapkan di branch `feat/m3-11-12-learning-hub`; halaman di PAGE-SPECIFICATIONS §9, route di IA-ROUTING-I18N §3.1, uji di TEST-PLAN §12.2 (LH2, LH3, LH8, LH9, LHU7, G5.7–G5.10, G6.5).
- **§2, §3 (katalog `/{locale}/learning-hub`):** dapat diindeks selama katalog locale itu ada. `<title>` absolut = judul SEO global `learning-hub` bila terbit, selain itu H1 dengan templat nama situs; deskripsi = deskripsi SEO, selain itu paragraf pertama pengantar (global kosong → tanpa deskripsi; agen tidak menulis teks). Canonical `https://mahira.id/{locale}/learning-hub`; hreflang `id`/`en` hanya bila kedua katalog ada; Open Graph `website` dengan gambar `/og/site`.
- **§2, §3 (panduan `/{locale}/learning-hub/{slug}`):** `<title>` = judul panduan dengan templat nama situs, deskripsi = ringkasan, canonical ke dirinya sendiri, hreflang hanya bila panduan tampil di kedua locale (slug boleh berbeda per locale), Open Graph `article` dengan `/og/site`. Pratinjau draf: `noindex, nofollow`, tanpa canonical.
- **Video dan playlist tidak punya URL sendiri**; mereka tidak masuk sitemap dan tidak punya metadata halaman. Toolkit punya URL `/{locale}/learning-hub/{slug}` dan metadata seperti panduan (canonical, hreflang bila kedua locale tampil, OG `/og/site`, tanpa JSON-LD; M3-13). Route unduhan `/api/learning-hub/files/{id}/download` bukan halaman: selalu `X-Robots-Tag: noindex` + `no-store` dan tidak ada di sitemap.
- **§7:** sitemap memuat katalog tiap locale yang ada dan setiap panduan dan toolkit yang tampil, dengan `lastmod`; tidak memuat draf, video, playlist, atau file PDF (tidak ada URL `/api/learning-hub/files/...` dan tidak ada `.pdf` di sitemap; TKUI4). Dibaca saat request, jadi publish dan unpublish terlihat pada request berikutnya.
- **CMS mati:** kedua route 404 + `noindex` (gerbang `proxy.ts`, matcher 8 entri); Production tetap demikian sampai M4.
- **§5:** tanpa structured data/JSON-LD, termasuk `VideoObject` (konsisten dengan PUB-OQ-39 dan keputusan M3-07 6).
- **Privasi (untuk M4-02):** thumbnail video dimuat dari `i.ytimg.com` dan iframe dari `youtube-nocookie.com` hanya setelah klik; kebijakan privasi harus menyebut YouTube/Google (IP terlihat, tanpa cookie sebelum klik).
- Teks HTML tidak memuat `enReady`, `_status`, atau field staf lain (LH11).

## 14. Halaman privasi (2026-12-16, DECISIONS §2.29)

- **§2, §3:** `/{locale}/privacy` dapat diindeks sejak DEC-020 Accepted untuk MVP (sebelumnya draf `noindex, follow` di luar sitemap, M4-02). `<title>` = "Kebijakan privasi" / "Privacy policy" dengan templat nama situs; deskripsi dari teks halaman; canonical `https://mahira.id/{locale}/privacy` ke dirinya sendiri; hreflang `id`/`en` timbal balik (halaman statis selalu ada di kedua locale); Open Graph `website` dengan `/og/site` (`privacyMetadata` di `lib/seo/metadata.ts`).
- **§7:** sitemap memuat `https://mahira.id/id/privacy` dan `https://mahira.id/en/privacy` dengan `lastmod` tanggal teks (`PRIVACY_LAST_UPDATED`), sebagai entri terakhir, di mode CMS hidup dan mati (`privacySitemapEntries` di `app/sitemap.ts`).
- **Tes:** PRU9 (unit), G9.3 dan G14 (build-matrix), S2 dan S3 (smoke, juga ke Production).

## 15. Homepage English dan hreflang homepage (2026-12-17, DECISIONS §2.31)

- **§2, §3:** `/en` dapat diindeks. `<title>` dan deskripsi English dari `HOME_TEXT.en` di `lib/seo/site.ts` (teks menunggu tinjauan Owner); `<html lang="en">`; Open Graph `website` dengan `og:locale` `en_GB` dan gambar English `/og/site/en` (`app/og/site/en/route.tsx`, teks dari `homeCopy.en`; `homeMetadata` di `lib/seo/metadata.ts`). `/` memakai `/og/site` (Indonesia) dan tidak berubah. Halaman English lain (About, Learning Hub, Events, Join) masih memakai `/og/site`; Owner dapat meminta gambar English untuk halaman itu.
- **§4:** keputusan "tanpa x-default dan tanpa hreflang di homepage" (§11, DECISIONS §2.13 keputusan 3) diganti untuk dua homepage ini: canonical ke diri sendiri (`https://mahira.id` dan `https://mahira.id/en`), hreflang `id` → `/`, `en` → `/en`, `x-default` → `/`. Ini satu-satunya `x-default`; halaman lain tidak berubah. Hreflang homepage selalu timbal balik karena kedua halaman statis ada di mode CMS hidup dan mati.
- **§7:** sitemap memuat `https://mahira.id/` dan `https://mahira.id/en` di semua mode (`app/sitemap.ts`).
- **§8:** header memakai logo landscape SVG; homepage tidak lagi memuat blok Bidang kerja (satu query DB lebih sedikit di `/`).
- **Tes:** HEN1–HEN6 dan SEU/`seo.test.ts` (unit, lulus); SE4, SE5, dan G1.en, G1.id, G7.en, G9.3, G14.4 diperbarui tetapi belum dijalankan (TEST-PLAN §12). Owner perlu memeriksa `view-source` `/` dan `/en` (canonical, tiga tautan alternate) dan `sitemap.xml` di Preview dan Production.