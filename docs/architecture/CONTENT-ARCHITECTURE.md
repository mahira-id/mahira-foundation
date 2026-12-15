# Content Architecture

> **DEC-003 (Accepted 2026-11-08):** MVP memakai dua sumbu taksonomi: Publication Type (tepat satu, wajib) dan Topic (satu atau lebih, berurutan; yang pertama primer; label publik ID "Bidang Kerja"). Desk, Tag, dan Category tidak ada di MVP. Baris dan relasi Desk/Tag di dokumen ini hanya histori; jangan diimplementasikan. Nilai taksonomi tetap Open.

**Status:** Proposed domain model; taxonomy awaits editorial approval  
**Owner:** Editorial Lead (TBD)  
**Related:** PRD §2, §5–§6; PDD §7–§8; SRS §5–§8; DEC-003, DEC-004, DEC-014, DEC-015

## 1. Purpose

Menetapkan bagaimana Mahira mengelompokkan, menghubungkan, menerjemahkan, menerbitkan, dan mendistribusikan konten. Dokumen ini mendefinisikan konsep editorial; tipe dan field database final berada di `DATA-MODEL.md`.

## 2. Core content domains

| Concept | Definition | Example | Proposed relation |
|---|---|---|---|
| Publication | Karya utama berbasis riset/analisis yang diterbitkan organisasi. | Research report, policy brief. | Has authors, type, desk/topic, assets, translation group. |
| Publication Type | Format/genre editorial. | Report, policy brief, working paper, commentary. | One type per publication initially; revisit if multiple classification needed. |
| Research Desk | Area kerja/program riset organisasi yang mengelompokkan portofolio isu. | Economy & Development. | Many publications may belong to one or more desks; final cardinality TBD. |
| Topic | Isu/subjek spesifik untuk discovery lintas desk/type. | Food security, fiscal policy. | Many-to-many with publications proposed. |
| Tag | Label granular dan fleksibel untuk pencarian/editorial curation. | APBN, regional policy. | Many-to-many; optional and controlled. |
| Author | Person credited as author/editor/contributor. | Named researcher. | Many-to-many with publications; role/sequence on relation. |
| Publication Asset | File or resource attached to publication. | Cover, PDF, appendix, dataset. | Many assets per publication; individual access classification proposed. |
| Learning Resource | Educational item in Learning Hub. Cakupan launch (DEC-014; DECISIONS §2.8 Q2 A): video/playlist YouTube yang di-embed, panduan, dan toolkit yang dapat diunduh publik, dikelompokkan per tema. | Video, playlist, guide, downloadable toolkit. | Diputuskan 2026-11-17 (DECISIONS §2.16), diterapkan M3-11/M3-12: koleksi Payload `learning-resources`, empat jenis (`video`, `playlist`, `guide`, `toolkit`), satu record per materi dengan field berlokalisasi ID/EN (fallback mati; berbeda dari model publikasi DEC-004), satu tema utama = Topic aktif ("Bidang kerja"), tanpa relasi ke publikasi. Teks katalog di global `learning-hub`. Toolkit (M3-13, DECISIONS §2.17): satu atau lebih file PDF berurutan di koleksi `toolkit-files` (label ID/EN, "Bahasa dokumen", satu daftar untuk ID dan EN), tampil hanya dengan minimal satu file ready, unduhan hanya di halaman detail. DATA-MODEL §4.5. |
| Static Page | Institutional information page. | About, contact, policy. | Localized and published through CMS. Diterapkan untuk About (M3-09, DECISIONS §2.15): global Payload `about` (DATA-MODEL §4.6.1), field berlokalisasi ID/EN tanpa fallback, draf → publish, struktur tetap (hero, seksi, daftar, kutipan, SEO) tanpa rich-text; halaman suatu locale ada hanya bila versinya published (EN juga "Versi EN siap tayang"). Halaman statis lain (contact, policy) belum ada. |
| Event | Event information, if approved in scope. | Seminar or webinar. | Pasca-launch (M6, DECISIONS §2.8 Q3 A). |

## 3. Taxonomy rules

### 3.1 Do not collapse different concepts

- **Desk** is an organizational/research portfolio grouping.
- **Topic** is a subject classification that may cross desks.
- **Publication Type** describes the editorial form or genre, not its subject.
- **Tag** is a lightweight additional descriptor and must not replace the controlled taxonomy.
- **Category** should not be introduced as a generic catch-all until a concrete use case and distinction from Desk/Topic/Type are documented.

### 3.2 Proposed relationship model

- Publication ↔ Author: many-to-many through a relation carrying author order and contribution role.
- Publication ↔ Topic: many-to-many.
- Publication → Publication Type: many-to-one initially.
- Publication ↔ Desk: many-to-many if cross-desk work is a real editorial case; otherwise many-to-one. Confirm with sample records.
- Publication ↔ Tag: many-to-many, optional.
- Publication → Publication Asset: one-to-many.
- Publication ↔ Translation group: links language variants according to DEC-004.
- Learning Resource → Topic: many-to-one, wajib. "Tema" katalog Learning Hub adalah Topic ("Bidang kerja") yang ada, satu tema utama per materi, hanya Topic aktif (DECISIONS §2.16 keputusan 4; DEC-003 tidak berubah). Tanpa relasi ke Desk dan tanpa relasi ke Publication di M3 (keputusan 14).

## 4. Proposed content lifecycle

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> InReview: Submit for review
  InReview --> ChangesRequested: Reviewer requests changes
  ChangesRequested --> Draft: Editor revises
  InReview --> Approved: Approve
  Approved --> Scheduled: Schedule (optional)
  Approved --> Published: Publish
  Scheduled --> Published: Scheduled time
  Published --> Unpublished: Unpublish
  Published --> Archived: Archive
  Unpublished --> Draft: Reopen
  Archived --> [*]
```

This is a proposed workflow. PRD D-05 is open; confirm whether review and scheduled publishing are required. A CMS status must not be conflated with access level or translation completeness.

## 5. Publication minimum content contract

A publication should not be publishable until required values are available for its locale. Proposed minimum:

- Title.
- Locale and translation identity/group (per selected model).
- Stable slug.
- Publication type.
- Short summary/abstract.
- At least one credited author or an explicitly approved institutional author.
- Published date (and optionally updated date).
- At least one relevant desk/topic according to final taxonomy.
- Access level.
- Public metadata visibility setting (default public).
- At least one asset or external destination if download is a promised action.
- SEO title/description or deterministic fallback from approved fields.
- Rights/credit information for assets where applicable.

Required word counts, abstract limits, citation style, DOI/ISBN fields, and license fields must be set by Editorial Lead; they are not defined by current baseline.

## 6. Asset classification

| Kind | Example | Typical visibility |
|---|---|---|
| Cover image | Cover artwork | Public |
| Preview/excerpt | Sample pages or executive summary PDF | Public or registered; editorial decision |
| Full publication | Complete report PDF | Follows publication access by default |
| Appendix | Supplemental document | May differ; explicit asset-level rule required |
| Dataset | CSV/XLSX/ZIP | Often restricted or public per license/policy |
| Supporting link | External source/resource | External access policy; never assume protected by Mahira |

An asset must have title/label, kind, MIME type, size, storage provider/bucket reference, opaque object key, checksum if feasible, locale where relevant, access classification, upload status, and rights metadata. Private object key must never appear in public page data.

## 7. Translation and editorial completeness

Track translation relationship and status explicitly. Proposed statuses: `not_started`, `in_progress`, `in_review`, `published`, `not_required`. Do not infer translation availability from a non-empty field alone. A translation can be published independently only if editorial policy approves.

Translation requirements:

- Preserve semantic equivalence where the content is a translation; mark adaptation where material changes.
- Each locale has reviewed title, summary, body, slug, SEO metadata, and assets as applicable.
- Locale switch maps to matching translation when available; otherwise a defined fallback destination/message is used.
- Hreflang/canonical must reflect published equivalents only.

## 8. Editorial ownership and quality

Each content type must have an owner, authoring role, reviewer/approver role, required metadata, update policy, retention/archival rule, and correction policy. These are organizational decisions and must be confirmed in the Editorial Workflow and Editorial Guide.

## 9. Seed taxonomy and migration

Do not hardcode sample desks/types as production taxonomy. Create a stakeholder workshop using actual intended research areas and 10–20 representative publications (if available). Test whether users can classify and find each item consistently. Assign stable IDs; labels/slugs can evolve through redirects without changing identity.
### 9.1 Usulan nilai taksonomi (PROPOSED, menunggu persetujuan Owner; blocker B-04)
**Status:** PROPOSED, usulan agen 2026-12-15 (DECISIONS §2.26 butir 6). Bukan keputusan dan bukan nilai Production: tidak ada nilai yang dibuat di Production; Admin membuatnya sesudah Owner menyetujui (DEC-016: taksonomi hanya Admin). B-04 (MILESTONES §3) tetap terbuka sampai Owner menyetujui, dan DEC-003 tetap "structure only". Struktur tetap dua sumbu DEC-003: tepat satu Publication Type, satu atau lebih Topic berurutan (label publik ID "Bidang kerja"). Tanpa Desk, Tag, Category.

**Dasar.** Singkatan sumber: **[About]** = halaman About Production `https://mahira.id/id/about` (global Payload `about`, diisi dari dokumen Owner 2026-11-17; DECISIONS §2.15 keputusan 14–15; dibaca 2026-12-15); **[CA §2]** = tabel §2 dokumen ini; **[EG §3]** = `docs/content/EDITORIAL-GUIDE.md` §3. Teks About belum lolos daftar periksa pra-publikasi (MILESTONES M4-05, lima butir, termasuk kata "dirancang" untuk program); bila teksnya berubah, usulan ini ditinjau ulang. Judul program di About (Growth Hub, RuralRise, Health & Social Care, AquaTerra Nexus) tidak dipakai sebagai nama nilai: nilai menamai subjek, bukan program. Publikasi simulasi "Refleksi 27 Tahun Maluku Utara" tidak dipakai sebagai dasar (DECISIONS §2.26 butir 2). Tidak ada klaim organisasi baru; setiap nilai di bawah menunjuk kalimat sumbernya.

**Penerapan di CMS.** Koleksi `publication-types` dan `topics` (`payload/collections/`) punya `name` dan `description` berlokalisasi, `slug` unik tanpa lokalisasi (huruf kecil, angka, tanda hubung), dan `isActive`. Term aktif wajib bernama ID dan EN (DEC-004); slug sama untuk kedua locale dan tampil di `?type=` dan `?topic=`. Slug di bawah memakai bahasa Inggris agar netral antar-locale (alternatif: slug Indonesia; Owner boleh memilih).

#### Publication Type (satu per publikasi; bentuk dokumen, bukan subjek)
| Slug | Nama ID | Nama EN | Definisi singkat (untuk `description`) | Dasar | Saran |
|---|---|---|---|---|---|
| `policy-brief` | Ringkasan Kebijakan | Policy Brief | Dokumen ringkas untuk pembuat keputusan: persoalan, bukti inti, dan rekomendasi. | [About] "Cara Kami Bekerja", Tahap 3: "policy brief yang ringkas bagi pembuat keputusan"; "Apa yang Kami Kerjakan": produk pengetahuan dan publikasi | Aktifkan |
| `working-paper` | Makalah Kerja | Working Paper | Kajian mendalam yang memuat metode dan analisis, untuk diskusi akademis. | [About] Tahap 3: "working paper yang mendalam untuk kebutuhan akademis" | Aktifkan |
| `research-report` | Laporan Riset | Research Report | Laporan lengkap satu studi: pertanyaan, metode, data, temuan, dan kesimpulan. | [About] "Apa yang Kami Kerjakan": kajian, riset, dan analisis berbasis bukti; [CA §2]; [EG §3] | Aktifkan |
| `periodical` | Terbitan Berkala | Periodical Issue | Satu edisi dari seri yang terbit berulang. | [About] "Apa yang Kami Kerjakan": "publikasi berkala" | Aktifkan hanya bila ada seri nyata |
| `commentary` | Opini dan Ulasan | Commentary | Tulisan pendek tentang isu aktual tanpa data primer baru. | Tidak ada di [About]; hanya contoh di [CA §2] dan [EG §3] | Aktifkan hanya bila Owner menginginkan; bukti lebih lemah |

Aturan pilih Publication Type:
1. Pilih berdasarkan bentuk dan tujuan dokumen, bukan topiknya. Satu publikasi, satu jenis.
2. Rekomendasi untuk pembuat keputusan sebagai tujuan utama → `policy-brief`. Studi lengkap dengan metode, data, dan temuan → `research-report`. Kajian untuk diskusi akademis → `working-paper`.
3. `periodical` hanya untuk edisi seri berulang yang bentuknya tidak cocok dengan jenis lain. Bila ragu antara bentuk dan frekuensi terbit, bentuk yang menang.
4. Dashboard, video, panduan, dan toolkit bukan Publication Type: dashboard belum punya model di MVP, sisanya adalah materi Learning Hub (DEC-014; [About] menyebut dashboard sebagai produk terpisah). Memasukkannya perlu keputusan sendiri.
5. Jenis tidak dibuat lebih dulu dari konten: term dibuat aktif saat ada publikasi nyata yang memakainya (filter publik hanya menampilkan term aktif yang dipakai ≥ 1 publikasi; PAGE-SPECIFICATIONS §3).

#### Topic / "Bidang kerja" (satu atau lebih, berurutan; yang pertama primer)
| Slug | Nama ID | Nama EN | Definisi singkat (untuk `description`) | Dasar |
|---|---|---|---|---|
| `development-policy-planning` | Kebijakan dan Perencanaan Pembangunan | Development Policy and Planning | Analisis kebijakan dan perencanaan pembangunan di tingkat daerah, nasional, dan global. | [About] Visi dan Misi 1: menghubungkan realitas lokal dengan kebijakan daerah, nasional, dan global; "Fokus Advokasi": rekomendasi dalam dokumen perencanaan dan kebijakan formal |
| `education-human-capacity` | Pendidikan dan Kapasitas Manusia | Education and Human Capacity | Pendidikan, pelatihan, pemberdayaan pemuda, dan penguatan kapasitas individu serta institusi. | [About] Misi 3 (pengembangan sumber daya manusia); "Apa yang Kami Kerjakan": pengembangan kapasitas manusia dan institusi; "Program dan Inisiatif": inisiatif pendidikan, bisnis, dan pemberdayaan |
| `rural-economy-enterprise` | Ekonomi Desa dan Usaha | Rural Economy and Enterprise | Penguatan ekonomi desa dan ekosistem usaha, termasuk hilirisasi riset. | [About] "Program dan Inisiatif": penguatan ekonomi dan ekosistem usaha desa; "Kolaborasi": dunia usaha dan pelaku ekonomi |
| `health-social-care` | Kesehatan dan Layanan Sosial | Health and Social Care | Kesehatan masyarakat, edukasi kesehatan, dan pelayanan sosial. | [About] "Program dan Inisiatif": kesehatan dan kemanusiaan, kampanye kesehatan, pelayanan sosial |
| `environment-islands-coastal` | Lingkungan, Kepulauan, dan Pesisir | Environment, Islands, and Coastal Communities | Isu lingkungan dan keberlanjutan di wilayah kepulauan dan masyarakat pesisir. | [About] "Program dan Inisiatif": lingkungan hidup, wilayah kepulauan, masyarakat pesisir |
| `data-spatial-analysis` | Data dan Analisis Spasial | Data and Spatial Analysis | Pengelolaan, visualisasi, dan analisis data, termasuk GIS dan dashboard. | [About] "Apa yang Kami Kerjakan": analisis data dan dashboard interaktif, analisis berbasis GIS; Misi 2: tata kelola data |

Aturan pilih Topic:
1. Topic primer (urutan pertama) adalah subjek yang dibahas temuan dan rekomendasi utama. Urutan berikutnya hanya untuk subjek yang dibahas substansial, bukan sekadar disebut. Disarankan paling banyak tiga (aturan editorial; skema tidak membatasi jumlah, hanya mewajibkan minimal satu).
2. Topic menamai subjek, bukan jenis dokumen, program, atau kegiatan. `data-spatial-analysis` dipakai bila data atau metode spasial menjadi pokok bahasan; biasanya sekunder untuk publikasi yang pokoknya subjek lain.
3. Wilayah (mis. Maluku Utara) bukan Topic: wilayah adalah sumbu geografis, bukan subjek, dan sumbu baru butuh keputusan sendiri (DEC-003: Tag/Category di luar MVP). Sebut wilayah di judul dan ringkasan; pencarian tetap menemukannya.
4. Topic dipakai juga sebagai tema katalog Learning Hub, satu tema utama per materi (DECISIONS §2.16 keputusan 4); keenam nilai di atas harus layak sebagai tema, dan yang tidak punya materi atau publikasi tetap nonaktif.
5. Subjek yang tidak cocok dengan keenam nilai ditangani Admin dengan menambah Topic baru lewat keputusan Owner. Contoh yang belum diusulkan karena belum ada dasarnya di sumber: komunikasi publik dan advokasi (kegiatan, bukan subjek riset di [About]); ekonomi makro, energi, pangan.

**Yang diputuskan Owner (belum):** (a) apakah nilai dan nama di atas disetujui, diubah, atau dikurangi; (b) apakah `periodical` dan `commentary` dibuat; (c) slug Inggris atau Indonesia; (d) siapa yang bertindak sebagai Editorial Lead untuk menguji nilai terhadap publikasi nyata (B-03, §9: 10–20 publikasi contoh). Sampai itu terjadi, uji klasifikasi §9 belum dijalankan, sehingga usulan ini berdasar teks About dan dokumen proyek, bukan uji terhadap publikasi nyata.

## 10. Out of scope until approved

LMS course hierarchy, assessments, certificates, contributor submission portal, peer-review management, DOI registration, dataset repository, and automated content licensing are not part of the current confirmed MVP. LMS features (course hierarchy, assessments, certificates, progress tracking, login for learning resources) are also not part of the launch scope (DEC-014).
